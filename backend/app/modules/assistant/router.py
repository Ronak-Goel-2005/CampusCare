from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_optional_user
from app.core.rate_limit import rate_limit_assistant
from app.db.models import ChatSession, User
from app.db.session import get_db
from app.modules.assistant.service import answer_policy_question
from app.modules.rag.gemini_client import is_gemini_configured

router = APIRouter()


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    session_id: Optional[str] = None


@router.get("/status")
def assistant_status():
    return {
        "gemini_configured": is_gemini_configured(),
        "mode": "gemini_rag" if is_gemini_configured() else "extractive_approved_policy_fallback",
    }


@router.post("/query", dependencies=[Depends(rate_limit_assistant)])
def assistant_query(
    payload: AssistantQuestion,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    return answer_policy_question(
        db,
        question=payload.question.strip(),
        user_id=current_user.id if current_user else None,
        session_id=payload.session_id,
    )


@router.get("/sessions")
def list_my_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.updated_at.desc())
        .limit(15)
        .all()
    )
    return [
        {
            "id": s.id,
            "title": s.title,
            "created_at": s.created_at,
            "messages": [
                {
                    "id": m.id,
                    "sender": m.sender,
                    "content": m.content,
                    "citations": m.citations_json,
                    "abstained": m.abstained,
                    "created_at": m.created_at,
                }
                for m in s.messages
            ],
        }
        for s in sessions
    ]
