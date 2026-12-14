from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.deps import require_roles
from app.db.models import (
    Application,
    EligibilityCheck,
    InformationRequest,
    Profile,
    ReviewAction,
    Service,
    User,
)
from app.db.session import get_db
from app.modules.applications.serializer import application_service_limit, serialize_application
from app.modules.applications.versioning import advance_application_version, require_expected_version
from app.modules.audit.service import record_audit_event, record_staff_read_audit_event
from app.modules.notifications.service import create_notification

router = APIRouter()


class StartReviewRequest(BaseModel):
    note: Optional[str] = Field(default="Finance Officer started reviewing this application.", max_length=1000)


class RequestInfoPayload(BaseModel):
    reason: str = Field(min_length=5, max_length=2000)
    requested_items: list[str] = Field(default_factory=list)
    expected_version: int = Field(ge=1)


class DecisionPayload(BaseModel):
    note: Optional[str] = Field(default=None, max_length=2000)
    approved_amount_inr: Optional[int] = Field(default=None, strict=True, gt=0)
    expected_version: int = Field(ge=1)


class RejectPayload(BaseModel):
    reason: str = Field(min_length=5, max_length=2000)
    expected_version: int = Field(ge=1)


def _load_staff_application(db: Session, application_id: str) -> Application:
    app = (
        db.query(Application)
        .options(
            joinedload(Application.service).joinedload(Service.fields),
            joinedload(Application.student).joinedload(Profile.user),
            joinedload(Application.eligibility_check),
            joinedload(Application.documents),
            joinedload(Application.review_actions).joinedload(ReviewAction.actor),
            joinedload(Application.information_requests).joinedload(InformationRequest.requester),
        )
        .populate_existing()
        .filter(Application.id == application_id)
        .first()
    )
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    return app


@router.get("/dashboard")
def staff_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    apps = (
        db.query(Application)
        .options(joinedload(Application.service), joinedload(Application.student))
        .filter(Application.status != "draft")
        .all()
    )
    counts = {
        "submitted": 0,
        "under_review": 0,
        "needs_information": 0,
        "resubmitted": 0,
        "approved": 0,
        "rejected": 0,
        "withdrawn": 0,
    }
    for a in apps:
        if a.status in counts:
            counts[a.status] += 1

    recent_actions = (
        db.query(ReviewAction)
        .options(joinedload(ReviewAction.actor), joinedload(ReviewAction.application).joinedload(Application.service))
        .order_by(ReviewAction.created_at.desc())
        .limit(12)
        .all()
    )

    return {
        "counts": {
            "new_applications": counts["submitted"] + counts["resubmitted"],
            "pending_reviews": counts["under_review"],
            "needs_information": counts["needs_information"],
            "approved": counts["approved"],
            "rejected": counts["rejected"],
            "total_non_draft": len(apps),
        },
        "status_breakdown": counts,
        "recent_activity": [
            {
                "id": act.id,
                "application_id": act.application_id,
                "reference_number": act.application.reference_number if act.application else None,
                "service_name": act.application.service.name if act.application and act.application.service else None,
                "action": act.action,
                "to_status": act.to_status,
                "note": act.note,
                "actor_name": act.actor.full_name if act.actor else "System",
                "created_at": act.created_at,
            }
            for act in recent_actions
        ],
    }


