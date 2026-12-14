from tests.conftest import auth_headers

VALID_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"


def test_invalid_file_type_and_oversized_file_rejected(client):
    arjun_headers = auth_headers(client, "arjun@example.edu")
    draft = client.post(
        "/api/v1/applications",
        headers=arjun_headers,
        json={"service_slug": "emergency-fee-relief", "form_data": {}},
    ).json()
    app_id = draft["id"]

    # Reject .txt file
    bad_ext = client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=arjun_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # Reject mismatched magic bytes claiming .pdf
    bad_magic = client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=arjun_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("fake.pdf", b"NOT_A_PDF", "application/pdf")},
    )
    assert bad_magic.status_code == 400

    # Reject oversized (>5MB) file
    big_pdf = b"%PDF-1.4\n" + (b"0" * (5 * 1024 * 1024 + 100))
    too_big = client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=arjun_headers,
        data={"document_type": "fee_statement"},
        files={"file": ("huge.pdf", big_pdf, "application/pdf")},
    )
    assert too_big.status_code == 413


def test_cross_student_document_access_denied(client):
    arjun_headers = auth_headers(client, "arjun@example.edu")
    rohan_headers = auth_headers(client, "rohan@example.edu")

    draft = client.post(
        "/api/v1/applications",
        headers=arjun_headers,
        json={"service_slug": "learning-continuity-grant", "form_data": {}},
    ).json()
    app_id = draft["id"]

    up = client.post(
        f"/api/v1/documents/applications/{app_id}",
        headers=arjun_headers,
        data={"document_type": "supporting_declaration"},
        files={"file": ("decl.png", VALID_PNG, "image/png")},
    )
    assert up.status_code == 201
    doc_id = up.json()["id"]

    assert client.get(f"/api/v1/documents/applications/{app_id}", headers=rohan_headers).status_code == 403
    assert client.get(f"/api/v1/documents/{doc_id}/signed-url", headers=rohan_headers).status_code == 403

    # Owner gets signed URL and downloads successfully
    signed = client.get(f"/api/v1/documents/{doc_id}/signed-url", headers=arjun_headers)
    assert signed.status_code == 200
    dl = client.get(f"/api/v1{signed.json()['signed_path']}", headers=arjun_headers)
    assert dl.status_code == 200
    assert dl.content == VALID_PNG
