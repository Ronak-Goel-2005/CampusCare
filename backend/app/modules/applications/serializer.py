from typing import Any
from app.db.models import Application

STUDENT_STATUS_META: dict[str, dict[str, str]] = {
    "draft": {
        "label": "Draft",
        "headline": "Your application is saved as a draft.",
        "next_action": "Complete required fields, upload mandatory documents, and submit.",
    },
    "submitted": {
        "label": "Submitted",
        "headline": "Your application has been submitted.",
        "next_action": "A Finance Officer will review your request shortly.",
    },
    "under_review": {
        "label": "Under Review",
        "headline": "Your application is being reviewed.",
        "next_action": "No action needed right now. Check notifications for updates.",
    },
    "needs_information": {
        "label": "Action Needed",
        "headline": "We need more information from you.",
        "next_action": "Review the Finance Officer's request below, upload any requested files, and resubmit.",
    },
    "resubmitted": {
        "label": "Resubmitted",
        "headline": "Your updated information has been received.",
        "next_action": "A Finance Officer will resume reviewing your application.",
    },
    "approved": {
        "label": "Approved",
        "headline": "Your application has been approved.",
        "next_action": "View the officer note below for next steps.",
    },
    "rejected": {
        "label": "Not Approved",
        "headline": "Your application was not approved.",
        "next_action": "Read the Finance Officer's explanation below or contact Student Welfare.",
    },
    "withdrawn": {
        "label": "Withdrawn",
        "headline": "You withdrew this application.",
        "next_action": "You can start a new application from the Financial Support catalogue if needed.",
    },
}

ACTION_DISPLAY: dict[str, str] = {
    "created_draft": "Draft created",
    "submitted": "Application submitted",
    "start_review": "Finance Officer started review",
    "request_information": "Additional information requested",
    "resubmitted": "Updated information resubmitted",
    "approve": "Application approved",
    "reject": "Application not approved",
    "withdrawn": "Application withdrawn",
}


def build_timeline(app: Application) -> list[dict[str, Any]]:
    timeline = []
    for act in sorted(app.review_actions, key=lambda x: x.created_at):
        timeline.append(
            {
                "id": act.id,
                "action": act.action,
                "title": ACTION_DISPLAY.get(act.action, act.action.replace("_", " ").title()),
                "from_status": act.from_status,
                "to_status": act.to_status,
                "note": act.note,
                "actor_name": act.actor.full_name if act.actor else "CampusCare System",
                "actor_role": act.actor.role if act.actor else "system",
                "created_at": act.created_at,
            }
        )
    if not timeline:
        timeline.append(
            {
                "id": f"draft-{app.id}",
                "action": "created_draft",
                "title": "Draft saved",
                "from_status": None,
                "to_status": app.status,
                "note": "Saved in your personal workspace.",
                "actor_name": app.student.full_name if app.student else "Student",
                "actor_role": "student",
                "created_at": app.created_at,
            }
        )
    return timeline


def application_service_limit(app: Application) -> int | None:
    if app.submission_snapshot_json is not None:
        return app.submission_snapshot_json["scheme"]["max_amount_inr"]
    return app.service.max_amount_inr if app.service else None


def serialize_application(app: Application, include_student: bool = False) -> dict[str, Any]:
    meta = STUDENT_STATUS_META.get(
        app.status,
        {
            "label": "In Progress",
            "headline": "Your application is being processed.",
            "next_action": "Check your application for updates.",
        },
    )
    active_docs = [d for d in app.documents if not d.is_replaced]
    open_requests = [r for r in app.information_requests if r.status == "open"]

    data: dict[str, Any] = {
        "id": app.id,
        "reference_number": app.reference_number,
        "student_id": app.student_id,
        "service_id": app.service_id,
        "service_slug": app.service.slug if app.service else None,
        "service_name": app.service.name if app.service else "Financial Support",
        "required_documents": app.service.required_documents_json if app.service else [],
        "declaration_text": app.service.declaration_text if app.service else "",
        "service_fields": [
            {
                "field_key": f.field_key,
                "label": f.label,
                "field_type": f.field_type,
                "required": f.required,
                "options": f.options_json or [],
                "help_text": f.help_text,
            }
            for f in (app.service.fields if app.service else [])
        ],
        "status": app.status,
        "version": app.version,
        "status_label": meta["label"],
        "status_headline": meta["headline"],
        "next_action": meta["next_action"],
        "form_data": app.form_data_json or {},
        "declaration_accepted": app.declaration_accepted,
        "declaration_accepted_at": app.declaration_accepted_at,
        "eligibility_check_id": app.eligibility_check_id,
        "eligibility_passed": app.eligibility_passed,
        "eligibility_stale": bool(
            app.status == "draft"
            and app.eligibility_check is not None
            and app.eligibility_check.is_stale
        ),
        "eligibility_stale_at": (
            app.eligibility_check.stale_at
            if app.status == "draft" and app.eligibility_check is not None and app.eligibility_check.is_stale
            else None
        ),
        "submitted_at": app.submitted_at,
        "decided_at": app.decided_at,
        "approved_amount_inr": app.approved_amount_inr,
        "created_at": app.created_at,
        "updated_at": app.updated_at,
        "documents": [
            {
                "id": d.id,
                "document_type": d.document_type,
                "original_filename": d.original_filename,
                "mime_type": d.mime_type,
                "size_bytes": d.size_bytes,
                "uploaded_at": d.uploaded_at,
            }
            for d in active_docs
        ],
        "information_requests": [
            {
                "id": r.id,
                "reason": r.reason,
                "requested_items": r.requested_items_json or [],
                "status": r.status,
                "student_response_note": r.student_response_note,
                "requested_by_name": r.requester.full_name if r.requester else "Finance Officer",
                "resolved_at": r.resolved_at,
                "created_at": r.created_at,
            }
            for r in sorted(app.information_requests, key=lambda x: x.created_at, reverse=True)
        ],
        "open_information_request": (
            {
                "id": open_requests[0].id,
                "reason": open_requests[0].reason,
                "requested_items": open_requests[0].requested_items_json or [],
                "created_at": open_requests[0].created_at,
            }
            if open_requests
            else None
        ),
        "timeline": build_timeline(app),
    }

    if include_student:
        data["max_amount_inr"] = application_service_limit(app)

    if include_student and app.student:
        data["student"] = {
            "id": app.student.id,
            "full_name": app.student.full_name,
            "student_id": app.student.student_id,
            "email": app.student.user.email if app.student.user else None,
            "phone": app.student.phone,
            "college": app.student.college,
            "degree": app.student.degree,
            "branch": app.student.branch,
            "academic_year": app.student.academic_year,
            "current_semester": app.student.current_semester,
            "enrolled": app.student.enrolled,
            "annual_family_income": app.student.annual_family_income,
            "outstanding_fees": app.student.outstanding_fees,
            "already_received_benefit": app.student.already_received_benefit,
        }

    return data
