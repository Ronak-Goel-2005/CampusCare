from datetime import date
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.deps import require_roles
from app.db.models import (
    Application,
    ApplicationDocument,
    AuditEvent,
    EligibilityRule,
    EligibilityRuleSet,
    Feedback,
    PolicyChunk,
    PolicyDocument,
    Service,
    User,
)
from app.db.session import get_db
from app.modules.audit.service import record_audit_event
from app.modules.catalogue.router import serialize_service
from app.modules.policies import policy_source_label, policy_title
from app.modules.rag.chunking import split_text_into_chunks
from app.modules.rag.gemini_client import embed_text_with_gemini

router = APIRouter()


class UpdateUserRoleRequest(BaseModel):
    role: str = Field(pattern="^(student|finance_officer|admin|welfare_coordinator)$")
    is_active: Optional[bool] = None


class RequiredDocInput(BaseModel):
    key: str = Field(min_length=2, max_length=80)
    label: str = Field(min_length=2, max_length=160)
    required: bool = True


class ServiceCreateUpdateRequest(BaseModel):
    slug: Optional[str] = Field(default=None, min_length=2, max_length=120)
    name: str = Field(min_length=3, max_length=200)
    short_summary: str = Field(min_length=5, max_length=400)
    description: str = Field(min_length=10)
    category: str = Field(default="financial_welfare", max_length=80)
    processing_time: str = Field(default="5–7 working days", max_length=120)
    deadline_date: Optional[date] = None
    max_amount_inr: Optional[int] = Field(default=None, ge=0)
    required_documents: list[RequiredDocInput] = Field(default_factory=list)
    declaration_text: str = Field(
        default="I declare that the submitted details are accurate.",
        min_length=10,
    )
    is_active: bool = True


class RuleItemInput(BaseModel):
    rule_key: str = Field(min_length=2, max_length=80)
    field_key: str = Field(min_length=2, max_length=80)
    operator: str = Field(pattern="^(eq|lte|lt|gte|gt|is_true|is_false|non_empty)$")
    expected_value: Any
    pass_message: str = Field(min_length=3, max_length=300)
    failure_message: str = Field(min_length=3, max_length=300)


class RuleSetUpdateRequest(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=400)
    rules: list[RuleItemInput] = Field(min_length=1)


class PolicyCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    source_name: str = Field(min_length=3, max_length=255)
    version_label: str = Field(default="v1.0", max_length=80)
    raw_text: str = Field(min_length=20)
    approved: bool = False


class PolicyApproveRequest(BaseModel):
    approved: bool


@router.get("/analytics")
def admin_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    users = db.query(User).all()
    apps = db.query(Application).options(joinedload(Application.service)).all()
    docs_count = db.query(ApplicationDocument).filter(ApplicationDocument.is_replaced == False).count()  # noqa: E712
    policies_count = db.query(PolicyDocument).count()
    approved_policies = db.query(PolicyDocument).filter(PolicyDocument.approved == True).count()  # noqa: E712

    by_status: dict[str, int] = {}
    by_scheme: dict[str, int] = {}
    for a in apps:
        by_status[a.status] = by_status.get(a.status, 0) + 1
        sname = a.service.name if a.service else "Unknown"
        by_scheme[sname] = by_scheme.get(sname, 0) + 1

    by_role: dict[str, int] = {}
    for u in users:
        by_role[u.role] = by_role.get(u.role, 0) + 1

    return {
        "totals": {
            "users": len(users),
            "applications": len(apps),
            "documents": docs_count,
            "policy_documents": policies_count,
            "approved_policy_documents": approved_policies,
        },
        "applications_by_status": [{"name": k, "count": v} for k, v in by_status.items()],
        "applications_by_scheme": [{"name": k, "count": v} for k, v in by_scheme.items()],
        "users_by_role": by_role,
    }


@router.get("/users")
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    users = db.query(User).options(joinedload(User.profile)).order_by(User.created_at.asc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "role": u.role,
            "is_active": u.is_active,
            "full_name": u.profile.full_name if u.profile else "",
            "student_id": u.profile.student_id if u.profile else None,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: str,
    payload: UpdateUserRoleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    user = db.query(User).options(joinedload(User.profile)).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if user.id == current_user.id and payload.role != "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot remove your own admin role.")

    prev_role = user.role
    user.role = payload.role
    if user.profile:
        user.profile.role = payload.role
    if payload.is_active is not None:
        user.is_active = payload.is_active

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="user_role_updated",
        entity_type="user",
        entity_id=user.id,
        metadata={"from_role": prev_role, "to_role": payload.role, "is_active": user.is_active},
    )
    db.commit()
    return {"id": user.id, "email": user.email, "role": user.role, "is_active": user.is_active}