@router.get("/queue")
def review_queue(
    q: Optional[str] = Query(default=None, max_length=120),
    scheme: Optional[str] = Query(default=None, max_length=120),
    status_filter: Optional[str] = Query(default=None, alias="status", max_length=40),
    date_from: Optional[str] = Query(default=None, max_length=20),
    date_to: Optional[str] = Query(default=None, max_length=20),
    sort: str = Query(default="newest", pattern="^(newest|oldest)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    query = (
        db.query(Application)
        .options(
            joinedload(Application.service),
            joinedload(Application.student).joinedload(Profile.user),
            joinedload(Application.documents),
        )
        .filter(Application.status != "draft")
    )
    if status_filter and status_filter != "all":
        query = query.filter(Application.status == status_filter)

    apps = query.all()

    if scheme and scheme != "all":
        apps = [a for a in apps if a.service and a.service.slug == scheme]

    if q and q.strip():
        needle = q.strip().lower()
        apps = [
            a
            for a in apps
            if needle in a.reference_number.lower()
            or (a.student and needle in a.student.full_name.lower())
            or (a.student and a.student.student_id and needle in a.student.student_id.lower())
            or (a.student and a.student.user and needle in a.student.user.email.lower())
            or (a.service and needle in a.service.name.lower())
        ]

    if date_from:
        apps = [
            a
            for a in apps
            if (a.submitted_at or a.created_at).date().isoformat() >= date_from
        ]
    if date_to:
        apps = [
            a
            for a in apps
            if (a.submitted_at or a.created_at).date().isoformat() <= date_to
        ]

    apps.sort(
        key=lambda a: (a.submitted_at or a.created_at),
        reverse=(sort == "newest"),
    )

    total = len(apps)
    start = (page - 1) * page_size
    page_items = apps[start : start + page_size]

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": a.id,
                "reference_number": a.reference_number,
                "status": a.status,
                "version": a.version,
                "service_slug": a.service.slug if a.service else None,
                "service_name": a.service.name if a.service else "Scheme",
                "student_name": a.student.full_name if a.student else "Student",
                "student_code": a.student.student_id if a.student else None,
                "student_email": a.student.user.email if a.student and a.student.user else None,
                "eligibility_passed": a.eligibility_passed,
                "document_count": len([d for d in a.documents if not d.is_replaced]),
                "submitted_at": a.submitted_at,
                "updated_at": a.updated_at,
            }
            for a in page_items
        ],
    }


@router.get("/applications/{application_id}")
def get_staff_application_detail(
    application_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    app = _load_staff_application(db, application_id)
    data = serialize_application(app, include_student=True)
    if app.eligibility_check_id:
        chk = db.query(EligibilityCheck).filter(EligibilityCheck.id == app.eligibility_check_id).first()
        if chk:
            data["eligibility_detail"] = {
                "rule_set_version": chk.rule_set_version,
                "eligible": chk.eligible,
                "passed_conditions": chk.passed_conditions_json,
                "failed_conditions": chk.failed_conditions_json,
                "result_message": chk.result_message,
                "checked_at": chk.created_at,
            }
    record_staff_read_audit_event(
        db,
        actor_id=current_user.id,
        actor_role=current_user.role,
        event_type="staff_application_viewed",
        entity_type="application",
        entity_id=app.id,
        metadata={"reference_number": app.reference_number, "endpoint": "staff_application_detail"},
    )
    return data


@router.post("/applications/{application_id}/start-review")
def start_review(
    application_id: str,
    payload: StartReviewRequest = StartReviewRequest(),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    app = _load_staff_application(db, application_id)
    if app.status not in {"submitted", "resubmitted"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot start review when status is '{app.status}'.",
        )

    advance_application_version(db, app)
    prev = app.status
    app.status = "under_review"
    review_count = sum(1 for r in app.review_actions if r.action == "start_review") + 1
    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status=prev,
            to_status="under_review",
            action="start_review",
            note=payload.note,
        )
    )
    create_notification(
        db,
        user_id=app.student_id,
        event_key=f"app:{app.id}:under_review:{review_count}",
        title=f"Review Started ({app.reference_number})",
        body=f"Your application for {app.service.name} is now being reviewed by {current_user.profile.full_name}.",
        link_url=f"/applications/{app.id}",
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_review_started",
        entity_type="application",
        entity_id=app.id,
        metadata={"from_status": prev, "to_status": "under_review"},
    )
    db.commit()
    return serialize_application(_load_staff_application(db, app.id), include_student=True)


