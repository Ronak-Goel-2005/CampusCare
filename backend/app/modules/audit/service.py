from typing import Any, Optional
from sqlalchemy.orm import Session
from app.core.request_context import get_request_id
from app.db.models import AuditEvent

STAFF_READ_ROLES = {"finance_officer", "admin"}


def record_audit_event(
    db: Session,
    *,
    actor_id: Optional[str],
    event_type: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    metadata: Optional[dict[str, Any]] = None,
    request_id: Optional[str] = None,
) -> AuditEvent:
    """Persist a structured audit log entry without sensitive credentials or file contents."""
    event_metadata = dict(metadata or {})
    effective_request_id = request_id or get_request_id()
    if effective_request_id and "request_id" not in event_metadata:
        event_metadata["request_id"] = effective_request_id

    event = AuditEvent(
        actor_id=actor_id,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=entity_id,
        metadata_json=event_metadata,
    )
    db.add(event)
    return event


def record_staff_read_audit_event(
    db: Session,
    *,
    actor_id: str,
    actor_role: str,
    event_type: str,
    entity_type: str,
    entity_id: str,
    metadata: Optional[dict[str, Any]] = None,
) -> Optional[AuditEvent]:
    """Record and commit a staff read audit event without affecting student reads."""
    if actor_role not in STAFF_READ_ROLES:
        return None
    event_metadata = {"actor_role": actor_role, **(metadata or {})}
    event = record_audit_event(
        db,
        actor_id=actor_id,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=entity_id,
        metadata=event_metadata,
    )
    db.commit()
    return event