@router.get("/services")
def admin_list_services(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    services = (
        db.query(Service)
        .options(joinedload(Service.rule_sets).joinedload(EligibilityRuleSet.rules), joinedload(Service.fields))
        .order_by(Service.created_at.asc())
        .all()
    )
    return [serialize_service(s, include_details=True) for s in services]


@router.post("/services", status_code=status.HTTP_201_CREATED)
def admin_create_service(
    payload: ServiceCreateUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    slug = (payload.slug or payload.name.lower().replace(" ", "-")).strip()
    if db.query(Service).filter(Service.slug == slug).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A scheme with this slug already exists.")

    srv = Service(
        slug=slug,
        name=payload.name.strip(),
        short_summary=payload.short_summary.strip(),
        description=payload.description.strip(),
        category=payload.category.strip(),
        processing_time=payload.processing_time.strip(),
        deadline_date=payload.deadline_date,
        max_amount_inr=payload.max_amount_inr,
        required_documents_json=[d.model_dump() for d in payload.required_documents],
        declaration_text=payload.declaration_text.strip(),
        is_fictional=True,
        is_active=payload.is_active,
    )
    db.add(srv)
    db.flush()

    rs = EligibilityRuleSet(service_id=srv.id, version=1, active=True, notes="Initial rule set")
    db.add(rs)
    db.flush()
    db.add(
        EligibilityRule(
            rule_set_id=rs.id,
            rule_key="enrolled_check",
            field_key="enrolled",
            operator="is_true",
            expected_value_json=True,
            pass_message="Student is currently enrolled.",
            failure_message="Student must be currently enrolled.",
            sort_order=1,
        )
    )
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="service_created",
        entity_type="service",
        entity_id=srv.id,
        metadata={"slug": srv.slug},
    )
    db.commit()
    return serialize_service(
        db.query(Service).options(joinedload(Service.rule_sets).joinedload(EligibilityRuleSet.rules), joinedload(Service.fields)).filter(Service.id == srv.id).first(),
        include_details=True,
    )


@router.patch("/services/{service_id}")
def admin_update_service(
    service_id: str,
    payload: ServiceCreateUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    srv = db.query(Service).filter(Service.id == service_id).first()
    if not srv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scheme not found.")

    srv.name = payload.name.strip()
    srv.short_summary = payload.short_summary.strip()
    srv.description = payload.description.strip()
    srv.category = payload.category.strip()
    srv.processing_time = payload.processing_time.strip()
    srv.deadline_date = payload.deadline_date
    srv.max_amount_inr = payload.max_amount_inr
    srv.required_documents_json = [d.model_dump() for d in payload.required_documents]
    srv.declaration_text = payload.declaration_text.strip()
    srv.is_active = payload.is_active

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="service_updated",
        entity_type="service",
        entity_id=srv.id,
        metadata={"slug": srv.slug, "is_active": srv.is_active},
    )
    db.commit()
    return serialize_service(
        db.query(Service).options(joinedload(Service.rule_sets).joinedload(EligibilityRuleSet.rules), joinedload(Service.fields)).filter(Service.id == srv.id).first(),
        include_details=True,
    )


@router.get("/services/{service_id}/rules")
def admin_get_service_rules(
    service_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    rule_sets = (
        db.query(EligibilityRuleSet)
        .options(joinedload(EligibilityRuleSet.rules))
        .filter(EligibilityRuleSet.service_id == service_id)
        .order_by(EligibilityRuleSet.version.desc())
        .all()
    )
    return [
        {
            "id": rs.id,
            "version": rs.version,
            "active": rs.active,
            "notes": rs.notes,
            "created_at": rs.created_at,
            "rules": [
                {
                    "rule_key": r.rule_key,
                    "field_key": r.field_key,
                    "operator": r.operator,
                    "expected_value": r.expected_value_json,
                    "pass_message": r.pass_message,
                    "failure_message": r.failure_message,
                }
                for r in rs.rules
            ],
        }
        for rs in rule_sets
    ]


@router.post("/services/{service_id}/rules", status_code=status.HTTP_201_CREATED)
def admin_publish_rule_set_version(
    service_id: str,
    payload: RuleSetUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    srv = db.query(Service).filter(Service.id == service_id).first()
    if not srv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scheme not found.")

    existing = (
        db.query(EligibilityRuleSet)
        .filter(EligibilityRuleSet.service_id == service_id)
        .order_by(EligibilityRuleSet.version.desc())
        .all()
    )
    next_version = (existing[0].version + 1) if existing else 1
    for rs in existing:
        rs.active = False

    new_rs = EligibilityRuleSet(
        service_id=service_id,
        version=next_version,
        active=True,
        notes=payload.notes or f"Published v{next_version} by admin",
    )
    db.add(new_rs)
    db.flush()

    for idx, r in enumerate(payload.rules, start=1):
        db.add(
            EligibilityRule(
                rule_set_id=new_rs.id,
                rule_key=r.rule_key,
                field_key=r.field_key,
                operator=r.operator,
                expected_value_json=r.expected_value,
                pass_message=r.pass_message,
                failure_message=r.failure_message,
                sort_order=idx,
            )
        )

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="eligibility_ruleset_published",
        entity_type="eligibility_rule_set",
        entity_id=new_rs.id,
        metadata={"service_slug": srv.slug, "version": next_version, "rule_count": len(payload.rules)},
    )
    db.commit()
    return {"id": new_rs.id, "version": next_version, "active": True, "rule_count": len(payload.rules)}


@router.get("/policies")
def admin_list_policies(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    docs = (
        db.query(PolicyDocument)
        .options(joinedload(PolicyDocument.chunks))
        .order_by(PolicyDocument.created_at.desc())
        .all()
    )
    return [
        {
            "id": d.id,
            "title": policy_title(d.title),
            "source_name": policy_source_label(d.source_name),
            "version_label": d.version_label,
            "approved": d.approved,
            "is_fictional": d.is_fictional,
            "chunk_count": len(d.chunks),
            "raw_text": d.raw_text,
            "created_at": d.created_at,
        }
        for d in docs
    ]


@router.post("/policies", status_code=status.HTTP_201_CREATED)
def admin_create_policy(
    payload: PolicyCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    doc = PolicyDocument(
        title=policy_title(payload.title),
        source_name=payload.source_name.strip(),
        version_label=payload.version_label.strip(),
        raw_text=payload.raw_text.strip(),
        approved=payload.approved,
        approved_by=current_user.id if payload.approved else None,
        is_fictional=True,
    )
    db.add(doc)
    db.flush()

    chunks = split_text_into_chunks(doc.raw_text, max_chars=420, overlap=60)
    for idx, chunk_str in enumerate(chunks):
        emb = embed_text_with_gemini(chunk_str)
        db.add(
            PolicyChunk(
                policy_document_id=doc.id,
                chunk_index=idx,
                chunk_text=chunk_str,
                embedding_json=emb,
                metadata_json={"title": doc.title, "source_name": doc.source_name, "version": doc.version_label},
            )
        )

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="policy_document_ingested",
        entity_type="policy_document",
        entity_id=doc.id,
        metadata={"title": doc.title, "approved": doc.approved, "chunk_count": len(chunks)},
    )
    db.commit()
    return {"id": doc.id, "title": doc.title, "approved": doc.approved, "chunk_count": len(chunks)}


@router.post("/policies/{policy_id}/approve")
def admin_approve_policy(
    policy_id: str,
    payload: PolicyApproveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    doc = db.query(PolicyDocument).filter(PolicyDocument.id == policy_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy document not found.")
    doc.approved = payload.approved
    doc.approved_by = current_user.id if payload.approved else None

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="policy_document_approval_changed",
        entity_type="policy_document",
        entity_id=doc.id,
        metadata={"approved": doc.approved},
    )
    db.commit()
    return {"id": doc.id, "approved": doc.approved}


@router.get("/audit-logs")
def admin_audit_logs(
    event_type: Optional[str] = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    query = db.query(AuditEvent)
    if event_type and event_type != "all":
        query = query.filter(AuditEvent.event_type == event_type)
    total = query.count()
    events = (
        query.order_by(AuditEvent.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    actor_ids = {e.actor_id for e in events if e.actor_id}
    actors = {}
    if actor_ids:
        for u in db.query(User).options(joinedload(User.profile)).filter(User.id.in_(actor_ids)).all():
            actors[u.id] = u.profile.full_name if u.profile else u.email

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [
            {
                "id": e.id,
                "actor_id": e.actor_id,
                "actor_name": actors.get(e.actor_id, "System") if e.actor_id else "System",
                "event_type": e.event_type,
                "entity_type": e.entity_type,
                "entity_id": e.entity_id,
                "metadata": e.metadata_json,
                "created_at": e.created_at,
            }
            for e in events
        ],
    }


@router.get("/feedback")
def admin_list_feedback(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    rows = db.query(Feedback).order_by(Feedback.created_at.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "application_id": r.application_id,
            "rating": r.rating,
            "comment": r.comment,
            "created_at": r.created_at,
        }
        for r in rows
    ]
