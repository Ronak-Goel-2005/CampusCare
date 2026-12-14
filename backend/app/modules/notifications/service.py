from typing import Optional
from sqlalchemy.orm import Session
from app.db.models import Notification


def create_notification(
    db: Session,
    *,
    user_id: str,
    title: str,
    body: str,
    event_key: Optional[str] = None,
    link_url: Optional[str] = None,
) -> Optional[Notification]:
    """Create an in-app notification idempotently using event_key to prevent duplicates."""
    if event_key:
        existing = (
            db.query(Notification)
            .filter(Notification.user_id == user_id, Notification.event_key == event_key)
            .first()
        )
        if existing:
            return existing

    notif = Notification(
        user_id=user_id,
        event_key=event_key,
        title=title,
        body=body,
        link_url=link_url,
    )
    db.add(notif)
    return notif
