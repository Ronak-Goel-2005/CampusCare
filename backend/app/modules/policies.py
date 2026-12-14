import re

from sqlalchemy.orm import Session

from app.db.models import PolicyDocument
from app.modules.support.catalogue import FOCUSED_SERVICES, SERVICES


CAMPUS_POLICY_DETAILS = {
    "student-counselling": (
        "Student Counselling Access Policy",
        "Use Student Counselling to request an introductory conversation about stress, isolation, or pressures affecting student life.",
        "The Welfare Desk can connect you with the Counselling Service. Keep personal details for that conversation.",
    ),
    "academic-support": (
        "Academic Guidance and Assessment Support Policy",
        "Use Academic Guidance for help with coursework, study planning, missed assignments, or an assessment concern.",
        "Academic Advising can explain next steps. Your department confirms any changes to deadlines or assessment arrangements.",
    ),
    "accessibility-support": (
        "Accessibility and Accommodations Policy",
        "Use Accessibility Services to discuss barriers in learning, assessments, materials, or access to campus facilities.",
        "An adviser can explain possible adjustments and let you know if supporting information is needed and how to share it.",
    ),
    "campus-health": (
        "Campus Health Guidance and Leave Enquiry Policy",
        "Use Campus Health Guidance to ask about reaching the clinic, medical leave paperwork, or returning to class after an absence.",
        "The Welfare Desk can direct you to the relevant office. The clinic confirms appointments and the responsible office handles leave decisions.",
    ),
    "food-and-housing": (
        "Food and Housing Support Policy",
        "Use Food and Housing Support to ask about access to meals, temporary accommodation, or concerns about student housing.",
        "The Welfare Desk can discuss available resources and connect you with the relevant team. That team confirms any arrangement.",
    ),
}

CAMPUS_POLICY_DETAILS.update({
    slug: (f"{service.name} Policy", service.summary, service.follow_up)
    for slug, service in FOCUSED_SERVICES.items()
})

CAMPUS_REQUEST_GUIDANCE = (
    "Submitting a request: Sign in as a student, choose a preferred contact window, and send a request to the Welfare Desk. "
    "The initial request uses your college email and does not require supporting documents.\n\n"
)

CAMPUS_POLICY_SPECS = {
    slug: {
        "title": title,
        "source_name": f"{slug}-policy.txt",
        "version_label": "v1.1",
        "text": (
            f"Who this service is for: {scope} The Welfare Desk can help if you are unsure where to start.\n\n"
            f"{CAMPUS_REQUEST_GUIDANCE}"
            f"Follow-up and review: {follow_up} Check My support for updates. You can submit a request directly or use Find the right service for a suggestion."
        ),
        "previous_text": (
            f"Eligibility: {SERVICES[slug].name} accepts initial enquiries from currently enrolled students. {scope}\n\n"
            f"{CAMPUS_REQUEST_GUIDANCE}"
            f"Follow-up and review: {follow_up} Check My support for updates. The eligibility check only guides you to the right service."
        ),
    }
    for slug, (title, scope, follow_up) in CAMPUS_POLICY_DETAILS.items()
}

FINANCIAL_POLICY_SOURCES = {
    "emergency-fee-relief": "CampusCare_Policy_EFR_v1.txt",
    "learning-continuity-grant": "CampusCare_Policy_LCG_v1.txt",
    "fee-extension": "CampusCare_Policy_SFE_v1.txt",
}

SERVICE_POLICY_SOURCES = {
    **FINANCIAL_POLICY_SOURCES,
    **{slug: policy["source_name"] for slug, policy in CAMPUS_POLICY_SPECS.items()},
}


def policy_title(title: str) -> str:
    unbranded = re.sub(r"\bcampuscare\b(?:['’]s)?", "", title, flags=re.IGNORECASE)
    unbranded = re.sub(r"\(\s*\)", "", unbranded)
    return " ".join(unbranded.split()).strip(" :–—-|") or "Policy document"


def policy_source_label(source_name: str) -> str:
    return re.sub(r"^campuscare[\s_:\-–—]+", "", source_name, flags=re.IGNORECASE)


def published_service_policy(db: Session, slug: str) -> dict | None:
    source_name = SERVICE_POLICY_SOURCES.get(slug)
    if source_name is None:
        return None
    document = (
        db.query(PolicyDocument)
        .filter_by(source_name=source_name, is_fictional=True)
        .order_by(PolicyDocument.created_at.asc(), PolicyDocument.id.asc())
        .first()
    )
    if document is None or not document.approved:
        return None
    return {"title": policy_title(document.title), "version": document.version_label, "text": document.raw_text}
