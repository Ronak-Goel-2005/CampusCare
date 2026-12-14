from app.db.models import Application, PolicyDocument, Service, SupportRequest, User
from app.db.seed import DEMO_WELFARE_EMAIL, seed_demo_data
from app.modules.policies import CAMPUS_POLICY_SPECS
from app.modules.support.catalogue import SERVICES

from .conftest import auth_headers

SUPPORT = "/api/v1/support"
CREATE_REQUEST = {"service_slug": "student-counselling", "contact_window": "morning"}


def test_support_catalogue_is_public_and_financial_services_still_use_the_schemes_api(client):
    catalogue = client.get(f"{SUPPORT}/services")
    assert catalogue.status_code == 200
    assert {item["category"] for item in catalogue.json()} == {
        "mental-health", "academic", "accessibility", "health", "basic-needs",
    }
    for category in ("mental-health", "academic", "accessibility", "health", "basic-needs"):
        filtered = client.get(f"{SUPPORT}/services", params={"category": category}).json()
        assert filtered == [item for item in catalogue.json() if item["category"] == category]
        assert len(filtered) == 3
    assert client.get(f"{SUPPORT}/services/does-not-exist").status_code == 404
    assert client.post(f"{SUPPORT}/requests", json=CREATE_REQUEST).status_code == 401
    assert client.get("/api/v1/services/emergency-fee-relief").json()["active_rule_set_version"]


def test_seeded_service_details_explain_preparation_next_steps_and_common_questions(client):
    for path in (f"{SUPPORT}/services", "/api/v1/services"):
        services = client.get(path).json()
        assert len(services) >= 3
        for service in services:
            response = client.get(f"{path}/{service['slug']}")
            assert response.status_code == 200
            details = response.json()
            guide = details["guide"]
            assert "campuscare" not in details["policy"]["title"].lower()
            assert details["policy"]["text"]
            assert guide["preparation"]
            assert len(guide["reasons"]) >= 2
            assert len(guide["steps"]) >= 2
            assert len(guide["questions"]) >= 2


def test_student_can_request_help_even_if_not_currently_enrolled(client, db_session):
    student = db_session.query(User).filter_by(email="ananya@example.edu").one()
    student.profile.enrolled = False
    db_session.commit()
    headers = auth_headers(client, "ananya@example.edu")
    response = client.post(f"{SUPPORT}/requests", headers=headers, json={**CREATE_REQUEST, "service_slug": "meal-support"})
    assert response.status_code == 201
    assert response.json()["status"] == "submitted"
    assert response.json()["service_name"] == "Meal support"


def test_reseeding_does_not_republish_an_unapproved_campus_policy(client, db_session):
    doc = db_session.query(PolicyDocument).filter_by(source_name="campus-health-policy.txt").one()
    doc.version_label = "v1.0"
    doc.raw_text = CAMPUS_POLICY_SPECS["campus-health"]["previous_text"]
    doc.approved = False
    db_session.commit()
    seed_demo_data(db_session, demo_password="TestDemoPassword!2026")
    assert doc.version_label == "v1.1"
    assert "Find the right service" in doc.raw_text
    assert client.get(f"{SUPPORT}/services/campus-health").json()["policy"] is None


