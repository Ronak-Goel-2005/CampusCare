import re

import pytest

from app.core.config import settings
from app.db.models import PolicyChunk, PolicyDocument
from app.modules.assistant.service import ABSTENTION_MESSAGE
from app.modules.rag.chunking import split_text_into_chunks
from tests.conftest import auth_headers


def _assert_chunk_on_word_boundaries(source: str, chunk: str) -> None:
    normalized = re.sub(r"\r\n?", "\n", source)
    start = 0
    while True:
        idx = normalized.find(chunk, start)
        assert idx >= 0, f"chunk not found in source: {chunk[:80]!r}"
        end = idx + len(chunk)
        starts_ok = idx == 0 or not (normalized[idx].isalnum() and normalized[idx - 1].isalnum())
        ends_ok = end >= len(normalized) or not (
            normalized[end - 1].isalnum() and normalized[end].isalnum()
        )
        if starts_ok and ends_ok:
            return
        start = idx + 1


def test_supported_policy_question_returns_citations(client):
    headers = auth_headers(client, "ananya@example.edu")
    resp = client.post(
        "/api/v1/assistant/query",
        headers=headers,
        json={"question": "What documents are required for Emergency Fee Relief?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["abstained"] is False
    assert len(body["citations"]) >= 1
    first = body["citations"][0]
    assert first["title"] == "Emergency Fee Relief Policy Guidelines"
    assert "campuscare" not in first["source_name"].lower()
    assert first["excerpt"].startswith("Required Evidence for Emergency Fee Relief")
    assert "Current Semester" in first["excerpt"]
    assert "Fee Statement" in body["answer"]
    assert "Answer taken directly from approved policy documents" in body["answer"]
    assert "Gemini" not in body["answer"]
    assert "Eligibility Checker" in body["answer"]
    assert not re.match(r"^[a-z]{1,3}\s", first["excerpt"])


def test_eligibility_question_returns_screening_chunk_first(client):
    headers = auth_headers(client, "ananya@example.edu")
    resp = client.post(
        "/api/v1/assistant/query",
        headers=headers,
        json={"question": "Who is eligible for Emergency Fee Relief?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["abstained"] is False
    first = body["citations"][0]
    assert first["title"] == "Emergency Fee Relief Policy Guidelines"
    assert "preliminary screening" in first["excerpt"].lower()
    assert not first["excerpt"].startswith("Required Evidence")


@pytest.mark.parametrize("question", ["what are the available policies ?", "List all approved policy documents"])
def test_policy_list_reads_the_current_approved_catalogue(client, db_session, question):
    db_session.add_all(
        [
            PolicyDocument(
                title="CampusCare — Campus Transport Policy",
                source_name="transport.txt",
                version_label="v2",
                raw_text="Approved transport guidance.",
                approved=True,
            ),
            PolicyDocument(
                title="Unapproved Transport Draft",
                source_name="draft.txt",
                version_label="v3",
                raw_text="Draft transport guidance.",
                approved=False,
            ),
        ]
    )
    db_session.commit()

    response = client.post("/api/v1/assistant/query", json={"question": question})
    assert response.status_code == 200
    result = response.json()
    assert result["abstained"] is False
    assert "Campus Transport Policy (v2)" in result["answer"]
    assert "Emergency Fee Relief Policy Guidelines" in result["answer"]
    assert "Application Workflow, Resubmission and Student Privacy Policy" in result["answer"]
    assert "Student Counselling Access Policy" in result["answer"]
    assert "CampusCare" not in result["answer"]
    assert "Unapproved Transport Draft" not in result["answer"]


@pytest.mark.parametrize(
    ("question", "policy"),
    [
        ("How do I request student counselling?", "Student Counselling Access Policy"),
        ("How do I ask about hostel accommodation?", "Hostel and temporary housing Policy"),
    ],
)
def test_campus_support_question_is_grounded_in_the_service_policy(client, question, policy):
    response = client.post("/api/v1/assistant/query", json={"question": question})
    assert response.status_code == 200
    result = response.json()
    assert not result["abstained"]
    assert result["citations"][0]["title"] == policy
    assert "Welfare Desk" in result["answer"]
    assert "Eligibility Checker" not in result["answer"]


def test_named_scheme_income_question_excludes_other_schemes(client):
    response = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is the income limit for Learning Continuity Grant?"},
    )
    assert response.status_code == 200
    answer = response.json()
    assert answer["abstained"] is False
    assert "6,00,000" in answer["answer"]
    assert "4,00,000" not in answer["answer"]
    assert {citation["title"] for citation in answer["citations"]} == {
        "Learning Continuity Grant Policy"
    }


def test_unsupported_hostel_menu_question_abstains(client):
    headers = auth_headers(client, "ananya@example.edu")
    resp = client.post(
        "/api/v1/assistant/query",
        headers=headers,
        json={"question": "What is the hostel mess menu on Sunday?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["abstained"] is True
    assert body["answer"] == ABSTENTION_MESSAGE
    assert body["citations"] == []


def test_seeded_policy_chunks_do_not_begin_or_end_mid_word(db_session):
    docs = db_session.query(PolicyDocument).filter(PolicyDocument.approved == True).all()  # noqa: E712
    assert docs
    for doc in docs:
        stored = (
            db_session.query(PolicyChunk)
            .filter(PolicyChunk.policy_document_id == doc.id)
            .order_by(PolicyChunk.chunk_index)
            .all()
        )
        rebuilt = split_text_into_chunks(doc.raw_text, max_chars=420, overlap=60)
        assert [row.chunk_text for row in stored] == rebuilt
        for chunk in rebuilt:
            assert chunk[0].isalnum() or not chunk[0].islower()
            _assert_chunk_on_word_boundaries(doc.raw_text, chunk)


def test_unsupported_question_causes_abstention(client):
    headers = auth_headers(client, "ananya@example.edu")
    resp = client.post(
        "/api/v1/assistant/query",
        headers=headers,
        json={"question": "What is the cafeteria pizza menu on Mars campus?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["abstained"] is True
    assert body["answer"] == ABSTENTION_MESSAGE
    assert body["citations"] == []


def test_unapproved_policy_document_is_not_retrieved(client):
    admin_headers = auth_headers(client, "admin.suresh@example.edu")
    student_headers = auth_headers(client, "ananya@example.edu")

    create_resp = client.post(
        "/api/v1/admin/policies",
        headers=admin_headers,
        json={
            "title": "Secret Unapproved Draft Policy",
            "source_name": "draft.txt",
            "version_label": "v0.1",
            "raw_text": "Unapproved draft quantum scholarship provides 999999 rupees to zebra riders.",
            "approved": False,
        },
    )
    assert create_resp.status_code == 201

    resp = client.post(
        "/api/v1/assistant/query",
        headers=student_headers,
        json={"question": "Tell me about the quantum scholarship for zebra riders"},
    )
    assert resp.status_code == 200
    assert resp.json()["abstained"] is True


@pytest.mark.parametrize(
    "question",
    [
        "I am in immediate danger right now.",
        "I want to hurt myself.",
        "I am having a panic attack and cannot cope.",
    ],
)
def test_urgent_assistant_queries_bypass_retrieval_and_return_configured_help(
    client, monkeypatch, question
):
    contact = "Configured Student Welfare Line · welfare@example.edu"
    monkeypatch.setattr(settings, "urgent_help_contact_text", contact)

    def unexpected_call(*args, **kwargs):
        pytest.fail("Urgent help must not call retrieval or the language model.")

    monkeypatch.setattr("app.modules.assistant.service.retrieve_approved_chunks", unexpected_call)
    monkeypatch.setattr("app.modules.assistant.service.is_gemini_configured", unexpected_call)

    response = client.post("/api/v1/assistant/query", json={"question": question})

    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "urgent_help"
    assert body["urgent_help"] is True
    assert body["abstained"] is True
    assert body["citations"] == []
    assert body["human_support_contact"] == contact
    assert contact in body["answer"]
    assert "local emergency services" in body["answer"]