@router.post("/applications/{application_id}/request-info")
def request_more_information(
    application_id: str,
    payload: RequestInfoPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    app = _load_staff_application(db, application_id)
    require_expected_version(app, payload.expected_version)
    if app.status not in {"submitted", "under_review", "resubmitted"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot request additional information when status is '{app.status}'.",
        )

    advance_application_version(db, app)
    prev = app.status
    app.status = "needs_information"
    req_count = len(app.information_requests) + 1

    info_req = InformationRequest(
        application_id=app.id,
        requested_by=current_user.id,
        reason=payload.reason.strip(),
        requested_items_json=[item.strip() for item in payload.requested_items if item.strip()],
        status="open",
    )
    db.add(info_req)
    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status=prev,
            to_status="needs_information",
            action="request_information",
            note=payload.reason.strip(),
        )
    )
    create_notification(
        db,
        user_id=app.student_id,
        event_key=f"app:{app.id}:needs_info:{req_count}",
        title=f"More Information Needed ({app.reference_number})",
        body=f"Finance Officer requested: {payload.reason.strip()}",
        link_url=f"/applications/{app.id}",
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_information_requested",
        entity_type="application",
        entity_id=app.id,
        metadata={"from_status": prev, "requested_items": info_req.requested_items_json},
    )
    db.commit()
    return serialize_application(_load_staff_application(db, app.id), include_student=True)


@router.post("/applications/{application_id}/approve")
def approve_application(
    application_id: str,
    payload: DecisionPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    app = _load_staff_application(db, application_id)
    require_expected_version(app, payload.expected_version)
    if app.status not in {"submitted", "under_review", "resubmitted"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot approve application from status '{app.status}'.",
        )

    amount = payload.approved_amount_inr
    if amount is not None:
        limit = application_service_limit(app)
        if limit is None:
            raise HTTPException(status_code=400, detail="This scheme does not have a monetary award.")
        if amount > limit:
            raise HTTPException(
                status_code=400,
                detail=f"The approved amount must be at most ₹{limit:,}.",
            )

    advance_application_version(db, app)
    prev = app.status
    now = datetime.now(timezone.utc)
    app.status = "approved"
    app.decided_at = now
    app.approved_amount_inr = amount
    note_text = payload.note.strip() if payload.note else "Approved by the Finance Officer."

    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status=prev,
            to_status="approved",
            action="approve",
            note=note_text,
        )
    )
    create_notification(
        db,
        user_id=app.student_id,
        event_key=f"app:{app.id}:approved",
        title=f"Application Approved ({app.reference_number})",
        body=f"Your {app.service.name} application was approved. {note_text}",
        link_url=f"/applications/{app.id}",
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_approved",
        entity_type="application",
        entity_id=app.id,
        metadata={
            "from_status": prev,
            "reference_number": app.reference_number,
            "approved_amount_inr": amount,
        },
    )
    db.commit()
    return serialize_application(_load_staff_application(db, app.id), include_student=True)


@router.post("/applications/{application_id}/reject")
def reject_application(
    application_id: str,
    payload: RejectPayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("finance_officer", "admin")),
):
    app = _load_staff_application(db, application_id)
    require_expected_version(app, payload.expected_version)
    if app.status not in {"submitted", "under_review", "resubmitted", "needs_information"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot reject application from status '{app.status}'.",
        )

    advance_application_version(db, app)
    prev = app.status
    now = datetime.now(timezone.utc)
    app.status = "rejected"
    app.decided_at = now
    reason_text = payload.reason.strip()

    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status=prev,
            to_status="rejected",
            action="reject",
            note=reason_text,
        )
    )
    create_notification(
        db,
        user_id=app.student_id,
        event_key=f"app:{app.id}:rejected",
        title=f"Application Update ({app.reference_number})",
        body=f"Your {app.service.name} application was not approved. Reason: {reason_text}",
        link_url=f"/applications/{app.id}",
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_rejected",
        entity_type="application",
        entity_id=app.id,
        metadata={"from_status": prev, "reference_number": app.reference_number},
    )
    db.commit()
    return serialize_application(_load_staff_application(db, app.id), include_student=True)