def test_counselling_request_is_private_and_can_be_reviewed_and_closed(client, db_session):
    student = auth_headers(client, "ananya@example.edu")
    other_student = auth_headers(client, "meera@example.edu")
    finance = auth_headers(client, "officer.kavita@example.edu")
    coordinator = auth_headers(client, DEMO_WELFARE_EMAIL)

    response = client.post(f"{SUPPORT}/requests", headers=student, json=CREATE_REQUEST)
    assert response.status_code == 201
    request = response.json()
    assert request["status"] == "submitted"
    request_id = request["id"]
    assert request_id == client.post(
        f"{SUPPORT}/requests", headers=student, json=CREATE_REQUEST,
    ).json()["id"]

    assert all(item["id"] != request_id for item in client.get(f"{SUPPORT}/requests/mine", headers=other_student).json())
    service_detail = f"{SUPPORT}/services/student-counselling"
    assert client.get(service_detail, headers=student).json()["active_request"] == request
    assert client.get(service_detail, headers=other_student).json()["active_request"] is None
    assert client.post(f"{SUPPORT}/requests/{request_id}/withdraw", headers=other_student).status_code == 404
    assert client.get(f"{SUPPORT}/desk/requests", headers=student).status_code == 403
    assert client.get(f"{SUPPORT}/desk/requests", headers=finance).status_code == 403
    application_id = db_session.query(Application.id).first()[0]
    assert client.get(f"/api/v1/applications/{application_id}", headers=coordinator).status_code == 403

    queue = client.get(f"{SUPPORT}/desk/requests", headers=coordinator)
    assert {**request, "student_email": "ananya@example.edu"} in queue.json()
    assert queue.headers["Cache-Control"] == "no-store"
    desk_request = f"{SUPPORT}/desk/requests/{request_id}"
    assert client.post(f"{desk_request}/complete", headers=coordinator).status_code == 409
    assert client.post(f"{desk_request}/acknowledge", headers=coordinator).json()["status"] == "acknowledged"
    assert client.post(f"{desk_request}/acknowledge", headers=coordinator).status_code == 200
    assert client.post(f"{desk_request}/complete", headers=coordinator).json()["status"] == "completed"
    remaining = client.get(f"{SUPPORT}/desk/requests", headers=coordinator).json()
    assert all(item["id"] != request_id for item in remaining)
    assert client.get(f"{SUPPORT}/requests/mine", headers=student).json()[0]["status"] == "completed"
    notifications = client.get("/api/v1/notifications", headers=student).json()["items"]
    linked = [item for item in notifications if item["link_url"] == f"/support/requests#{request_id}"]
    assert len(linked) == 2
    assert all("counselling" not in item["body"].lower() for item in linked)


def test_withdrawing_reopens_the_service_for_a_new_request_without_accepting_personal_details(client):
    student = auth_headers(client, "ananya@example.edu")
    assert client.post(
        f"{SUPPORT}/requests", headers=student, json={**CREATE_REQUEST, "notes": "Extra details"},
    ).status_code == 422
    request = client.post(f"{SUPPORT}/requests", headers=student, json=CREATE_REQUEST).json()
    withdrawn = client.post(f"{SUPPORT}/requests/{request['id']}/withdraw", headers=student)
    assert withdrawn.json()["status"] == "withdrawn"
    replacement = client.post(f"{SUPPORT}/requests", headers=student, json=CREATE_REQUEST)
    assert replacement.status_code == 201
    assert replacement.json()["id"] != request["id"]


def test_normal_demo_seed_adds_the_welfare_account_to_an_existing_demo(db_session):
    old_user = db_session.query(User).filter_by(email=DEMO_WELFARE_EMAIL).one()
    db_session.delete(old_user)
    db_session.commit()

    seed_demo_data(db_session, demo_password="TestDemoPassword!2026")
    coordinator = db_session.query(User).filter_by(email=DEMO_WELFARE_EMAIL).one()
    assert coordinator.role == coordinator.profile.role == "welfare_coordinator"


def test_seed_populates_every_service_and_updates_previously_seeded_accounts(db_session):
    ananya = db_session.query(User).filter_by(email="ananya@example.edu").one()
    ananya.email = "ananya.demo@example.edu"
    ananya.profile.full_name = "Ananya Sharma (Demo)"
    db_session.commit()

    count = db_session.query(SupportRequest).count()
    seed_demo_data(db_session, demo_password="TestDemoPassword!2026")
    assert ananya.email == "ananya@example.edu"
    assert ananya.profile.full_name == "Ananya Sharma"
    assert db_session.query(SupportRequest).count() == count
    assert {slug for (slug,) in db_session.query(SupportRequest.service_slug).distinct()} == set(SERVICES)
    assert db_session.query(Application.service_id).distinct().count() == db_session.query(Service).count()
