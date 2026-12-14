import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user, require_roles
from app.core.rate_limit import rate_limit_upload
from app.core.security import create_signed_download_token, verify_signed_download_token
from app.db.models import Application, ApplicationDocument, User
from app.db.session import get_db
from app.modules.audit.service import record_audit_event, record_staff_read_audit_event

router = APIRouter(dependencies=[Depends(require_roles("student", "finance_officer", "admin"))])

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
ALLOWED_MIMES = {
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
}


def _validate_file_signature(content: bytes, ext: str) -> bool:
    if ext == ".pdf":
        return content.startswith(b"%PDF-")
    if ext in {".jpg", ".jpeg"}:
        return content.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    return False


def _get_authorized_application(db: Session, application_id: str, user: User) -> Application:
    app = db.query(Application).filter(Application.id == application_id).first()
    if not app:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    if user.role == "student" and app.student_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this application's documents.")
    return app


def _save_validated_upload(application_id: str, file: UploadFile, content: bytes) -> tuple[str, str, str]:
    filename = Path(file.filename or "document").name
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Only PDF, JPG, JPEG, and PNG files are permitted.",
        )

    mime = (file.content_type or "").lower().split(";")[0].strip()
    if mime and mime not in ALLOWED_MIMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported MIME type. Only PDF, JPG, JPEG, and PNG files are permitted.",
        )

    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(content) > settings.max_upload_size_bytes:
        max_mb = round(settings.max_upload_size_bytes / (1024 * 1024), 1)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {max_mb} MB.",
        )

    if not _validate_file_signature(content, ext):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match its declared PDF/image format.",
        )

    app_dir = settings.upload_path / application_id
    app_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4()}{ext}"
    dest = app_dir / safe_name
    dest.write_bytes(content)

    normalized_mime = "application/pdf" if ext == ".pdf" else ("image/png" if ext == ".png" else "image/jpeg")
    return str(dest), filename, normalized_mime


