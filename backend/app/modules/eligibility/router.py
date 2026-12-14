from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.deps import get_current_user, get_optional_user
from app.db.models import Application, EligibilityCheck, EligibilityRuleSet, Service, User
from app.db.session import get_db
from app.modules.audit.service import record_audit_event
from app.modules.eligibility.evaluator import evaluate_rule_set

router = APIRouter()


class EligibilityCheckInput(BaseModel):
    enrolled: bool = True
    annual_family_income: int = Field(ge=0)
    outstanding_fees: int = Field(default=0, ge=0)
    already_received_benefit: bool = False
    temporary_disruption: bool = False
    extra_fields: dict[str, Any] = Field(default_factory=dict)


class LegacyEmergencyInput(BaseModel):
    annual_family_income: int = Field(ge=0)
    outstanding_fees: int = Field(ge=0)
    already_received_this_year: bool = False
    enrolled: bool = True


def find_eligible_alternative_services(
    db: Session,
    *,
    excluded_service_id: str,
    inputs: dict[str, Any],
) -> list[dict[str, Any]]:
    """Deterministically evaluate other active open schemes to suggest alternatives."""
    today = datetime.now(timezone.utc).date()
    other_services = (
        db.query(Service)
        .filter(Service.is_active == True, Service.id != excluded_service_id)  # noqa: E712
        .order_by(Service.name.asc())
        .all()
    )
    alternatives: list[dict[str, Any]] = []
    for candidate in other_services:
        if candidate.deadline_date and candidate.deadline_date < today:
            continue
        rule_set = (
            db.query(EligibilityRuleSet)
            .options(joinedload(EligibilityRuleSet.rules))
            .filter(EligibilityRuleSet.service_id == candidate.id, EligibilityRuleSet.active == True)  # noqa: E712
            .order_by(EligibilityRuleSet.version.desc())
            .first()
        )
        if not rule_set:
            continue
        evaluation = evaluate_rule_set(rule_set, inputs)
        if evaluation["eligible"]:
            alternatives.append(
                {
                    "service_id": candidate.id,
                    "service_slug": candidate.slug,
                    "service_name": candidate.name,
                    "short_summary": candidate.short_summary,
                    "processing_time": candidate.processing_time,
                    "max_amount_inr": candidate.max_amount_inr,
                    "rule_set_version": rule_set.version,
                    "passed_conditions": [c["message"] for c in evaluation["passed_conditions"]],
                    "result_message": evaluation["result_message"],
                }
            )
    return alternatives


def run_eligibility_for_service(
    db: Session,
    *,
    service: Service,
    inputs: dict[str, Any],
    student_user: Optional[User] = None,
    persist: bool = True,
    include_alternatives: bool = True,
) -> dict[str, Any]:
    rule_set = (
        db.query(EligibilityRuleSet)
        .options(joinedload(EligibilityRuleSet.rules))
        .filter(EligibilityRuleSet.service_id == service.id, EligibilityRuleSet.active == True)  # noqa: E712
        .order_by(EligibilityRuleSet.version.desc())
        .first()
    )
    if not rule_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active eligibility rule set is configured for this scheme.",
        )

    evaluation = evaluate_rule_set(rule_set, inputs)
    check_id: Optional[str] = None

    if persist and student_user is not None:
        check = EligibilityCheck(
            student_id=student_user.id,
            service_id=service.id,
            rule_set_id=rule_set.id,
            rule_set_version=rule_set.version,
            input_snapshot_json=inputs,
            eligible=evaluation["eligible"],
            passed_conditions_json=[c["message"] for c in evaluation["passed_conditions"]],
            failed_conditions_json=[c["message"] for c in evaluation["failed_conditions"]],
            result_message=evaluation["result_message"],
            is_stale=False,
            stale_at=None,
        )
        db.add(check)
        db.flush()
        check_id = check.id

        # Link fresh check to any existing draft application for this scheme
        db.query(Application).filter(
            Application.student_id == student_user.id,
            Application.service_id == service.id,
            Application.status == "draft",
        ).update(
            {
                Application.eligibility_check_id: check.id,
                Application.eligibility_passed: evaluation["eligible"],
            },
            synchronize_session=False,
        )

        record_audit_event(
            db,
            actor_id=student_user.id,
            event_type="eligibility_checked",
            entity_type="eligibility_check",
            entity_id=check.id,
            metadata={
                "service_slug": service.slug,
                "rule_set_version": rule_set.version,
                "eligible": evaluation["eligible"],
            },
        )
        db.commit()

    alternatives: list[dict[str, Any]] = []
    if include_alternatives and not evaluation["eligible"]:
        alternatives = find_eligible_alternative_services(
            db,
            excluded_service_id=service.id,
            inputs=inputs,
        )

    return {
        "check_id": check_id,
        "service_slug": service.slug,
        "service_name": service.name,
        "is_stale": False,
        "alternative_services": alternatives,
        "welfare_office_contact": settings.urgent_help_contact_text,
        **evaluation,
    }


@router.post("/{slug}/check")
def check_service_eligibility(
    slug: str,
    payload: EligibilityCheckInput,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    service = db.query(Service).filter(Service.slug == slug, Service.is_active == True).first()  # noqa: E712
    if not service:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Financial scheme not found or inactive.")

    inputs = {
        "enrolled": payload.enrolled,
        "annual_family_income": payload.annual_family_income,
        "outstanding_fees": payload.outstanding_fees,
        "already_received_benefit": payload.already_received_benefit,
        "temporary_disruption": payload.temporary_disruption,
        **payload.extra_fields,
    }
    return run_eligibility_for_service(
        db,
        service=service,
        inputs=inputs,
        student_user=current_user,
        persist=current_user is not None,
    )


@router.post("/emergency-fee-relief/legacy-check")
def legacy_emergency_check(payload: LegacyEmergencyInput, db: Session = Depends(get_db)):
    service = db.query(Service).filter(Service.slug == "emergency-fee-relief").first()
    if not service:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scheme not found.")
    inputs = {
        "enrolled": payload.enrolled,
        "annual_family_income": payload.annual_family_income,
        "outstanding_fees": payload.outstanding_fees,
        "already_received_benefit": payload.already_received_this_year,
    }
    return run_eligibility_for_service(db, service=service, inputs=inputs, student_user=None, persist=False)


@router.get("/history")
def get_my_eligibility_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    checks = (
        db.query(EligibilityCheck)
        .filter(EligibilityCheck.student_id == current_user.id)
        .order_by(EligibilityCheck.created_at.desc())
        .limit(20)
        .all()
    )
    service_map = {s.id: s for s in db.query(Service).all()}
    return [
        {
            "id": c.id,
            "service_id": c.service_id,
            "service_slug": service_map[c.service_id].slug if c.service_id in service_map else None,
            "service_name": service_map[c.service_id].name if c.service_id in service_map else "Scheme",
            "rule_set_version": c.rule_set_version,
            "eligible": c.eligible,
            "passed_conditions": c.passed_conditions_json,
            "failed_conditions": c.failed_conditions_json,
            "result_message": c.result_message,
            "is_stale": bool(c.is_stale),
            "stale_at": c.stale_at,
            "created_at": c.created_at,
        }
        for c in checks
    ]
