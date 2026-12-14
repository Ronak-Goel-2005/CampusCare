from dataclasses import asdict
from datetime import timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import get_optional_user, require_roles
from app.db.models import SupportRequest, User, utcnow
from app.db.session import get_db
from app.modules.audit.service import record_audit_event
from app.modules.notifications.service import create_notification
from app.modules.policies import published_service_policy
from app.modules.support.catalogue import SERVICES, SupportService
from app.modules.support.guides import SERVICE_GUIDES

router = APIRouter()
ACTIVE_STATUSES = ("submitted", "acknowledged")


class CreateSupportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service_slug: str
    contact_window: Literal["anytime", "morning", "afternoon"]


def _support_service(slug: str) -> SupportService:
    service = SERVICES.get(slug)
    if service is None:
        raise HTTPException(status_code=404, detail="Support service not found.")
    return service


def _serialize_request(item: SupportRequest) -> dict:
    service = SERVICES.get(item.service_slug)
    return {
        "id": item.id,
        "service_slug": item.service_slug,
        "service_name": service.name if service else "Campus support",
        "contact_window": item.contact_window,
        "status": item.status,
        "created_at": item.created_at.replace(tzinfo=timezone.utc),
        "updated_at": item.updated_at.replace(tzinfo=timezone.utc),
    }


@router.get("/services")
def list_support_services(category: str | None = None):
    return [service for service in SERVICES.values() if category is None or service.category == category]


@router.get("/services/{slug}")
def get_support_service(
    slug: str,
    response: Response,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    service = _support_service(slug)
    response.headers["Cache-Control"] = "no-store"
    active = None
    if user and user.role == "student":
        active = db.query(SupportRequest).filter_by(student_id=user.id, active_service_slug=slug).first()
    return {
        **asdict(service),
        "guide": SERVICE_GUIDES.get(slug),
        "policy": published_service_policy(db, slug),
        "active_request": _serialize_request(active) if active else None,
    }


@router.get("/requests/mine")
def my_support_requests(
    response: Response,
    db: Session = Depends(get_db),
    student: User = Depends(require_roles("student")),
):
    response.headers["Cache-Control"] = "no-store"
    items = (
        db.query(SupportRequest)
        .filter_by(student_id=student.id)
        .order_by(SupportRequest.created_at.desc())
        .all()
    )
    return [_serialize_request(item) for item in items]


@router.post("/requests", status_code=201)
def create_support_request(
    payload: CreateSupportRequest,
    response: Response,
    db: Session = Depends(get_db),
    student: User = Depends(require_roles("student")),
):
    if payload.service_slug not in SERVICES:
        raise HTTPException(status_code=404, detail="Support service not found.")
    response.headers["Cache-Control"] = "no-store"
    item = SupportRequest(
        student_id=student.id,
        service_slug=payload.service_slug,
        active_service_slug=payload.service_slug,
        contact_window=payload.contact_window,
    )
    db.add(item)
    try:
        db.flush()
        record_audit_event(
            db, actor_id=student.id, event_type="support_requested",
            entity_type="support_request", entity_id=item.id,
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(SupportRequest)
            .filter_by(student_id=student.id, active_service_slug=payload.service_slug)
            .first()
        )
        if existing is None:
            raise
        response.status_code = 200
        return _serialize_request(existing)
    return _serialize_request(item)


@router.get("/desk/requests")
def desk_support_requests(
    response: Response,
    db: Session = Depends(get_db),
    coordinator: User = Depends(require_roles("welfare_coordinator")),
):
    response.headers["Cache-Control"] = "no-store"
    rows = (
        db.query(SupportRequest, User.email)
        .join(User, User.id == SupportRequest.student_id)
        .filter(SupportRequest.status.in_(ACTIVE_STATUSES))
        .order_by(SupportRequest.created_at.asc())
        .all()
    )
    record_audit_event(
        db, actor_id=coordinator.id, event_type="welfare_queue_viewed",
        entity_type="support_request",
    )
    db.commit()
    return [{**_serialize_request(item), "student_email": email} for item, email in rows]


def _change_status(
    db: Session, item: SupportRequest, *, actor: User, target: str, allowed: tuple[str, ...],
) -> dict:
    changed = db.execute(
        update(SupportRequest)
        .where(SupportRequest.id == item.id, SupportRequest.status.in_(allowed))
        .values(
            status=target,
            updated_at=utcnow(),
            active_service_slug=item.service_slug if target in ACTIVE_STATUSES else None,
        )
    )
    if not changed.rowcount:
        db.refresh(item)
        if item.status != target:
            raise HTTPException(status_code=409, detail="This request has changed. Refresh and try again.")
        return _serialize_request(item)

    record_audit_event(
        db, actor_id=actor.id, event_type=f"support_request_{target}",
        entity_type="support_request", entity_id=item.id,
    )
    if target != "withdrawn":
        create_notification(
            db,
            user_id=item.student_id,
            title="CampusCare support request update",
            body="Open My Support Requests to see the latest update from the Welfare Desk.",
            event_key=f"support:{item.id}:{target}",
            link_url=f"/support/requests#{item.id}",
        )
    db.commit()
    db.refresh(item)
    return _serialize_request(item)


@router.post("/requests/{request_id}/withdraw")
def withdraw_support_request(
    request_id: str,
    response: Response,
    db: Session = Depends(get_db),
    student: User = Depends(require_roles("student")),
):
    response.headers["Cache-Control"] = "no-store"
    item = db.query(SupportRequest).filter_by(id=request_id, student_id=student.id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Support request not found.")
    return _change_status(db, item, actor=student, target="withdrawn", allowed=ACTIVE_STATUSES)


@router.post("/desk/requests/{request_id}/{action}")
def update_desk_support_request(
    request_id: str,
    action: Literal["acknowledge", "complete"],
    response: Response,
    db: Session = Depends(get_db),
    coordinator: User = Depends(require_roles("welfare_coordinator")),
):
    response.headers["Cache-Control"] = "no-store"
    item = db.get(SupportRequest, request_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Support request not found.")
    target, previous = ("acknowledged", "submitted") if action == "acknowledge" else ("completed", "acknowledged")
    return _change_status(db, item, actor=coordinator, target=target, allowed=(previous,))