@router.post("/applications/{application_id}", status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit_upload)])
async def upload_document(
    application_id: str,
    document_type: str = Form(default="supporting_document"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    app = _get_authorized_application(db, application_id, current_user)
    if current_user.role != "student" or app.student_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the applicant student can upload evidence.")
    if app.status not in {"draft", "needs_information"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Documents can only be uploaded while the application is a draft or awaiting information.",
        )

    content = await file.read()
    storage_path, orig_name, mime = _save_validated_upload(app.id, file, content)

    # Mark prior active document of same type as replaced if one exists
    existing_docs = (
        db.query(ApplicationDocument)
        .filter(
            ApplicationDocument.application_id == app.id,
            ApplicationDocument.document_type == document_type,
            ApplicationDocument.is_replaced == False,  # noqa: E712
        )
        .all()
    )
    for prev in existing_docs:
        prev.is_replaced = True

    doc = ApplicationDocument(
        application_id=app.id,
        document_type=document_type.strip() or "supporting_document",
        storage_path=storage_path,
        original_filename=orig_name,
        mime_type=mime,
        size_bytes=len(content),
        is_replaced=False,
        uploaded_by=current_user.id,
    )
    db.add(doc)
    db.flush()
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="document_uploaded",
        entity_type="application_document",
        entity_id=doc.id,
        metadata={"application_id": app.id, "document_type": doc.document_type, "size_bytes": doc.size_bytes},
    )
    db.commit()
    db.refresh(doc)
    return {
        "id": doc.id,
        "application_id": doc.application_id,
        "document_type": doc.document_type,
        "original_filename": doc.original_filename,
        "mime_type": doc.mime_type,
        "size_bytes": doc.size_bytes,
        "uploaded_at": doc.uploaded_at,
    }


@router.get("/applications/{application_id}")
def list_documents(
    application_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    app = _get_authorized_application(db, application_id, current_user)
    docs = (
        db.query(ApplicationDocument)
        .filter(ApplicationDocument.application_id == app.id, ApplicationDocument.is_replaced == False)  # noqa: E712
        .order_by(ApplicationDocument.uploaded_at.asc())
        .all()
    )
    record_staff_read_audit_event(
        db,
        actor_id=current_user.id,
        actor_role=current_user.role,
        event_type="staff_application_documents_listed",
        entity_type="application",
        entity_id=app.id,
        metadata={"reference_number": app.reference_number, "document_count": len(docs)},
    )
    return [
        {
            "id": d.id,
            "application_id": d.application_id,
            "document_type": d.document_type,
            "original_filename": d.original_filename,
            "mime_type": d.mime_type,
            "size_bytes": d.size_bytes,
            "uploaded_at": d.uploaded_at,
        }
        for d in docs
    ]


@router.post("/{document_id}/replace", dependencies=[Depends(rate_limit_upload)])
async def replace_document(
    document_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    old_doc = db.query(ApplicationDocument).filter(ApplicationDocument.id == document_id).first()
    if not old_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    app = _get_authorized_application(db, old_doc.application_id, current_user)
    if app.student_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the applicant can replace this document.")
    if app.status not in {"draft", "needs_information"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Documents cannot be replaced in this state.")

    content = await file.read()
    storage_path, orig_name, mime = _save_validated_upload(app.id, file, content)
    old_doc.is_replaced = True

    new_doc = ApplicationDocument(
        application_id=app.id,
        document_type=old_doc.document_type,
        storage_path=storage_path,
        original_filename=orig_name,
        mime_type=mime,
        size_bytes=len(content),
        is_replaced=False,
        uploaded_by=current_user.id,
    )
    db.add(new_doc)
    db.flush()
    record_audit_event(
        db,
        actor_id=current_user.id,
        event_type="document_replaced",
        entity_type="application_document",
        entity_id=new_doc.id,
        metadata={"replaced_document_id": old_doc.id, "application_id": app.id},
    )
    db.commit()
    db.refresh(new_doc)
    return {
        "id": new_doc.id,
        "application_id": new_doc.application_id,
        "document_type": new_doc.document_type,
        "original_filename": new_doc.original_filename,
        "mime_type": new_doc.mime_type,
        "size_bytes": new_doc.size_bytes,
        "uploaded_at": new_doc.uploaded_at,
    }


@router.get("/{document_id}/signed-url")
def get_signed_download_url(
    document_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = db.query(ApplicationDocument).filter(ApplicationDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    _get_authorized_application(db, doc.application_id, current_user)

    sig, expires_at = create_signed_download_token(doc.id, current_user.id, expires_seconds=120)
    record_staff_read_audit_event(
        db,
        actor_id=current_user.id,
        actor_role=current_user.role,
        event_type="staff_document_download_url_generated",
        entity_type="application_document",
        entity_id=doc.id,
        metadata={
            "application_id": doc.application_id,
            "document_type": doc.document_type,
            "expires_at": expires_at,
        },
    )
    return {
        "document_id": doc.id,
        "signed_path": f"/documents/{doc.id}/download?uid={current_user.id}&expires={expires_at}&sig={sig}",
        "expires_at": expires_at,
    }


@router.get("/{document_id}/download")
def download_private_document(
    document_id: str,
    uid: str = Query(...),
    expires: int = Query(...),
    sig: str = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if uid != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Signed URL does not belong to current user.")
    if not verify_signed_download_token(document_id, uid, expires, sig):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Signed download link is invalid or expired.")

    doc = db.query(ApplicationDocument).filter(ApplicationDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    _get_authorized_application(db, doc.application_id, current_user)

    file_path = Path(doc.storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")

    record_staff_read_audit_event(
        db,
        actor_id=current_user.id,
        actor_role=current_user.role,
        event_type="staff_document_downloaded",
        entity_type="application_document",
        entity_id=doc.id,
        metadata={"application_id": doc.application_id, "document_type": doc.document_type},
    )
    return FileResponse(
        path=file_path,
        media_type=doc.mime_type,
        filename=doc.original_filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )
