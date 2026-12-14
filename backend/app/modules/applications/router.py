import secrets
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.deps import require_roles
from app.db.models import (
    Application,
    ApplicationDocument,
    EligibilityCheck,
    InformationRequest,
    Profile,
    ReviewAction,
    Service,
    User,
)
from app.db.session import get_db
from app.modules.applications.serializer import build_timeline, serialize_application
from app.modules.applications.versioning import advance_application_version
from app.modules.audit.service import record_audit_event, record_staff_read_audit_event
from app.modules.eligibility.router import run_eligibility_for_service
from app.modules.notifications.service import create_notification

router = APIRouter()

ACTIVE_APPLICATION_STATUSES = {"draft", "submitted", "under_review", "needs_information", "resubmitted"}
WITHDRAWABLE_STATUSES = {"draft", "submitted", "under_review", "needs_information", "resubmitted"}


class CreateDraftRequest(BaseModel):
    service_slug: str = Field(min_length=2, max_length=120)
    form_data: dict[str, Any] = Field(default_factory=dict)
    eligibility_check_id: Optional[str] = None


class UpdateDraftRequest(BaseModel):
    form_data: dict[str, Any] = Field(default_factory=dict)
    declaration_accepted: Optional[bool] = None


class SubmitApplicationRequest(BaseModel):
    declaration_accepted: bool
    form_data: Optional[dict[str, Any]] = None


class ResubmitApplicationRequest(BaseModel):
    response_note: str = Field(min_length=3, max_length=2000)
    form_data: Optional[dict[str, Any]] = None


def _generate_reference_number(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    for _ in range(8):
        token = secrets.token_hex(3).upper()
        ref = f"CC-{year}-{token}"
        if not db.query(Application).filter(Application.reference_number == ref).first():
            return ref
    return f"CC-{year}-{secrets.token_hex(4).upper()}"


def _load_application(db: Session, application_id: str) -> Application:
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


def _assert_student_owner(app: Application, user: User) -> None:
    if user.role == "student" and app.student_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot access another student's application.")


def _validate_required_application_data(
    db: Session,
    app: Application,
    form_data: dict[str, Any],
) -> list[ApplicationDocument]:
    missing_fields = []
    for field in app.service.fields:
        if field.required:
            value = form_data.get(field.field_key)
            if value is None or str(value).strip() == "":
                missing_fields.append(field.label)
    if missing_fields:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Please complete required fields: {', '.join(missing_fields)}.",
        )

    active_docs = (
        db.query(ApplicationDocument)
        .filter(
            ApplicationDocument.application_id == app.id,
            ApplicationDocument.is_replaced == False,  # noqa: E712
        )
        .all()
    )
    uploaded_types = {document.document_type for document in active_docs}
    required_docs = [
        document
        for document in (app.service.required_documents_json or [])
        if document.get("required", True)
    ]
    missing_docs = [
        document["label"]
        for document in required_docs
        if document["key"] not in uploaded_types
    ]
    if missing_docs or not active_docs:
        detail = (
            f"Missing required supporting document(s): {', '.join(missing_docs)}."
            if missing_docs
            else "At least one supporting document must be uploaded before submission."
        )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    return active_docs


@router.get("/workflow")
def workflow_reference():
    return {
        "states": [
            "draft",
            "submitted",
            "under_review",
            "needs_information",
            "resubmitted",
            "approved",
            "rejected",
            "withdrawn",
        ],
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_draft(
    payload: CreateDraftRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    service = (
        db.query(Service)
        .options(joinedload(Service.fields))
        .filter(Service.slug == payload.service_slug, Service.is_active == True)  # noqa: E712
        .first()
    )
    if not service:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected scheme not found or inactive.")

    # Duplicate active application check
    existing = (
        db.query(Application)
        .filter(
            Application.student_id == current_user.id,
            Application.service_id == service.id,
            Application.status.in_(ACTIVE_APPLICATION_STATUSES),
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"You already have an active application ({existing.reference_number}) for {service.name}. Please resume or withdraw it first.",
        )

    elig_passed: Optional[bool] = None
    elig_check_id: Optional[str] = None
    if payload.eligibility_check_id:
        chk = (
            db.query(EligibilityCheck)
            .filter(
                EligibilityCheck.id == payload.eligibility_check_id,
                EligibilityCheck.student_id == current_user.id,
                EligibilityCheck.service_id == service.id,
            )
            .first()
        )
        if chk:
            elig_check_id = chk.id
            elig_passed = chk.eligible
    else:
        latest_chk = (
            db.query(EligibilityCheck)
            .filter(
                EligibilityCheck.student_id == current_user.id,
                EligibilityCheck.service_id == service.id,
            )
            .order_by(EligibilityCheck.created_at.desc())
            .first()
        )
        if latest_chk:
            elig_check_id = latest_chk.id
            elig_passed = latest_chk.eligible

    ref = _generate_reference_number(db)
    app = Application(
        reference_number=ref,
        student_id=current_user.id,
        service_id=service.id,
        status="draft",
        form_data_json=payload.form_data or {},
        declaration_accepted=False,
        eligibility_check_id=elig_check_id,
        eligibility_passed=elig_passed,
    )
    db.add(app)
    db.flush()

    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status=None,
            to_status="draft",
            action="created_draft",
            note="Application draft created.",
        )
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_draft_created",
        entity_type="application",
        entity_id=app.id,
        metadata={"reference_number": ref, "service_slug": service.slug},
    )
    db.commit()
    return serialize_application(_load_application(db, app.id))


@router.get("/mine")
def list_my_applications(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    apps = (
        db.query(Application)
        .options(
            joinedload(Application.service).joinedload(Service.fields),
            joinedload(Application.eligibility_check),
            joinedload(Application.documents),
            joinedload(Application.review_actions).joinedload(ReviewAction.actor),
            joinedload(Application.information_requests).joinedload(InformationRequest.requester),
        )
        .filter(Application.student_id == current_user.id)
        .order_by(Application.updated_at.desc())
        .all()
    )
    return [serialize_application(a) for a in apps]


@router.get("/{application_id}")
def get_application(
    application_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student", "finance_officer", "admin")),
):
    app = _load_application(db, application_id)
    _assert_student_owner(app, current_user)
    data = serialize_application(app, include_student=(current_user.role in {"finance_officer", "admin"}))
    record_staff_read_audit_event(
        db,
        actor_id=current_user.id,
        actor_role=current_user.role,
        event_type="staff_application_viewed",
        entity_type="application",
        entity_id=app.id,
        metadata={"reference_number": app.reference_number, "endpoint": "application_detail"},
    )
    return data


@router.patch("/{application_id}")
def update_draft(
    application_id: str,
    payload: UpdateDraftRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    app = _load_application(db, application_id)
    _assert_student_owner(app, current_user)

    if app.status not in {"draft", "needs_information"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Submitted or decided applications cannot be edited.",
        )

    merged = dict(app.form_data_json or {})
    merged.update(payload.form_data or {})
    app.form_data_json = merged

    if payload.declaration_accepted is not None and app.status == "draft":
        app.declaration_accepted = payload.declaration_accepted
        if payload.declaration_accepted:
            app.declaration_accepted_at = datetime.now(timezone.utc)

    db.commit()
    return serialize_application(_load_application(db, app.id))


@router.post("/{application_id}/submit")
def submit_application(
    application_id: str,
    payload: SubmitApplicationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    app = _load_application(db, application_id)
    _assert_student_owner(app, current_user)

    # Prevent duplicate submission on double-click or already-submitted application
    if app.status != "draft":
        if app.status in {"submitted", "under_review", "resubmitted"}:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Application {app.reference_number} has already been submitted.",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot submit application from status '{app.status}'.",
        )

    if not payload.declaration_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must accept the declaration before submitting.",
        )

    if not app.service.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This scheme is inactive. Your draft is still available, but it cannot be submitted.",
        )
    if app.service.deadline_date and app.service.deadline_date < datetime.now(timezone.utc).date():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The scheme deadline has passed. Your draft is still available, but it cannot be submitted.",
        )

    form_data = dict(app.form_data_json or {})
    if payload.form_data:
        form_data.update(payload.form_data)
    active_docs = _validate_required_application_data(db, app, form_data)
    app.form_data_json = form_data

    # Recheck deterministic eligibility using latest profile + application inputs
    profile = current_user.profile
    elig_inputs = {
        "enrolled": bool(profile.enrolled),
        "annual_family_income": profile.annual_family_income if profile.annual_family_income is not None else form_data.get("annual_family_income", 0),
        "outstanding_fees": profile.outstanding_fees if profile.outstanding_fees is not None else form_data.get("outstanding_fees", 0),
        "already_received_benefit": bool(profile.already_received_benefit),
        "temporary_disruption": bool(form_data.get("disruption_summary") or form_data.get("disruption_category")),
    }
    elig_result = run_eligibility_for_service(
        db,
        service=app.service,
        inputs=elig_inputs,
        student_user=current_user,
        persist=True,
        include_alternatives=False,
    )

    advance_application_version(db, app)
    now = datetime.now(timezone.utc)
    app.declaration_accepted = True
    app.declaration_accepted_at = now
    app.eligibility_check_id = elig_result.get("check_id")
    app.eligibility_passed = elig_result.get("eligible")
    app.status = "submitted"
    app.submitted_at = now
    service = app.service
    app.submission_snapshot_json = {
        "scheme": {
            "id": service.id,
            "slug": service.slug,
            "name": service.name,
            "category": service.category,
            "deadline_date": service.deadline_date.isoformat() if service.deadline_date else None,
            "max_amount_inr": service.max_amount_inr,
            "required_documents": service.required_documents_json,
            "declaration_text": service.declaration_text,
            "rule_set_version": elig_result.get("rule_set_version"),
        },
        "form_data": form_data,
    }

    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status="draft",
            to_status="submitted",
            action="submitted",
            note="Application submitted by student with required evidence.",
        )
    )

    # Notify student (idempotent via event_key)
    create_notification(
        db,
        user_id=current_user.id,
        event_key=f"app:{app.id}:submitted",
        title=f"Application Submitted ({app.reference_number})",
        body=f"Your application for {app.service.name} has been submitted for Finance Officer review.",
        link_url=f"/applications/{app.id}",
    )

    # Notify finance officers
    officers = db.query(User).filter(User.role == "finance_officer", User.is_active == True).all()  # noqa: E712
    for officer in officers:
        create_notification(
            db,
            user_id=officer.id,
            event_key=f"staff:app:{app.id}:submitted:{officer.id}",
            title=f"New Application ({app.reference_number})",
            body=f"{profile.full_name} submitted an application for {app.service.name}.",
            link_url=f"/staff/applications/{app.id}",
        )

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_submitted",
        entity_type="application",
        entity_id=app.id,
        metadata={
            "reference_number": app.reference_number,
            "eligibility_passed": app.eligibility_passed,
            "document_count": len(active_docs),
        },
    )
    db.commit()
    return serialize_application(_load_application(db, app.id))


