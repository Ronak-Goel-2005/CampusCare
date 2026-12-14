from typing import Optional
from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_optional_user
from app.db.models import Feedback, User
from app.db.session import get_db
from app.modules.admin.router import router as admin_router
from app.modules.applications.router import router as applications_router
from app.modules.assistant.router import router as assistant_router
from app.modules.auth.router import router as auth_router
from app.modules.catalogue.router import router as catalogue_router
from app.modules.documents.router import router as documents_router
from app.modules.eligibility.router import router as eligibility_router
from app.modules.notifications.router import router as notifications_router
from app.modules.profiles.router import router as profiles_router
from app.modules.rag.gemini_client import is_gemini_configured
from app.modules.support.router import router as support_router
from app.modules.workflow.router import router as staff_router

api_router = APIRouter()

api_router.include_router(auth_router, prefix="/auth", tags=["auth"])
api_router.include_router(profiles_router, prefix="/profiles", tags=["profiles"])
api_router.include_router(catalogue_router, prefix="/services", tags=["services"])
api_router.include_router(eligibility_router, prefix="/eligibility", tags=["eligibility"])
api_router.include_router(applications_router, prefix="/applications", tags=["applications"])
api_router.include_router(documents_router, prefix="/documents", tags=["documents"])
api_router.include_router(staff_router, prefix="/staff", tags=["staff"])
api_router.include_router(notifications_router, prefix="/notifications", tags=["notifications"])
api_router.include_router(assistant_router, prefix="/assistant", tags=["assistant"])
api_router.include_router(admin_router, prefix="/admin", tags=["admin"])
api_router.include_router(support_router, prefix="/support", tags=["support"])


@api_router.get("/system/status", tags=["system"])
def system_status():
    return {
        "app": settings.app_name,
        "environment": settings.environment,
        "database_mode": settings.db_mode,
        "gemini_configured": is_gemini_configured(),
    }


class FeedbackCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = Field(default=None, max_length=1000)
    application_id: Optional[str] = None


@api_router.post("/feedback", status_code=status.HTTP_201_CREATED, tags=["feedback"])
def submit_feedback(
    payload: FeedbackCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    fb = Feedback(
        user_id=current_user.id if current_user else None,
        application_id=payload.application_id,
        rating=payload.rating,
        comment=payload.comment.strip() if payload.comment else None,
    )
    db.add(fb)
    db.commit()
    return {"id": fb.id, "message": "Thank you for your feedback."}
