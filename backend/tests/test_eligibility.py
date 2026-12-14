from app.db.models import Service
from tests.conftest import auth_headers


def test_emergency_fee_relief_exact_400000_passes(client):
    headers = auth_headers(client, "rohan@example.edu")
    resp = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        headers=headers,
        json={
            "enrolled": True,
            "annual_family_income": 400000,
            "outstanding_fees": 25000,
            "already_received_benefit": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["eligible"] is True
    assert body["rule_set_version"] == 1
    assert "Potentially eligible" in body["result_message"]
    assert len(body["failed_conditions"]) == 0


def test_emergency_fee_relief_400001_fails_with_exact_reason(client):
    headers = auth_headers(client, "rohan@example.edu")
    resp = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        headers=headers,
        json={
            "enrolled": True,
            "annual_family_income": 400001,
            "outstanding_fees": 25000,
            "already_received_benefit": False,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["eligible"] is False
    assert any("4,00,000" in msg for msg in body["reasons"])


def test_emergency_fee_relief_missing_enrollment_zero_fees_and_prior_benefit_fail(client):
    resp = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        json={
            "enrolled": False,
            "annual_family_income": 200000,
            "outstanding_fees": 0,
            "already_received_benefit": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["eligible"] is False
    assert len(body["failed_conditions"]) == 3
    assert body["alternative_services"] == []
    assert "welfare" in body["welfare_office_contact"].lower()


def test_not_eligible_returns_deterministic_active_alternatives_and_welfare_contact(client, db_session):
    headers = auth_headers(client, "meera@example.edu")
    resp = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        headers=headers,
        json={
            "enrolled": True,
            "annual_family_income": 540000,
            "outstanding_fees": 19000,
            "already_received_benefit": False,
            "temporary_disruption": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["eligible"] is False
    assert any("4,00,000" in cond["message"] for cond in body["failed_conditions"])
    alt_slugs = {alt["service_slug"] for alt in body["alternative_services"]}
    assert alt_slugs == {"learning-continuity-grant", "fee-extension"}
    assert "welfare-desk@example.edu" in body["welfare_office_contact"]

    # Inactive services must not be recommended as alternatives
    lcg = db_session.query(Service).filter(Service.slug == "learning-continuity-grant").one()
    lcg.is_active = False
    db_session.commit()

    resp2 = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        headers=headers,
        json={
            "enrolled": True,
            "annual_family_income": 540000,
            "outstanding_fees": 19000,
            "already_received_benefit": False,
            "temporary_disruption": True,
        },
    )
    assert resp2.status_code == 200
    assert [alt["service_slug"] for alt in resp2.json()["alternative_services"]] == ["fee-extension"]


def test_profile_change_marks_eligibility_stale_and_submit_rechecks(client):
    headers = auth_headers(client, "arjun@example.edu")

    # 1. Run eligibility screening (passes initially: income 375000, fees 15000)
    check_resp = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        headers=headers,
        json={
            "enrolled": True,
            "annual_family_income": 375000,
            "outstanding_fees": 15000,
            "already_received_benefit": False,
        },
    )
    assert check_resp.status_code == 200
    check_id = check_resp.json()["check_id"]
    assert check_resp.json()["eligible"] is True
    assert check_resp.json()["is_stale"] is False

    # 2. Create draft linked to check
    draft = client.post(
        "/api/v1/applications",
        headers=headers,
        json={
            "service_slug": "emergency-fee-relief",
            "eligibility_check_id": check_id,
            "form_data": {
                "requested_amount_inr": 15000,
                "hardship_reason": "Unexpected household medical expense.",
                "semester_due_date": "2027-01-15",
            },
        },
    )
    assert draft.status_code == 201
    app_id = draft.json()["id"]
    assert draft.json()["eligibility_stale"] is False

    # 3. Updating non-eligibility field (phone) must NOT mark check stale
    profile_before = client.get("/api/v1/profiles/me", headers=headers).json()
    non_elig_update = client.put(
        "/api/v1/profiles/me",
        headers=headers,
        json={
            "full_name": profile_before["full_name"],
            "phone": "+91-9800000999",
            "enrolled": profile_before["enrolled"],
            "annual_family_income": profile_before["annual_family_income"],
            "outstanding_fees": profile_before["outstanding_fees"],
            "already_received_benefit": profile_before["already_received_benefit"],
        },
    )
    assert non_elig_update.status_code == 200
    assert non_elig_update.json()["eligibility_stale_marked"] is False
    assert client.get(f"/api/v1/applications/{app_id}", headers=headers).json()["eligibility_stale"] is False

    # 4. Updating eligibility-relevant field (annual_family_income) marks check stale
    elig_update = client.put(
        "/api/v1/profiles/me",
        headers=headers,
        json={
            "full_name": profile_before["full_name"],
            "phone": "+91-9800000999",
            "enrolled": True,
            "annual_family_income": 450000,
            "outstanding_fees": 15000,
            "already_received_benefit": False,
        },
    )
    assert elig_update.status_code == 200
    assert elig_update.json()["eligibility_stale_marked"] is True

    history = client.get("/api/v1/eligibility/history", headers=headers).json()
    assert history[0]["id"] == check_id
    assert history[0]["is_stale"] is True
    assert history[0]["stale_at"] is not None

    scheme_detail = client.get("/api/v1/services/emergency-fee-relief", headers=headers).json()
    assert scheme_detail["latest_eligibility_check"]["id"] == check_id
    assert scheme_detail["latest_eligibility_check"]["is_stale"] is True

    draft_after = client.get(f"/api/v1/applications/{app_id}", headers=headers).json()
    assert draft_after["eligibility_stale"] is True

    # 5. Re-checking clears stale state on scheme detail and draft
    recheck = client.post(
        "/api/v1/eligibility/emergency-fee-relief/check",
        headers=headers,
        json={
            "enrolled": True,
            "annual_family_income": 450000,
            "outstanding_fees": 15000,
            "already_received_benefit": False,
        },
    )
    assert recheck.status_code == 200
    assert recheck.json()["eligible"] is False
    assert recheck.json()["is_stale"] is False

    scheme_refreshed = client.get("/api/v1/services/emergency-fee-relief", headers=headers).json()
    assert scheme_refreshed["latest_eligibility_check"]["is_stale"] is False
    draft_refreshed = client.get(f"/api/v1/applications/{app_id}", headers=headers).json()
    assert draft_refreshed["eligibility_stale"] is False

    # 6. Upload mandatory docs and submit: server still re-runs deterministic eligibility on submit
    for doc_type in ("fee_statement", "income_declaration"):
        up = client.post(
            f"/api/v1/documents/applications/{app_id}",
            headers=headers,
            data={"document_type": doc_type},
            files={"file": (f"{doc_type}.pdf", b"%PDF-1.4\n%%EOF\n", "application/pdf")},
        )
        assert up.status_code == 201

    submitted = client.post(
        f"/api/v1/applications/{app_id}/submit",
        headers=headers,
        json={"declaration_accepted": True},
    )
    assert submitted.status_code == 200
    assert submitted.json()["status"] == "submitted"
    assert submitted.json()["eligibility_passed"] is False
    assert submitted.json()["eligibility_stale"] is False