@router.post("/{application_id}/resubmit")
def resubmit_application(
    application_id: str,
    payload: ResubmitApplicationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    app = _load_application(db, application_id)
    _assert_student_owner(app, current_user)

    if app.status != "needs_information":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only applications awaiting additional information can be resubmitted.",
        )

    form_data = dict(app.form_data_json or {})
    if payload.form_data:
        form_data.update(payload.form_data)
    _validate_required_application_data(db, app, form_data)
    advance_application_version(db, app)
    app.form_data_json = form_data

    now = datetime.now(timezone.utc)
    open_reqs = [r for r in app.information_requests if r.status == "open"]
    for req in open_reqs:
        req.status = "resolved"
        req.student_response_note = payload.response_note.strip()
        req.resolved_at = now

    resubmit_count = sum(1 for a in app.review_actions if a.action == "resubmitted") + 1
    app.status = "resubmitted"

    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status="needs_information",
            to_status="resubmitted",
            action="resubmitted",
            note=payload.response_note.strip(),
        )
    )

    create_notification(
        db,
        user_id=current_user.id,
        event_key=f"app:{app.id}:resubmitted:{resubmit_count}",
        title=f"Information Resubmitted ({app.reference_number})",
        body="Your updated details and documents have been sent back to the Finance Officer.",
        link_url=f"/applications/{app.id}",
    )

    officers = db.query(User).filter(User.role == "finance_officer", User.is_active == True).all()  # noqa: E712
    for officer in officers:
        create_notification(
            db,
            user_id=officer.id,
            event_key=f"staff:app:{app.id}:resubmitted:{resubmit_count}:{officer.id}",
            title=f"Application Resubmitted ({app.reference_number})",
            body=f"{current_user.profile.full_name} responded to the information request.",
            link_url=f"/staff/applications/{app.id}",
        )

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_resubmitted",
        entity_type="application",
        entity_id=app.id,
        metadata={"reference_number": app.reference_number, "resubmit_count": resubmit_count},
    )
    db.commit()
    return serialize_application(_load_application(db, app.id))


@router.post("/{application_id}/withdraw")
def withdraw_application(
    application_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student")),
):
    app = _load_application(db, application_id)
    _assert_student_owner(app, current_user)

    if app.status not in WITHDRAWABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This application can no longer be withdrawn.",
        )

    advance_application_version(db, app)
    prev = app.status
    app.status = "withdrawn"
    db.add(
        ReviewAction(
            application_id=app.id,
            actor_id=current_user.id,
            from_status=prev,
            to_status="withdrawn",
            action="withdrawn",
            note="Withdrawn by student.",
        )
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="application_withdrawn",
        entity_type="application",
        entity_id=app.id,
        metadata={"previous_status": prev},
    )
    db.commit()
    return serialize_application(_load_application(db, app.id))


@router.get("/{application_id}/timeline")
def get_application_timeline(
    application_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("student", "finance_officer", "admin")),
):
    app = _load_application(db, application_id)
    _assert_student_owner(app, current_user)
    return {
        "application_id": app.id,
        "reference_number": app.reference_number,
        "status": app.status,
        "timeline": build_timeline(app),
    }
