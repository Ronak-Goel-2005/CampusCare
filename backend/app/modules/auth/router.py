from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.deps import get_current_user
from app.core.rate_limit import rate_limit_auth
from app.core.security import (
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from app.db.models import PasswordResetToken, Profile, User
from app.db.sample_content import LEGACY_STUDENT_EMAILS
from app.db.session import get_db
from app.modules.audit.service import record_audit_event

router = APIRouter()


class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=200)
    student_id: Optional[str] = Field(default=None, max_length=64)
    college: Optional[str] = Field(default=None, max_length=200)
    degree: Optional[str] = Field(default=None, max_length=120)
    branch: Optional[str] = Field(default=None, max_length=120)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


def _serialize_auth_user(user: User) -> dict:
    profile = user.profile
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "full_name": profile.full_name if profile else "",
        "student_id": profile.student_id if profile else None,
        "college": profile.college if profile else None,
        "degree": profile.degree if profile else None,
        "branch": profile.branch if profile else None,
        "enrolled": profile.enrolled if profile else True,
    }


@router.post("/register", status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit_auth)])
def register_student(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    # Registration always creates a student account; elevated roles cannot be self-assigned.
    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="student",
        is_active=True,
    )
    db.add(user)
    db.flush()

    profile = Profile(
        id=user.id,
        full_name=payload.full_name.strip(),
        student_id=payload.student_id.strip() if payload.student_id else None,
        college=payload.college.strip() if payload.college else "Deccan Institute of Technology",
        degree=payload.degree.strip() if payload.degree else None,
        branch=payload.branch.strip() if payload.branch else None,
        enrolled=True,
        role="student",
    )
    db.add(profile)
    db.flush()
    record_audit_event(
        db,
        actor_id=user.id,
        event_type="student_registered",
        entity_type="user",
        entity_id=user.id,
        metadata={"role": "student"},
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role, user.email)
    response.set_cookie(
        key="cc_access_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
    )
    user_loaded = db.query(User).options(joinedload(User.profile)).filter(User.id == user.id).first()
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_auth_user(user_loaded),
    }


@router.post("/login", dependencies=[Depends(rate_limit_auth)])
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    accounts = db.query(User).options(joinedload(User.profile))
    user = accounts.filter_by(email=email).first()
    if user is None and email in LEGACY_STUDENT_EMAILS:
        user = accounts.filter_by(email=LEGACY_STUDENT_EMAILS[email]).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    token = create_access_token(user.id, user.role, user.email)
    response.set_cookie(
        key="cc_access_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
    )
    record_audit_event(
        db,
        actor_id=user.id,
        event_type="user_logged_in",
        entity_type="user",
        entity_id=user.id,
        metadata={"role": user.role},
    )
    db.commit()
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _serialize_auth_user(user),
    }


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("cc_access_token")
    return {"message": "Logged out successfully."}


@router.get("/me")
def me(current_user: User = Depends(get_current_user)):
    return _serialize_auth_user(current_user)


@router.post("/forgot-password", dependencies=[Depends(rate_limit_auth)])
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    dev_reset_token: Optional[str] = None

    if user:
        raw_token, token_hash = generate_reset_token()
        prt = PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
        db.add(prt)
        record_audit_event(
            db,
            actor_id=user.id,
            event_type="password_reset_requested",
            entity_type="user",
            entity_id=user.id,
        )
        db.commit()
        if settings.environment == "development":
            dev_reset_token = raw_token

    response_data = {
        "message": "If an account exists for that email, password reset instructions have been generated.",
    }
    if dev_reset_token:
        response_data["dev_reset_token"] = dev_reset_token
        response_data["dev_note"] = "Development mode only: email delivery is disabled, use this reset token on /reset-password."
    return response_data


@router.post("/reset-password", dependencies=[Depends(rate_limit_auth)])
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hash_reset_token(payload.token.strip())
    prt = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash)
        .first()
    )
    now = datetime.now(timezone.utc)
    if not prt or prt.used_at is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or already used reset token.")

    exp = prt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if now > exp:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")

    user = db.query(User).filter(User.id == prt.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.password_hash = hash_password(payload.new_password)
    prt.used_at = now
    record_audit_event(
        db,
        actor_id=user.id,
        event_type="password_reset_completed",
        entity_type="user",
        entity_id=user.id,
    )
    db.commit()
    return {"message": "Password has been reset successfully. You may now sign in."}


@router.get("/demo-accounts", include_in_schema=False)
def list_sample_accounts(db: Session = Depends(get_db)):
    """Keep the existing development directory available to API clients."""
    if settings.environment != "development":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not available outside development.")
    users = db.query(User).options(joinedload(User.profile)).order_by(User.role.asc(), User.email.asc()).all()
    accounts = [
        {
            "email": u.email,
            "role": u.role,
            "full_name": u.profile.full_name if u.profile else u.email,
            "is_synthetic_demo": u.email.endswith("@example.edu"),
        }
        for u in users
        if u.email.endswith("@example.edu")
    ]
    return {
        "accounts": accounts,
        "password_hint": "Use the password configured for sample data.",
        "notice": "This directory contains sample accounts.",
    }
