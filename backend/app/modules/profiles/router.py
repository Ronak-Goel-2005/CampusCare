from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.models import EligibilityCheck, User
from app.db.session import get_db
from app.modules.audit.service import record_audit_event

router = APIRouter()

ELIGIBILITY_RELEVANT_PROFILE_FIELDS = (
    "enrolled",
    "annual_family_income",
    "outstanding_fees",
    "already_received_benefit",
)


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=200)
    student_id: Optional[str] = Field(default=None, max_length=64)
    phone: Optional[str] = Field(default=None, max_length=32)
    college: Optional[str] = Field(default=None, max_length=200)
    degree: Optional[str] = Field(default=None, max_length=120)
    branch: Optional[str] = Field(default=None, max_length=120)
    academic_year: Optional[str] = Field(default=None, max_length=32)
    current_semester: Optional[int] = Field(default=None, ge=1, le=12)
    enrolled: Optional[bool] = None
    annual_family_income: Optional[int] = Field(default=None, ge=0)
    outstanding_fees: Optional[int] = Field(default=None, ge=0)
    already_received_benefit: Optional[bool] = None


COMPLETION_FIELDS = [
    ("full_name", "Full name"),
    ("student_id", "Student ID"),
    ("phone", "Phone number"),
    ("college", "College"),
    ("degree", "Degree"),
    ("branch", "Branch"),
    ("academic_year", "Academic year"),
    ("current_semester", "Current semester"),
    ("annual_family_income", "Annual family income"),
]


def _serialize_profile(user: User) -> dict:
    p = user.profile
    if not p:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")
    completed = []
    missing = []
    for key, label in COMPLETION_FIELDS:
        val = getattr(p, key)
        if val is not None and str(val).strip() != "":
            completed.append(key)
        else:
            missing.append({"key": key, "label": label})

    completion_pct = int(round((len(completed) / len(COMPLETION_FIELDS)) * 100)) if p.role == "student" else 100
    return {
        "id": p.id,
        "email": user.email,
        "role": user.role,
        "full_name": p.full_name,
        "student_id": p.student_id,
        "phone": p.phone,
        "college": p.college,
        "degree": p.degree,
        "branch": p.branch,
        "academic_year": p.academic_year,
        "current_semester": p.current_semester,
        "enrolled": p.enrolled,
        "annual_family_income": p.annual_family_income,
        "outstanding_fees": p.outstanding_fees,
        "already_received_benefit": p.already_received_benefit,
        "completion_percentage": completion_pct,
        "missing_fields": missing if p.role == "student" else [],
        "updated_at": p.updated_at,
    }


@router.get("/me")
def get_my_profile(current_user: User = Depends(get_current_user)):
    return _serialize_profile(current_user)


@router.put("/me")
def update_my_profile(
    payload: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    profile = current_user.profile
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found.")

    previous_relevant = {
        field: getattr(profile, field) for field in ELIGIBILITY_RELEVANT_PROFILE_FIELDS
    }

    profile.full_name = payload.full_name.strip()
    profile.student_id = payload.student_id.strip() if payload.student_id else None
    profile.phone = payload.phone.strip() if payload.phone else None
    profile.college = payload.college.strip() if payload.college else None
    profile.degree = payload.degree.strip() if payload.degree else None
    profile.branch = payload.branch.strip() if payload.branch else None
    profile.academic_year = payload.academic_year.strip() if payload.academic_year else None
    profile.current_semester = payload.current_semester

    if payload.enrolled is not None:
        profile.enrolled = payload.enrolled
    if payload.annual_family_income is not None:
        profile.annual_family_income = payload.annual_family_income
    if payload.outstanding_fees is not None:
        profile.outstanding_fees = payload.outstanding_fees
    if payload.already_received_benefit is not None:
        profile.already_received_benefit = payload.already_received_benefit

    changed_relevant_fields = [
        field
        for field in ELIGIBILITY_RELEVANT_PROFILE_FIELDS
        if getattr(profile, field) != previous_relevant[field]
    ]
    if changed_relevant_fields:
        db.query(EligibilityCheck).filter(
            EligibilityCheck.student_id == current_user.id,
            EligibilityCheck.is_stale == False,  # noqa: E712
        ).update(
            {
                EligibilityCheck.is_stale: True,
                EligibilityCheck.stale_at: datetime.now(timezone.utc),
            },
            synchronize_session=False,
        )
        record_audit_event(
            db,
            actor_id=current_user.id,
            event_type="eligibility_checks_marked_stale",
            entity_type="profile",
            entity_id=profile.id,
            metadata={"changed_fields": changed_relevant_fields},
        )

    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="profile_updated",
        entity_type="profile",
        entity_id=profile.id,
    )
    db.commit()
    db.refresh(current_user)
    data = _serialize_profile(current_user)
    data["eligibility_stale_marked"] = bool(changed_relevant_fields)
    return data
