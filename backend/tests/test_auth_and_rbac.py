from tests.conftest import auth_headers


def test_unauthenticated_me_still_requires_authentication(client):
    resp = client.get("/api/v1/auth/me")
    assert resp.status_code == 401


def test_authenticated_me_returns_current_user(client):
    headers = auth_headers(client, "ananya@example.edu")
    resp = client.get("/api/v1/auth/me", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["email"] == "ananya@example.edu"


def test_student_registration_forces_student_role(client):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new.student@example.edu",
            "password": "StrongPassword!123",
            "full_name": "New Student",
            "role": "admin",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["user"]["role"] == "student"


def test_student_cannot_access_staff_or_admin_endpoints(client):
    headers = auth_headers(client, "ananya@example.edu")
    assert client.get("/api/v1/staff/dashboard", headers=headers).status_code == 403
    assert client.get("/api/v1/staff/queue", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/analytics", headers=headers).status_code == 403
    assert client.get("/api/v1/admin/users", headers=headers).status_code == 403


def test_finance_officer_can_access_staff_but_not_admin(client):
    headers = auth_headers(client, "officer.kavita@example.edu")
    assert client.get("/api/v1/staff/dashboard", headers=headers).status_code == 200
    assert client.get("/api/v1/admin/analytics", headers=headers).status_code == 403
    assert client.post(
        "/api/v1/admin/services",
        headers=headers,
        json={
            "name": "Unauthorized Scheme",
            "short_summary": "Should fail",
            "description": "Finance officers cannot create schemes.",
        },
    ).status_code == 403


def test_student_cannot_access_another_students_application(client):
    ananya_headers = auth_headers(client, "ananya@example.edu")
    rohan_headers = auth_headers(client, "rohan@example.edu")

    ananya_apps = client.get("/api/v1/applications/mine", headers=ananya_headers).json()
    assert len(ananya_apps) >= 1
    ananya_app_id = ananya_apps[0]["id"]

    res = client.get(f"/api/v1/applications/{ananya_app_id}", headers=rohan_headers)
    assert res.status_code == 403
