from datetime import datetime, timedelta, timezone
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy.orm import Session

from app.db.models import Application, AuditEvent, EligibilityCheck, Notification, PolicyDocument, Service, SupportRequest, User
from app.modules.support.catalogue import SERVICES


LEGACY_STUDENT_EMAILS = {
    f"{name}.demo@example.edu": f"{name}@example.edu"
    for name in ("ananya", "rohan", "meera", "karthik", "priya", "arjun")
}
LEGACY_REFERENCES = {f"CC-2026-DEMO{index:02}": f"CC-2026-S{index:03}" for index in range(1, 4)}
SAMPLE_REQUESTS = (
    ("rohan@example.edu", "student-counselling", "morning", "submitted"),
    ("meera@example.edu", "academic-support", "afternoon", "acknowledged"),
    ("karthik@example.edu", "accessibility-support", "morning", "submitted"),
    ("priya@example.edu", "campus-health", "anytime", "acknowledged"),
    ("arjun@example.edu", "food-and-housing", "afternoon", "submitted"),
)

_LEGACY_COPY = {
    "[FICTIONAL DEMONSTRATION SCHEME] ": "",
    " (Fictional Demo)": "",
    " (fictional demo)": "",
    " (Demo)": "",
    " (Demo Officer)": "",
    " (Demo Admin)": "",
    " (Demo Coordinator)": "",
    "Fictional short-term": "Short-term",
    "Fictional grant": "Grant",
    "Fictional service": "Support",
    "in this fictional demonstration application": "in this application",
    "genuine within this fictional demo": "accurate",
    "this fictional demo service": "this service",
    "Maximum demo grant": "Maximum grant",
    "fictional threshold": "required threshold",
    "fictional scheme": "scheme",
    "fictional limit": "limit",
    "fictional maximum": "maximum",
    "fictional cycle": "cycle",
    "fictional application deadline": "application deadline",
    "Fictional deadline": "The deadline",
    "Fictional Policy Notice: ": "Overview: ",
    "Initial fictional demonstration rule set": "Initial rule set",
    "Fictional demo extension approved": "Fee extension approved",
    " (fictional demo decision)": "",
    "v1.0-demo": "v1.0",
    **LEGACY_REFERENCES,
}


def _clean_copy(text: str) -> str:
    for old, new in _LEGACY_COPY.items():
        text = text.replace(old, new)
    return text


def _update_copy(row, *fields: str) -> None:
    for field in fields:
        value = getattr(row, field)
        if isinstance(value, str):
            setattr(row, field, _clean_copy(value))


def upgrade_sample_content(db: Session, emails: set[str], policy_sources: set[str]) -> None:
    """Refresh previously seeded records without resetting accounts or workflow state."""
    users = db.query(User).filter(User.email.in_(emails | set(LEGACY_STUDENT_EMAILS))).all()
    reserved = {user.email for user in users}
    for user in users:
        current_email = LEGACY_STUDENT_EMAILS.get(user.email)
        if current_email and current_email not in reserved:
            user.email = current_email
        if user.profile:
            _update_copy(user.profile, "full_name", "college")

    for scheme in db.query(Service).filter(
        Service.slug.in_(("emergency-fee-relief", "learning-continuity-grant", "fee-extension")),
        Service.is_fictional.is_(True),
    ):
        _update_copy(scheme, "short_summary", "description", "processing_time", "declaration_text")
        for field in scheme.fields:
            _update_copy(field, "help_text")
        for rule_set in scheme.rule_sets:
            _update_copy(rule_set, "notes")
            for rule in rule_set.rules:
                _update_copy(rule, "pass_message", "failure_message")

    seeded_applications = db.query(Application).filter(Application.reference_number.in_(LEGACY_REFERENCES)).all()
    for application in seeded_applications:
        application.reference_number = LEGACY_REFERENCES[application.reference_number]
        for action in application.review_actions:
            _update_copy(action, "note")
    if users:
        user_ids = [user.id for user in users]
        for notice in db.query(Notification).filter(Notification.user_id.in_(user_ids)):
            _update_copy(notice, "title", "body")
        for check in db.query(EligibilityCheck).filter(EligibilityCheck.student_id.in_(user_ids)):
            _update_copy(check, "result_message")
            check.passed_conditions_json = [
                _clean_copy(value) if isinstance(value, str) else value for value in check.passed_conditions_json
            ]
            check.failed_conditions_json = [
                _clean_copy(value) if isinstance(value, str) else value for value in check.failed_conditions_json
            ]

    policies = db.query(PolicyDocument).filter(PolicyDocument.source_name.in_(policy_sources)).all()
    for policy in policies:
        _update_copy(policy, "title", "version_label", "raw_text")
    for event in db.query(AuditEvent).filter(
        AuditEvent.entity_type == "policy_document",
        AuditEvent.entity_id.in_([policy.id for policy in policies]),
    ):
        event.metadata_json = {
            key: _clean_copy(value) if key in {"title", "version"} and isinstance(value, str) else value
            for key, value in event.metadata_json.items()
        }
    db.query(AuditEvent).filter_by(event_type="demo_seed_completed").update({"event_type": "sample_data_loaded"})
    db.flush()


def seed_support_requests(db: Session) -> int:
    created = 0
    now = datetime.now(timezone.utc)
    examples = [
        *(("ananya@example.edu", slug, "anytime", "completed") for slug in SERVICES),
        *SAMPLE_REQUESTS,
    ]
    students = {
        user.email: user.id
        for user in db.query(User).filter(
            User.email.in_({email for email, *_ in examples}),
            User.role == "student",
        )
    }
    for index, (email, slug, contact_window, status) in enumerate(examples):
        student_id = students.get(email)
        if student_id is None:
            continue
        request_id = str(uuid5(NAMESPACE_URL, f"campuscare:sample-request:{email}:{slug}"))
        if db.get(SupportRequest, request_id):
            continue
        active_slug = slug if status in {"submitted", "acknowledged"} else None
        if active_slug and db.query(SupportRequest.id).filter_by(
            student_id=student_id, service_slug=slug,
        ).first():
            continue
        created_at = now - timedelta(days=3 + index)
        db.add(SupportRequest(
            id=request_id, student_id=student_id, service_slug=slug, active_service_slug=active_slug,
            contact_window=contact_window, status=status, created_at=created_at,
            updated_at=created_at if status == "submitted" else created_at + timedelta(days=1),
        ))
        created += 1
    return created
