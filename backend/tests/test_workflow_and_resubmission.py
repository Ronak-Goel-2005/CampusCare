from app.db.models import Application, Service
from tests.conftest import auth_headers

VALID_PDF = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"


def test_approval_amount_uses_the_saved_submission_limit(client, db_session):
    student = auth_headers(client, "arjun@example.edu")
    officer = auth_headers(client, "officer.kavita@example.edu")
    answers = {
        "requested_amount_inr": 20000,
        "hardship_reason": "Temporary loss of household income.",
        "semester_due_date": "2027-02-15",
    }
    draft = client.post(
        "/api/v1/applications",
        headers=student,
        json={"service_slug": "emergency-fee-relief", "form_data": answers},
    )
    assert draft.status_code == 201
    application_id = draft.json()["id"]

    for document_type in ("fee_statement", "income_declaration"):
        upload = client.post(
            f"/api/v1/documents/applications/{application_id}",
            headers=student,
            data={"document_type": document_type},
            files={"file": (f"{document_type}.pdf", VALID_PDF, "application/pdf")},
        )
        assert upload.status_code == 201

    submitted = client.post(
        f"/api/v1/applications/{application_id}/submit",
        headers=student,
        json={"declaration_accepted": True},
    )
    assert submitted.status_code == 200
    snapshot = db_session.get(Application, application_id).submission_snapshot_json
    assert snapshot["scheme"]["slug"] == "emergency-fee-relief"
    assert snapshot["form_data"] == answers
    saved_limit = snapshot["scheme"]["max_amount_inr"]

    scheme = db_session.get(Service, snapshot["scheme"]["id"])
    scheme.max_amount_inr = saved_limit + 1000
    db_session.commit()

    approval_url = f"/api/v1/staff/applications/{application_id}/approve"
    version = submitted.json()["version"]
    too_high = client.post(
        approval_url,
        headers=officer,
        json={"approved_amount_inr": saved_limit + 1, "expected_version": version},
    )
    assert too_high.status_code == 400
    invalid = client.post(
        approval_url,
        headers=officer,
        json={"approved_amount_inr": 100.5, "expected_version": version},
    )
    assert invalid.status_code == 422

    approved = client.post(
        approval_url,
        headers=officer,
        json={"approved_amount_inr": saved_limit, "expected_version": version},
    )
    assert approved.status_code == 200
    assert approved.json()["approved_amount_inr"] == saved_limit
    assert approved.json()["max_amount_inr"] == saved_limit
    assert db_session.get(Application, application_id).submission_snapshot_json == snapshot


def test_resubmit_rejects_missing_required_fields_and_documents(client):
    headers = auth_headers(client, "ananya@example.edu")
    applications = client.get("/api/v1/applications/mine", headers=headers).json()
    app_data = next(app for app in applications if app["status"] == "needs_information")

    missing_field = client.post(
        f"/api/v1/applications/{app_data['id']}/resubmit",
        headers=headers,
        json={
            "response_note": "Updated details provided.",
            "form_data": {"hardship_reason": ""},
        },
    )
    assert missing_field.status_code == 400
    assert "unexpected financial situation" in missing_field.json()["detail"]

    missing_documents = client.post(
        f"/api/v1/applications/{app_data['id']}/resubmit",
        headers=headers,
        json={"response_note": "Updated details provided."},
    )
    assert missing_documents.status_code == 400
    assert "Current Semester Fee Statement" in missing_documents.json()["detail"]
    assert "Annual Family Income Declaration" in missing_documents.json()["detail"]

    unchanged = client.get(
        f"/api/v1/applications/{app_data['id']}",
        headers=headers,
    ).json()
    assert unchanged["status"] == "needs_information"


def test_end_to_end_application_request_info_resubmit_and_approve(client):
    meera_headers = auth_headers(client, "meera@example.edu")
    officer_headers = auth_headers(client, "officer.kavita@example.edu")

    # 1. Create draft for Short-Term Fee Extension
    draft_resp = client.post(
        "/api/v1/applications",
        headers=meera_headers,
        json={
            "service_slug": "fee-extension",
            "form_data": {
                "proposed_payment_date": "2027-02-15",
                "extension_reason": "Awaiting education loan disbursement.",
            },
        },
    )
    assert draft_resp.status_code == 201
    app_data = draft_resp.json()
    app_id = app_data["id"]
    ref_num = app_data["reference_number"]
    assert app_data["status"] == "draft"
    assert app_data["version"] == 1

    # 2. Attempting submission without required fee_statement document fails
    bad_submit = client.post(
        f"/api/v1/applications/{app_id}/submit",
        headers=meera_headers,
        json={"declaration_accepted": True},
    )
    assert bad_submit.status_code == 400
    assert "document" in bad_submit.json()["detail"].lower()

    # 3. Upload mandatory fee statement PDF
    up_resp = client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=meera_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("fee_statement.pdf", VALID_PDF, "application/pdf")},
    )
    assert up_resp.status_code == 201

    # 4. Submit succeeds and double submission returns 409 conflict
    sub_resp = client.post(
        f"/api/v1/applications/{app_id}/submit",
        headers=meera_headers,
        json={"declaration_accepted": True},
    )
    assert sub_resp.status_code == 200
    assert sub_resp.json()["status"] == "submitted"
    assert sub_resp.json()["version"] == 2

    dup_submit = client.post(
        f"/api/v1/applications/{app_id}/submit",
        headers=meera_headers,
        json={"declaration_accepted": True},
    )
    assert dup_submit.status_code == 409

    # 5. Unauthorized student cannot approve
    assert client.post(
        f"/api/v1/staff/applications/{app_id}/approve",
        headers=meera_headers,
        json={"expected_version": sub_resp.json()["version"]},
    ).status_code == 403

    # 6. Finance officer starts review & requests info
    start_review = client.post(
        f"/api/v1/staff/applications/{app_id}/start-review",
        headers=officer_headers,
        json={},
    )
    assert start_review.status_code == 200
    assert start_review.json()["version"] == 3

    req_info = client.post(
        f"/api/v1/staff/applications/{app_id}/request-info",
        headers=officer_headers,
        json={
            "reason": "Please upload updated fee statement showing hostel balance.",
            "requested_items": ["Updated Fee Statement"],
            "expected_version": start_review.json()["version"],
        },
    )
    assert req_info.status_code == 200
    assert req_info.json()["status"] == "needs_information"
    assert req_info.json()["version"] == 4

    # Student received notification
    notifs = client.get("/api/v1/notifications", headers=meera_headers).json()
    assert any(ref_num in n["title"] and "More Information" in n["title"] for n in notifs["items"])

    # 7. Student uploads replacement document and resubmits (same application ID & reference number)
    client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=meera_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("updated_fee_statement.pdf", VALID_PDF, "application/pdf")},
    )
    resub = client.post(
        f"/api/v1/applications/{app_id}/resubmit",
        headers=meera_headers,
        json={"response_note": "Uploaded updated fee statement with hostel balance."},
    )
    assert resub.status_code == 200
    resub_body = resub.json()
    assert resub_body["id"] == app_id
    assert resub_body["reference_number"] == ref_num
    assert resub_body["status"] == "resubmitted"
    assert resub_body["version"] == 5

    # 8. Finance officer approves
    approve_resp = client.post(
        f"/api/v1/staff/applications/{app_id}/approve",
        headers=officer_headers,
        json={"note": "Verified updated fee statement. Approved.", "expected_version": resub_body["version"]},
    )
    assert approve_resp.status_code == 200
    final_body = approve_resp.json()
    assert final_body["status"] == "approved"
    assert final_body["version"] == 6
    assert len(final_body["timeline"]) >= 5
    assert {
        "submitted",
        "start_review",
        "request_information",
        "resubmitted",
        "approve",
    }.issubset({event["action"] for event in final_body["timeline"]})


def test_staff_actions_reject_stale_application_version(client):
    student_headers = auth_headers(client, "meera@example.edu")
    officer_headers = auth_headers(client, "officer.kavita@example.edu")
    draft = client.post(
        "/api/v1/applications",
        headers=student_headers,
        json={
            "service_slug": "fee-extension",
            "form_data": {
                "proposed_payment_date": "2027-02-15",
                "extension_reason": "Awaiting education loan disbursement.",
            },
        },
    )
    app_id = draft.json()["id"]
    client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=student_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("fee_statement.pdf", VALID_PDF, "application/pdf")},
    )
    submitted = client.post(
        f"/api/v1/applications/{app_id}/submit",
        headers=student_headers,
        json={"declaration_accepted": True},
    )
    assert submitted.status_code == 200
    stale_version = submitted.json()["version"]

    started = client.post(
        f"/api/v1/staff/applications/{app_id}/start-review",
        headers=officer_headers,
        json={},
    )
    assert started.status_code == 200
    assert started.json()["version"] == stale_version + 1

    for action, payload in (
        ("request-info", {"reason": "Please provide updated evidence.", "requested_items": []}),
        ("approve", {"note": "Reviewed."}),
        ("reject", {"reason": "Evidence is insufficient."}),
    ):
        response = client.post(
            f"/api/v1/staff/applications/{app_id}/{action}",
            headers=officer_headers,
            json={**payload, "expected_version": stale_version},
        )
        assert response.status_code == 409
        assert "changed" in response.json()["detail"].lower()

    current = client.get(f"/api/v1/staff/applications/{app_id}", headers=officer_headers)
    assert current.status_code == 200
    assert current.json()["status"] == "under_review"
    assert current.json()["version"] == stale_version + 1


def test_withdraw_increments_application_version(client):
    student_headers = auth_headers(client, "meera@example.edu")
    draft = client.post(
        "/api/v1/applications",
        headers=student_headers,
        json={
            "service_slug": "fee-extension",
            "form_data": {
                "proposed_payment_date": "2027-02-15",
                "extension_reason": "Awaiting education loan disbursement.",
            },
        },
    )
    assert draft.status_code == 201
    assert draft.json()["version"] == 1

    withdrawn = client.post(
        f"/api/v1/applications/{draft.json()['id']}/withdraw",
        headers=student_headers,
    )
    assert withdrawn.status_code == 200
    assert withdrawn.json()["status"] == "withdrawn"
    assert withdrawn.json()["version"] == 2
