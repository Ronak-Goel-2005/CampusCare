from fastapi import HTTPException, status
from sqlalchemy import update
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import set_committed_value

from app.db.models import Application

STALE_APPLICATION_MESSAGE = "This application changed, please reload before acting."


def require_expected_version(app: Application, expected_version: int) -> None:
    if app.version != expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=STALE_APPLICATION_MESSAGE,
        )


def advance_application_version(db: Session, app: Application) -> None:
    current_version = app.version
    result = db.execute(
        update(Application)
        .where(Application.id == app.id, Application.version == current_version)
        .values(version=Application.version + 1)
    )
    if result.rowcount != 1:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=STALE_APPLICATION_MESSAGE,
        )
    set_committed_value(app, "version", current_version + 1)
