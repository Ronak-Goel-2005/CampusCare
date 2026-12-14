from datetime import datetime, timedelta, timezone

from app.db.models import Service
from tests.conftest import auth_headers


def _create_fee_extension_draft(client, headers):
    response = client.post(
        "/api/v1/applications",
        headers=headers,
        json={
            "service_slug": "fee-extension",
            "form_data": {
                "proposed_payment_date": "2027-02-15",
                "extension_reason": "Awaiting education loan disbursement.",
            },
        },
    )
    assert response.status_code == 201
    return response.json()["id"]


def test_inactive_scheme_blocks_submission_and_keeps_draft_readable(client, db_session):
    headers = auth_headers(client, "meera@example.edu")
    application_id = _create_fee_extension_draft(client, headers)

    service = db_session.query(Service).filter(Service.slug == "fee-extension").one()
    service.is_active = False
    db_session.commit()

    response = client.post(
        f"/api/v1/applications/{application_id}/submit",
        headers=headers,
        json={"declaration_accepted": True},
    )
    assert response.status_code == 400
    assert "scheme is inactive" in response.json()["detail"].lower()

    draft = client.get(f"/api/v1/applications/{application_id}", headers=headers)
    assert draft.status_code == 200
    assert draft.json()["status"] == "draft"


def test_passed_scheme_deadline_blocks_submission_and_keeps_draft_readable(client, db_session):
    headers = auth_headers(client, "meera@example.edu")
    application_id = _create_fee_extension_draft(client, headers)

    service = db_session.query(Service).filter(Service.slug == "fee-extension").one()
    service.deadline_date = datetime.now(timezone.utc).date() - timedelta(days=1)
    db_session.commit()

    response = client.post(
        f"/api/v1/applications/{application_id}/submit",
        headers=headers,
        json={"declaration_accepted": True},
    )
    assert response.status_code == 400
    assert "deadline has passed" in response.json()["detail"].lower()

    draft = client.get(f"/api/v1/applications/{application_id}", headers=headers)
    assert draft.status_code == 200
    assert draft.json()["status"] == "draft"


def test_submit_requires_declaration_acceptance_and_required_fields(client):
    headers = auth_headers(client, "meera@example.edu")
    draft_resp = client.post(
        "/api/v1/applications",
        headers=headers,
        json={"service_slug": "fee-extension", "form_data": {}},
    )
    assert draft_resp.status_code == 201
    application_id = draft_resp.json()["id"]

    up_resp = client.post(
        f"/api/v1/documents/applications/{application_id}",
        headers=headers,
        data={"document_type": "fee_statement"},
        files={"file": ("fee_statement.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")},
    )
    assert up_resp.status_code == 201

    no_consent = client.post(
        f"/api/v1/applications/{application_id}/submit",
        headers=headers,
        json={"declaration_accepted": False},
    )
    assert no_consent.status_code == 400
    assert "declaration" in no_consent.json()["detail"].lower()

    missing_fields = client.post(
        f"/api/v1/applications/{application_id}/submit",
        headers=headers,
        json={"declaration_accepted": True, "form_data": {}},
    )
    assert missing_fields.status_code == 400
    assert "required fields" in missing_fields.json()["detail"].lower()
