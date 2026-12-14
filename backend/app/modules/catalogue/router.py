import re
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.core.deps import get_optional_user
from app.db.models import EligibilityCheck, EligibilityRuleSet, Service, User
from app.db.session import get_db
from app.modules.policies import published_service_policy
from app.modules.support.guides import SERVICE_GUIDES

router = APIRouter()

SEARCH_SYNONYMS = {
    "cannot": {"cant", "unable"},
    "cant": {"cannot", "unable"},
    "pay": {"payment", "fee", "fees", "tuition", "dues"},
    "fee": {"fees", "tuition", "dues"},
    "fees": {"fee", "tuition", "dues"},
    "financial": {"assistance", "support", "relief", "grant", "extension"},
    "assistance": {"financial", "support", "relief", "grant", "extension"},
}

SERVICE_SEARCH_KEYWORDS = {
    "emergency-fee-relief": {"financial assistance", "pay fees", "cannot pay fees"},
    "learning-continuity-grant": {"financial assistance", "pay fees", "cannot pay fees"},
    "fee-extension": {"financial assistance", "pay fees", "cannot pay fees"},
}


def _search_tokens(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", text.lower()))


def _expanded_search_tokens(text: str) -> set[str]:
    tokens = _search_tokens(text)
    return tokens.union(*(SEARCH_SYNONYMS.get(token, set()) for token in tokens))


def _service_search_tokens(service: Service) -> set[str]:
    searchable_text = " ".join(
        [
            service.name,
            service.short_summary,
            service.description,
            service.category,
            *SERVICE_SEARCH_KEYWORDS.get(service.slug, set()),
        ]
    )
    return _search_tokens(searchable_text)


def serialize_service(service: Service, include_details: bool = False) -> dict:
    active_rule_set = next((rs for rs in service.rule_sets if rs.active), None)
    data = {
        "id": service.id,
        "slug": service.slug,
        "name": service.name,
        "short_summary": service.short_summary,
        "description": service.description,
        "category": service.category,
        "processing_time": service.processing_time,
        "deadline_date": service.deadline_date.isoformat() if service.deadline_date else None,
        "max_amount_inr": service.max_amount_inr,
        "required_documents": service.required_documents_json or [],
        "is_fictional": service.is_fictional,
        "is_active": service.is_active,
        "active_rule_set_version": active_rule_set.version if active_rule_set else None,
    }
    if include_details:
        data["declaration_text"] = service.declaration_text
        data["fields"] = [
            {
                "id": f.id,
                "field_key": f.field_key,
                "label": f.label,
                "field_type": f.field_type,
                "required": f.required,
                "options": f.options_json or [],
                "help_text": f.help_text,
                "sort_order": f.sort_order,
            }
            for f in service.fields
        ]
        data["eligibility_criteria"] = (
            [
                {
                    "rule_key": r.rule_key,
                    "field_key": r.field_key,
                    "operator": r.operator,
                    "expected_value": r.expected_value_json,
                    "description": r.pass_message,
                    "failure_message": r.failure_message,
                }
                for r in active_rule_set.rules
            ]
            if active_rule_set
            else []
        )
    return data


@router.get("")
@router.get("/")
def list_services(
    q: Optional[str] = Query(default=None, max_length=120),
    category: Optional[str] = Query(default=None, max_length=80),
    include_inactive: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    query = db.query(Service).options(
        joinedload(Service.rule_sets).joinedload(EligibilityRuleSet.rules),
        joinedload(Service.fields),
    )
    if not include_inactive:
        query = query.filter(Service.is_active == True)  # noqa: E712
    if category and category != "all":
        query = query.filter(Service.category == category)

    services = query.order_by(Service.created_at.asc()).all()
    if q and q.strip():
        query_tokens = _expanded_search_tokens(q.strip())
        services = [
            s
            for s in services
            if query_tokens.intersection(_service_search_tokens(s))
        ]
    return [serialize_service(s, include_details=True) for s in services]


@router.get("/{slug}")
def get_service_detail(
    slug: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    service = (
        db.query(Service)
        .options(
            joinedload(Service.rule_sets).joinedload(EligibilityRuleSet.rules),
            joinedload(Service.fields),
        )
        .filter(Service.slug == slug)
        .first()
    )
    if not service:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial support scheme not found.")
    data = serialize_service(service, include_details=True)
    data["guide"] = SERVICE_GUIDES.get(slug)
    data["policy"] = published_service_policy(db, slug)
    latest_check = None
    if current_user is not None:
        latest_check = (
            db.query(EligibilityCheck)
            .filter(
                EligibilityCheck.student_id == current_user.id,
                EligibilityCheck.service_id == service.id,
            )
            .order_by(EligibilityCheck.created_at.desc())
            .first()
        )
    data["latest_eligibility_check"] = (
        {
            "id": latest_check.id,
            "eligible": latest_check.eligible,
            "rule_set_version": latest_check.rule_set_version,
            "is_stale": bool(latest_check.is_stale),
            "stale_at": latest_check.stale_at,
            "created_at": latest_check.created_at,
        }
        if latest_check
        else None
    )
    return data
