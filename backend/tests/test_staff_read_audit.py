from app.db.models import AuditEvent, Notification, User
from tests.conftest import auth_headers

VALID_PDF = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"


def _create_submitted_application_with_document(client, student_headers):
    draft = client.post(
        "/api/v1/applications",
        headers=student_headers,
        json={
            "service_slug": "fee-extension",
            "form_data": {
                "proposed_payment_date": "2027-02-15",
                "extension_reason": "Waiting for education loan release.",
            },
        },
    )
    assert draft.status_code == 201
    app_id = draft.json()["id"]

    upload = client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=student_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("fee_statement.pdf", VALID_PDF, "application/pdf")},
    )
    assert upload.status_code == 201
    doc_id = upload.json()["id"]

    submitted = client.post(
        f"/api/v1/applications/{app_id}/submit",
        headers=student_headers,
        json={"declaration_accepted": True},
    )
    assert submitted.status_code == 200
    return app_id, doc_id


def test_staff_reads_write_audit_events_with_request_id(client, db_session):
    meera_headers = auth_headers(client, "meera@example.edu")
    officer_headers = auth_headers(client, "officer.kavita@example.edu")
    officer = db_session.query(User).filter(User.email == "officer.kavita@example.edu").one()

    app_id, doc_id = _create_submitted_application_with_document(client, meera_headers)
    notifications_before = db_session.query(Notification).count()

    detail_resp = client.get(
        f"/api/v1/staff/applications/{app_id}",
        headers={**officer_headers, "X-Request-ID": "req-staff-detail-1"},
    )
    assert detail_resp.status_code == 200
    assert detail_resp.headers["X-Request-ID"] == "req-staff-detail-1"

    shared_detail_resp = client.get(
        f"/api/v1/applications/{app_id}",
        headers={**officer_headers, "X-Request-ID": "req-shared-detail-2"},
    )
    assert shared_detail_resp.status_code == 200

    list_docs_resp = client.get(
        f"/api/v1/documents/applications/{app_id}",
        headers={**officer_headers, "X-Request-ID": "req-docs-list-3"},
    )
    assert list_docs_resp.status_code == 200
    assert len(list_docs_resp.json()) == 1

    signed_resp = client.get(
        f"/api/v1/documents/{doc_id}/signed-url",
        headers={**officer_headers, "X-Request-ID": "req-signed-4"},
    )
    assert signed_resp.status_code == 200

    download_resp = client.get(
        f"/api/v1{signed_resp.json()['signed_path']}",
        headers={**officer_headers, "X-Request-ID": "req-download-5"},
    )
    assert download_resp.status_code == 200
    assert download_resp.content == VALID_PDF

    staff_events = (
        db_session.query(AuditEvent)
        .filter(
            AuditEvent.actor_id == officer.id,
            AuditEvent.event_type.in_(
                [
                    "staff_application_viewed",
                    "staff_application_documents_listed",
                    "staff_document_download_url_generated",
                    "staff_document_downloaded",
                ]
            ),
        )
        .order_by(AuditEvent.created_at.asc())
        .all()
    )
    assert len(staff_events) == 5

    by_req = {event.metadata_json["request_id"]: event for event in staff_events}
    assert set(by_req.keys()) == {
        "req-staff-detail-1",
        "req-shared-detail-2",
        "req-docs-list-3",
        "req-signed-4",
        "req-download-5",
    }

    assert by_req["req-staff-detail-1"].event_type == "staff_application_viewed"
    assert by_req["req-staff-detail-1"].entity_type == "application"
    assert by_req["req-staff-detail-1"].entity_id == app_id
    assert by_req["req-staff-detail-1"].created_at is not None

    assert by_req["req-shared-detail-2"].event_type == "staff_application_viewed"
    assert by_req["req-shared-detail-2"].entity_type == "application"
    assert by_req["req-shared-detail-2"].entity_id == app_id

    assert by_req["req-docs-list-3"].event_type == "staff_application_documents_listed"
    assert by_req["req-docs-list-3"].entity_type == "application"
    assert by_req["req-docs-list-3"].entity_id == app_id

    assert by_req["req-signed-4"].event_type == "staff_document_download_url_generated"
    assert by_req["req-signed-4"].entity_type == "application_document"
    assert by_req["req-signed-4"].entity_id == doc_id

    assert by_req["req-download-5"].event_type == "staff_document_downloaded"
    assert by_req["req-download-5"].entity_type == "application_document"
    assert by_req["req-download-5"].entity_id == doc_id

    # Staff reads must not create or duplicate notifications
    assert db_session.query(Notification).count() == notifications_before


def test_student_reads_do_not_write_staff_audit_events(client, db_session):
    meera_headers = auth_headers(client, "meera@example.edu")
    meera = db_session.query(User).filter(User.email == "meera@example.edu").one()

    app_id, doc_id = _create_submitted_application_with_document(client, meera_headers)
    notifications_before = db_session.query(Notification).count()

    assert client.get(f"/api/v1/applications/{app_id}", headers=meera_headers).status_code == 200
    assert client.get(f"/api/v1/documents/applications/{app_id}", headers=meera_headers).status_code == 200
    signed = client.get(f"/api/v1/documents/{doc_id}/signed-url", headers=meera_headers)
    assert signed.status_code == 200
    assert client.get(f"/api/v1{signed.json()['signed_path']}", headers=meera_headers).status_code == 200

    student_read_events = (
        db_session.query(AuditEvent)
        .filter(
            AuditEvent.actor_id == meera.id,
            AuditEvent.event_type.in_(
                [
                    "staff_application_viewed",
                    "staff_application_documents_listed",
                    "staff_document_download_url_generated",
                    "staff_document_downloaded",
                ]
            ),
        )
        .all()
    )
    assert student_read_events == []
    assert db_session.query(Notification).count() == notifications_before
