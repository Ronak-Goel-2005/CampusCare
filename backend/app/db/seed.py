from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.models import (
    Application,
    ApplicationDocument,
    AuditEvent,
    ChatSession,
    EligibilityCheck,
    EligibilityRule,
    EligibilityRuleSet,
    Feedback,
    InformationRequest,
    Notification,
    PasswordResetToken,
    PolicyChunk,
    PolicyDocument,
    Profile,
    ReviewAction,
    Service,
    ServiceField,
    SupportRequest,
    User,
)
from app.db.sample_content import seed_support_requests, upgrade_sample_content
from app.modules.audit.service import record_audit_event
from app.modules.policies import CAMPUS_POLICY_SPECS, policy_title
from app.modules.rag.chunking import split_text_into_chunks


DEMO_WELFARE_EMAIL = "coordinator.nisha@example.edu"
DEMO_USER_EMAILS = {
    "ananya@example.edu",
    "rohan@example.edu",
    "meera@example.edu",
    "karthik@example.edu",
    "priya@example.edu",
    "arjun@example.edu",
    "officer.kavita@example.edu",
    "officer.vikram@example.edu",
    "admin.suresh@example.edu",
    DEMO_WELFARE_EMAIL,
}
DEMO_APPLICATION_REFERENCES = {
    "CC-2026-S001",
    "CC-2026-S002",
    "CC-2026-S003",
}
DEMO_POLICY_SOURCES = {
    "CampusCare_Policy_EFR_v1.txt",
    "CampusCare_Policy_LCG_v1.txt",
    "CampusCare_Policy_SFE_v1.txt",
    "CampusCare_Workflow_Privacy_v1.txt",
    "CampusCare_Human_Support_v1.txt",
    *(policy["source_name"] for policy in CAMPUS_POLICY_SPECS.values()),
}


def reset_demo_data(db: Session) -> None:
    demo_users = db.query(User).filter(User.email.in_(DEMO_USER_EMAILS)).all()
    demo_profile_ids = [user.id for user in demo_users]
    demo_applications = []
    if demo_profile_ids:
        demo_applications = (
            db.query(Application)
            .filter(
                or_(
                    Application.student_id.in_(demo_profile_ids),
                    Application.reference_number.in_(DEMO_APPLICATION_REFERENCES),
                )
            )
            .all()
        )
    else:
        demo_applications = (
            db.query(Application)
            .filter(Application.reference_number.in_(DEMO_APPLICATION_REFERENCES))
            .all()
        )
    application_ids = [application.id for application in demo_applications]
    eligibility_check_ids = [
        application.eligibility_check_id
        for application in demo_applications
        if application.eligibility_check_id
    ]
    application_documents = []
    if application_ids:
        application_documents = (
            db.query(ApplicationDocument)
            .filter(ApplicationDocument.application_id.in_(application_ids))
            .all()
        )
        upload_root = settings.upload_path.resolve()
        for document in application_documents:
            file_path = Path(document.storage_path).resolve()
            if file_path != upload_root and file_path.is_relative_to(upload_root) and file_path.is_file():
                file_path.unlink()

        db.query(ReviewAction).filter(ReviewAction.application_id.in_(application_ids)).delete(
            synchronize_session=False
        )
        db.query(InformationRequest).filter(
            InformationRequest.application_id.in_(application_ids)
        ).delete(synchronize_session=False)
        db.query(ApplicationDocument).filter(
            ApplicationDocument.application_id.in_(application_ids)
        ).delete(synchronize_session=False)
        db.query(Feedback).filter(Feedback.application_id.in_(application_ids)).delete(
            synchronize_session=False
        )
        db.query(AuditEvent).filter(
            AuditEvent.entity_type == "application",
            AuditEvent.entity_id.in_(application_ids),
        ).delete(synchronize_session=False)
        db.query(Notification).filter(
            Notification.link_url.in_(
                [f"/applications/{application_id}" for application_id in application_ids]
                + [f"/staff/applications/{application_id}" for application_id in application_ids]
            )
        ).delete(synchronize_session=False)
        db.query(Application).filter(Application.id.in_(application_ids)).delete(
            synchronize_session=False
        )

    if demo_profile_ids:
        demo_requests = db.query(SupportRequest.id).filter(SupportRequest.student_id.in_(demo_profile_ids))
        db.query(AuditEvent).filter(
            AuditEvent.entity_type == "support_request",
            AuditEvent.entity_id.in_(demo_requests.statement),
        ).delete(synchronize_session=False)
        db.query(SupportRequest).filter(SupportRequest.student_id.in_(demo_profile_ids)).delete(
            synchronize_session=False
        )
        eligibility_filter = EligibilityCheck.student_id.in_(demo_profile_ids)
        if eligibility_check_ids:
            eligibility_filter = or_(
                eligibility_filter,
                EligibilityCheck.id.in_(eligibility_check_ids),
            )
        db.query(EligibilityCheck).filter(eligibility_filter).delete(synchronize_session=False)
        db.query(Notification).filter(Notification.user_id.in_(demo_profile_ids)).delete(
            synchronize_session=False
        )
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id.in_(demo_profile_ids)
        ).delete(synchronize_session=False)
        db.query(ChatSession).filter(ChatSession.user_id.in_(demo_profile_ids)).delete(
            synchronize_session=False
        )
        db.query(Feedback).filter(Feedback.user_id.in_(demo_profile_ids)).delete(
            synchronize_session=False
        )
    elif eligibility_check_ids:
        db.query(EligibilityCheck).filter(
            EligibilityCheck.id.in_(eligibility_check_ids)
        ).delete(synchronize_session=False)

    demo_policies = (
        db.query(PolicyDocument)
        .filter(PolicyDocument.source_name.in_(DEMO_POLICY_SOURCES))
        .all()
    )
    for policy in demo_policies:
        db.query(AuditEvent).filter(
            AuditEvent.entity_type == "policy_document",
            AuditEvent.entity_id == policy.id,
        ).delete(synchronize_session=False)
        db.delete(policy)

    db.query(AuditEvent).filter(AuditEvent.event_type == "sample_data_loaded").delete(
        synchronize_session=False
    )
    db.flush()


def refresh_demo_policy_chunks(db: Session) -> int:
    """Rebuild retrieval chunks for synthetic demo policies using current chunking rules."""
    docs = (
        db.query(PolicyDocument)
        .filter(PolicyDocument.source_name.in_(DEMO_POLICY_SOURCES))
        .all()
    )
    chunk_count = 0
    for doc in docs:
        db.query(PolicyChunk).filter(PolicyChunk.policy_document_id == doc.id).delete(
            synchronize_session=False
        )
        chunks = split_text_into_chunks(doc.raw_text, max_chars=420, overlap=60)
        for idx, chunk_str in enumerate(chunks):
            db.add(
                PolicyChunk(
                    policy_document_id=doc.id,
                    chunk_index=idx,
                    chunk_text=chunk_str,
                    embedding_json=None,
                    metadata_json={
                        "title": doc.title,
                        "source_name": doc.source_name,
                        "version": doc.version_label,
                    },
                )
            )
            chunk_count += 1
    db.flush()
    return chunk_count


def _seed_campus_policies(db: Session) -> None:
    source_names = [policy["source_name"] for policy in CAMPUS_POLICY_SPECS.values()]
    existing = {}
    for document in (
        db.query(PolicyDocument)
        .filter(PolicyDocument.source_name.in_(source_names), PolicyDocument.is_fictional.is_(True))
        .order_by(PolicyDocument.created_at, PolicyDocument.id)
    ):
        existing.setdefault(document.source_name, document)
    approver = db.query(Profile.id).join(User).filter(User.email == "admin.suresh@example.edu").scalar()
    for policy in CAMPUS_POLICY_SPECS.values():
        document = existing.get(policy["source_name"])
        if document is not None:
            # Update the original sample without replacing an edited policy or its approval.
            if document.version_label == "v1.0" and document.raw_text == policy["previous_text"]:
                document.raw_text = policy["text"]
                document.version_label = policy["version_label"]
            continue
        db.add(PolicyDocument(
            title=policy["title"],
            source_name=policy["source_name"],
            version_label=policy["version_label"],
            raw_text=policy["text"],
            approved=True,
            approved_by=approver,
            is_fictional=True,
        ))
    db.flush()


def _seed_welfare_coordinator(db: Session, password_hash: str, *, reset: bool = False) -> None:
    coordinator = db.query(User).filter_by(email=DEMO_WELFARE_EMAIL).first()
    if coordinator and not reset:
        return
    if coordinator is None:
        coordinator = User(email=DEMO_WELFARE_EMAIL, password_hash=password_hash, role="welfare_coordinator")
        db.add(coordinator)
        db.flush()
    coordinator.password_hash = password_hash
    coordinator.role = "welfare_coordinator"
    coordinator.is_active = True
    if coordinator.profile is None:
        coordinator.profile = Profile(full_name="Nisha Rao", enrolled=False)
    coordinator.profile.role = "welfare_coordinator"


def seed_demo_data(
    db: Session,
    demo_password: Optional[str] = None,
    reset_demo: bool = False,
) -> dict[str, int]:
    """
    Seed sample accounts, schemes, policy documents, applications, and support requests.
    """
    upgrade_sample_content(db, DEMO_USER_EMAILS, DEMO_POLICY_SOURCES)
    for document in db.query(PolicyDocument).filter(PolicyDocument.title.ilike("%campuscare%")):
        document.title = policy_title(document.title)
    if reset_demo:
        reset_demo_data(db)
    elif db.query(User).count() > 0 and db.query(Service).count() > 0:
        password = demo_password or settings.sample_data_password
        if password and not db.query(User.id).filter_by(email=DEMO_WELFARE_EMAIL).first():
            _seed_welfare_coordinator(db, hash_password(password))
        _seed_campus_policies(db)
        refreshed = refresh_demo_policy_chunks(db)
        support_requests = seed_support_requests(db)
        db.commit()
        return {"already_seeded": 1, "policy_chunks_refreshed": refreshed, "support_requests_seeded": support_requests}

    pw_plain = demo_password or settings.sample_data_password
    if not pw_plain:
        raise ValueError("Set SAMPLE_DATA_PASSWORD before loading sample data.")
    pw_hash = hash_password(pw_plain)
    now = datetime.now(timezone.utc)
    _seed_welfare_coordinator(db, pw_hash, reset=reset_demo)

    # 1. Synthetic Users (6 students, 2 finance officers, 1 admin)
    users_spec = [
        {
            "email": "ananya@example.edu",
            "role": "student",
            "full_name": "Ananya Sharma",
            "student_id": "CC2026-CS-014",
            "phone": "+91-9800000101",
            "college": "Deccan Institute of Technology",
            "degree": "B.Tech",
            "branch": "Computer Science",
            "academic_year": "2025-26",
            "current_semester": 4,
            "enrolled": True,
            "annual_family_income": 320000,
            "outstanding_fees": 42000,
            "already_received_benefit": False,
        },
        {
            "email": "rohan@example.edu",
            "role": "student",
            "full_name": "Rohan Verma",
            "student_id": "CC2026-EC-029",
            "phone": "+91-9800000102",
            "college": "Deccan Institute of Technology",
            "degree": "B.Tech",
            "branch": "Electronics & Communication",
            "academic_year": "2025-26",
            "current_semester": 6,
            "enrolled": True,
            "annual_family_income": 400000,
            "outstanding_fees": 28500,
            "already_received_benefit": False,
        },
        {
            "email": "meera@example.edu",
            "role": "student",
            "full_name": "Meera Nair",
            "student_id": "CC2026-BBA-041",
            "phone": "+91-9800000103",
            "college": "Deccan Institute of Technology",
            "degree": "BBA",
            "branch": "Business Analytics",
            "academic_year": "2025-26",
            "current_semester": 2,
            "enrolled": True,
            "annual_family_income": 540000,
            "outstanding_fees": 19000,
            "already_received_benefit": False,
        },
        {
            "email": "karthik@example.edu",
            "role": "student",
            "full_name": "Karthik Reddy",
            "student_id": "CC2026-ME-052",
            "phone": "+91-9800000104",
            "college": "Deccan Institute of Technology",
            "degree": "B.Tech",
            "branch": "Mechanical Engineering",
            "academic_year": "2025-26",
            "current_semester": 4,
            "enrolled": True,
            "annual_family_income": 650000,
            "outstanding_fees": 35000,
            "already_received_benefit": False,
        },
        {
            "email": "priya@example.edu",
            "role": "student",
            "full_name": "Priya Kulkarni",
            "student_id": "CC2026-IT-063",
            "phone": "+91-9800000105",
            "college": "Deccan Institute of Technology",
            "degree": "B.Sc",
            "branch": "Information Technology",
            "academic_year": "2025-26",
            "current_semester": 4,
            "enrolled": True,
            "annual_family_income": 280000,
            "outstanding_fees": 24000,
            "already_received_benefit": True,
        },
        {
            "email": "arjun@example.edu",
            "role": "student",
            "full_name": "Arjun Patel",
            "student_id": "CC2026-CE-077",
            "phone": "+91-9800000106",
            "college": "Deccan Institute of Technology",
            "degree": "B.Tech",
            "branch": "Civil Engineering",
            "academic_year": "2025-26",
            "current_semester": 8,
            "enrolled": True,
            "annual_family_income": 375000,
            "outstanding_fees": 15000,
            "already_received_benefit": False,
        },
        {
            "email": "officer.kavita@example.edu",
            "role": "finance_officer",
            "full_name": "Kavita Deshmukh",
            "student_id": "STAFF-FIN-01",
            "phone": "+91-9800000201",
            "college": "Deccan Institute of Technology",
            "degree": None,
            "branch": "Student Finance Office",
            "academic_year": "2025-26",
            "current_semester": None,
            "enrolled": False,
            "annual_family_income": None,
            "outstanding_fees": None,
            "already_received_benefit": False,
        },
        {
            "email": "officer.vikram@example.edu",
            "role": "finance_officer",
            "full_name": "Vikram Joshi",
            "student_id": "STAFF-FIN-02",
            "phone": "+91-9800000202",
            "college": "Deccan Institute of Technology",
            "degree": None,
            "branch": "Student Finance Office",
            "academic_year": "2025-26",
            "current_semester": None,
            "enrolled": False,
            "annual_family_income": None,
            "outstanding_fees": None,
            "already_received_benefit": False,
        },
        {
            "email": "admin.suresh@example.edu",
            "role": "admin",
            "full_name": "Suresh Iyer",
            "student_id": "STAFF-ADM-01",
            "phone": "+91-9800000301",
            "college": "Deccan Institute of Technology",
            "degree": None,
            "branch": "Student Welfare Administration",
            "academic_year": "2025-26",
            "current_semester": None,
            "enrolled": False,
            "annual_family_income": None,
            "outstanding_fees": None,
            "already_received_benefit": False,
        },
    ]

    users_by_email: dict[str, User] = {}
    for spec in users_spec:
        existing = db.query(User).filter(User.email == spec["email"]).first()
        if existing:
            if reset_demo:
                existing.password_hash = pw_hash
                existing.role = spec["role"]
                existing.is_active = True
                profile_values = {
                    key: spec[key]
                    for key in (
                        "full_name",
                        "student_id",
                        "phone",
                        "college",
                        "degree",
                        "branch",
                        "academic_year",
                        "current_semester",
                        "enrolled",
                        "annual_family_income",
                        "outstanding_fees",
                        "already_received_benefit",
                    )
                }
                if existing.profile:
                    for key, value in profile_values.items():
                        setattr(existing.profile, key, value)
                    existing.profile.role = spec["role"]
                else:
                    db.add(Profile(id=existing.id, role=spec["role"], **profile_values))
            users_by_email[spec["email"]] = existing
            continue
        user = User(email=spec["email"], password_hash=pw_hash, role=spec["role"], is_active=True)
        db.add(user)
        db.flush()
        profile = Profile(
            id=user.id,
            full_name=spec["full_name"],
            student_id=spec["student_id"],
            phone=spec["phone"],
            college=spec["college"],
            degree=spec["degree"],
            branch=spec["branch"],
            academic_year=spec["academic_year"],
            current_semester=spec["current_semester"],
            enrolled=spec["enrolled"],
            annual_family_income=spec["annual_family_income"],
            outstanding_fees=spec["outstanding_fees"],
            already_received_benefit=spec["already_received_benefit"],
            role=spec["role"],
        )
        db.add(profile)
        users_by_email[spec["email"]] = user

    db.flush()

    # 2. Fictional Financial Schemes
    schemes_spec = [
        {
            "slug": "emergency-fee-relief",
            "name": "CampusCare Emergency Fee Relief",
            "short_summary": "Short-term fee relief for enrolled students facing unexpected financial hardship with outstanding semester fees.",
            "description": (
                "CampusCare Emergency Fee Relief helps currently enrolled students "
                "whose annual family income is ₹4,00,000 or below and who have unpaid semester tuition or hostel fees. "
                "This benefit is limited to once per academic year and requires verified fee and income documentation."
            ),
            "category": "fee_relief",
            "processing_time": "5–7 working days",
            "deadline_date": date(2027, 3, 31),
            "max_amount_inr": 50000,
            "required_documents": [
                {"key": "fee_statement", "label": "Current Semester Fee Statement", "required": True},
                {"key": "income_declaration", "label": "Annual Family Income Declaration", "required": True},
            ],
            "declaration_text": (
                "I declare that the information and documents submitted in this application "
                "are accurate, and I understand preliminary eligibility screening is subject to Finance Officer review."
            ),
            "fields": [
                ("requested_amount_inr", "Requested Relief Amount (INR)", "number", True, None, "Enter the amount up to ₹50,000.", 1),
                ("hardship_reason", "Describe the unexpected financial situation", "textarea", True, None, "Briefly explain what caused the fee payment difficulty.", 2),
                ("semester_due_date", "Original Fee Due Date", "date", True, None, "Date shown on your college fee statement.", 3),
            ],
            "rules": [
                ("enrolled_check", "enrolled", "is_true", True, "Student is currently enrolled.", "Student must be currently enrolled."),
                ("income_limit", "annual_family_income", "lte", 400000, "Annual family income (₹4,00,000 limit) satisfies the required threshold.", "Annual family income must be ₹4,00,000 or below for this scheme."),
                ("outstanding_fees_check", "outstanding_fees", "gt", 0, "Student has outstanding fees requiring support.", "Student must have outstanding fees greater than ₹0."),
                ("prior_benefit_check", "already_received_benefit", "is_false", False, "Student has not already received this benefit in the current academic year.", "Student has already received this benefit during the current academic year."),
            ],
        },
        {
            "slug": "learning-continuity-grant",
            "name": "CampusCare Learning Continuity Grant",
            "short_summary": "Grant supporting students experiencing a temporary financial disruption so coursework can continue uninterrupted.",
            "description": (
                "CampusCare Learning Continuity Grant assists enrolled students "
                "with an annual family income of ₹6,00,000 or below who have experienced a documented temporary financial "
                "disruption (such as family medical expense or temporary income loss). Requires a supporting declaration."
            ),
            "category": "continuity_grant",
            "processing_time": "7–10 working days",
            "deadline_date": date(2027, 4, 15),
            "max_amount_inr": 35000,
            "required_documents": [
                {"key": "supporting_declaration", "label": "Temporary Disruption Supporting Declaration", "required": True},
                {"key": "fee_statement", "label": "Current Academic Fee Receipt / Statement", "required": True},
            ],
            "declaration_text": (
                "I confirm that the temporary financial disruption described is accurate "
                "and understand that a Finance Officer will review the attached declaration."
            ),
            "fields": [
                ("requested_amount_inr", "Requested Grant Amount (INR)", "number", True, None, "Maximum grant is ₹35,000.", 1),
                ("disruption_category", "Type of Temporary Disruption", "select", True, ["Family medical emergency", "Temporary loss of household income", "Natural/family emergency", "Other"], "Select the closest category.", 2),
                ("disruption_summary", "How this disruption affects your study continuity", "textarea", True, None, "Explain academic or fee impact.", 3),
            ],
            "rules": [
                ("enrolled_check", "enrolled", "is_true", True, "Student is currently enrolled.", "Student must be currently enrolled."),
                ("income_limit", "annual_family_income", "lte", 600000, "Annual family income satisfies the ₹6,00,000 limit.", "Annual family income must be ₹6,00,000 or below."),
                ("disruption_check", "temporary_disruption", "is_true", True, "Temporary financial disruption confirmed.", "Student must demonstrate a temporary financial disruption."),
            ],
        },
        {
            "slug": "fee-extension",
            "name": "CampusCare Short-Term Fee Extension",
            "short_summary": "Support allowing enrolled students to request additional time to settle pending semester fees without late penalties.",
            "description": (
                "CampusCare Short-Term Fee Extension allows currently enrolled students "
                "with pending semester fees to request a structured extension window of up to 45 days. "
                "Students must provide a clear proposed repayment date and current fee statement."
            ),
            "category": "fee_extension",
            "processing_time": "2–3 working days",
            "deadline_date": date(2027, 2, 28),
            "max_amount_inr": None,
            "required_documents": [
                {"key": "fee_statement", "label": "Pending Fee Statement", "required": True},
            ],
            "declaration_text": (
                "I commit to settling the pending fees by the proposed extension date if approved under this service."
            ),
            "fields": [
                ("proposed_payment_date", "Proposed Fee Payment Date", "date", True, None, "Choose a date within 45 days.", 1),
                ("extension_reason", "Reason for Requesting Extension", "textarea", True, None, "Briefly describe why additional time is needed.", 2),
            ],
            "rules": [
                ("enrolled_check", "enrolled", "is_true", True, "Student is currently enrolled.", "Student must be currently enrolled."),
                ("outstanding_fees_check", "outstanding_fees", "gt", 0, "Student has pending fees eligible for an extension request.", "Student must have outstanding fees greater than ₹0."),
            ],
        },
    ]

    services_by_slug: dict[str, Service] = {}
    rule_sets_by_slug: dict[str, EligibilityRuleSet] = {}
    for s_spec in schemes_spec:
        existing_srv = db.query(Service).filter(Service.slug == s_spec["slug"]).first()
        if existing_srv:
            services_by_slug[s_spec["slug"]] = existing_srv
            if reset_demo:
                existing_srv.name = s_spec["name"]
                existing_srv.short_summary = s_spec["short_summary"]
                existing_srv.description = s_spec["description"]
                existing_srv.category = s_spec["category"]
                existing_srv.processing_time = s_spec["processing_time"]
                existing_srv.deadline_date = s_spec["deadline_date"]
                existing_srv.max_amount_inr = s_spec["max_amount_inr"]
                existing_srv.required_documents_json = s_spec["required_documents"]
                existing_srv.declaration_text = s_spec["declaration_text"]
                existing_srv.is_fictional = True
                existing_srv.is_active = True

                db.query(ServiceField).filter(ServiceField.service_id == existing_srv.id).delete(
                    synchronize_session=False
                )
                rule_sets = (
                    db.query(EligibilityRuleSet)
                    .filter(EligibilityRuleSet.service_id == existing_srv.id)
                    .all()
                )
                for existing_ruleset in rule_sets:
                    existing_ruleset.active = False
                rs = next((ruleset for ruleset in rule_sets if ruleset.version == 1), None)
                if rs is None:
                    rs = EligibilityRuleSet(
                        service_id=existing_srv.id,
                        version=1,
                        active=True,
                        notes="Initial rule set v1",
                    )
                    db.add(rs)
                    db.flush()
                else:
                    rs.active = True
                    rs.notes = "Initial rule set v1"
                db.query(EligibilityRule).filter(EligibilityRule.rule_set_id == rs.id).delete(
                    synchronize_session=False
                )
                for f_key, label, f_type, req, opts, help_txt, order in s_spec["fields"]:
                    db.add(
                        ServiceField(
                            service_id=existing_srv.id,
                            field_key=f_key,
                            label=label,
                            field_type=f_type,
                            required=req,
                            options_json=opts,
                            help_text=help_txt,
                            sort_order=order,
                        )
                    )
                for idx, (r_key, f_key, op, exp, pass_msg, fail_msg) in enumerate(
                    s_spec["rules"], start=1
                ):
                    db.add(
                        EligibilityRule(
                            rule_set_id=rs.id,
                            rule_key=r_key,
                            field_key=f_key,
                            operator=op,
                            expected_value_json=exp,
                            pass_message=pass_msg,
                            failure_message=fail_msg,
                            sort_order=idx,
                        )
                    )
                rule_sets_by_slug[s_spec["slug"]] = rs
                db.flush()
                continue
            rs = (
                db.query(EligibilityRuleSet)
                .filter(EligibilityRuleSet.service_id == existing_srv.id, EligibilityRuleSet.active == True)  # noqa: E712
                .first()
            )
            if rs:
                rule_sets_by_slug[s_spec["slug"]] = rs
            continue

        srv = Service(
            slug=s_spec["slug"],
            name=s_spec["name"],
            short_summary=s_spec["short_summary"],
            description=s_spec["description"],
            category=s_spec["category"],
            processing_time=s_spec["processing_time"],
            deadline_date=s_spec["deadline_date"],
            max_amount_inr=s_spec["max_amount_inr"],
            required_documents_json=s_spec["required_documents"],
            declaration_text=s_spec["declaration_text"],
            is_fictional=True,
            is_active=True,
        )
        db.add(srv)
        db.flush()

        for f_key, label, f_type, req, opts, help_txt, order in s_spec["fields"]:
            db.add(
                ServiceField(
                    service_id=srv.id,
                    field_key=f_key,
                    label=label,
                    field_type=f_type,
                    required=req,
                    options_json=opts,
                    help_text=help_txt,
                    sort_order=order,
                )
            )

        rs = EligibilityRuleSet(
            service_id=srv.id,
            version=1,
            active=True,
            notes="Initial rule set v1",
        )
        db.add(rs)
        db.flush()

        for idx, (r_key, f_key, op, exp, pass_msg, fail_msg) in enumerate(s_spec["rules"], start=1):
            db.add(
                EligibilityRule(
                    rule_set_id=rs.id,
                    rule_key=r_key,
                    field_key=f_key,
                    operator=op,
                    expected_value_json=exp,
                    pass_message=pass_msg,
                    failure_message=fail_msg,
                    sort_order=idx,
                )
            )

        services_by_slug[s_spec["slug"]] = srv
        rule_sets_by_slug[s_spec["slug"]] = rs

    db.flush()

    # 3. Approved sample policies
    admin_user = users_by_email["admin.suresh@example.edu"]
    policies_spec = [
        {
            "title": "Emergency Fee Relief Policy Guidelines",
            "source_name": "CampusCare_Policy_EFR_v1.txt",
            "version_label": "v1.0",
            "text": (
                "Overview: CampusCare Emergency Fee Relief supports currently enrolled students facing sudden "
                "financial difficulty with unpaid semester fees. To pass preliminary screening, the student must be currently "
                "enrolled, have an annual family income of INR 4,00,000 (400000) or below, have outstanding fees greater than zero, "
                "and must not have already received Emergency Fee Relief during the current academic year.\n\n"
                "Required Evidence for Emergency Fee Relief: Applicants must upload two mandatory documents: (1) Current Semester "
                "Fee Statement showing unpaid dues, and (2) Annual Family Income Declaration. Accepted formats are PDF, JPG, JPEG, "
                "and PNG up to 5 MB per file.\n\n"
                "Review and Timeline: Preliminary eligibility screening is not an approval. Authorized Finance Officers review every "
                "submitted application within 5 to 7 working days. The application deadline for the current cycle is 31 March 2027."
            ),
        },
        {
            "title": "Learning Continuity Grant Policy",
            "source_name": "CampusCare_Policy_LCG_v1.txt",
            "version_label": "v1.0",
            "text": (
                "Overview: The CampusCare Learning Continuity Grant assists enrolled students whose studies are "
                "affected by a temporary financial disruption such as a family medical emergency or temporary loss of household income.\n\n"
                "Eligibility Criteria: The student must be enrolled and have an annual family income of INR 6,00,000 (600000) or below. "
                "The student must also explain the temporary disruption and upload a Supporting Declaration along with their fee statement.\n\n"
                "Grant Ceiling and Deadlines: The maximum grant amount is INR 35,000, processed within 7 to 10 working days. "
                "The cycle deadline is 15 April 2027."
            ),
        },
        {
            "title": "Short-Term Fee Extension Rules",
            "source_name": "CampusCare_Policy_SFE_v1.txt",
            "version_label": "v1.0",
            "text": (
                "Overview: CampusCare Short-Term Fee Extension allows enrolled students with outstanding semester fees "
                "to request an extended payment window of up to 45 days without late fee penalties.\n\n"
                "Application Requirements: Students must submit their pending fee statement and specify a proposed repayment date. "
                "Requests are reviewed by Finance Officers in 2 to 3 working days. The deadline is 28 February 2027."
            ),
        },
        {
            "title": "Application Workflow, Resubmission and Student Privacy Policy",
            "source_name": "CampusCare_Workflow_Privacy_v1.txt",
            "version_label": "v1.0",
            "text": (
                "Application Lifecycle: Students can save drafts, upload required documents privately, and submit applications to "
                "receive a unique reference number. Once submitted, Finance Officers may start review, request missing information, "
                "approve, or reject with a documented reason.\n\n"
                "Information Requests and Resubmission: If a Finance Officer requests missing information, the status changes to "
                "'We need more information from you' (needs_information) and the student receives an in-app notification. The student "
                "uploads the requested document on the same application and resubmits without creating a duplicate application.\n\n"
                "Privacy and Document Security: All uploaded financial documents are stored privately and never exposed via public URLs. "
                "Only the student owner and authorized Finance Officers or Administrators may access documents via short-lived signed URLs."
            ),
        },
        {
            "title": "Student Welfare Human Support & Escalation Guide",
            "source_name": "CampusCare_Human_Support_v1.txt",
            "version_label": "v1.0",
            "text": (
                "Human Support Contact: If you cannot find the answer you need or have an urgent academic fee hold, please contact "
                "the Student Welfare Desk (Room 104, Administration Block) or email welfare-desk@example.edu during working hours "
                "(Monday to Friday, 9:30 AM to 5:00 PM).\n\n"
                "AI Assistant Boundaries: The CampusCare AI Policy Assistant helps explain approved policies and portal navigation, "
                "but never decides eligibility and never approves or rejects financial assistance applications."
            ),
        },
    ]

    if reset_demo or db.query(PolicyDocument).count() == 0:
        for p_spec in policies_spec:
            doc = PolicyDocument(
                title=p_spec["title"],
                source_name=p_spec["source_name"],
                version_label=p_spec["version_label"],
                raw_text=p_spec["text"],
                approved=True,
                approved_by=admin_user.id,
                is_fictional=True,
            )
            db.add(doc)
    _seed_campus_policies(db)
    refresh_demo_policy_chunks(db)

    # 4. Sample Applications (3 in different workflow states, including 1 needs_information)
    if reset_demo or db.query(Application).count() == 0:
        ananya = users_by_email["ananya@example.edu"]
        rohan = users_by_email["rohan@example.edu"]
        arjun = users_by_email["arjun@example.edu"]
        kavita = users_by_email["officer.kavita@example.edu"]

        efr = services_by_slug["emergency-fee-relief"]
        lcg = services_by_slug["learning-continuity-grant"]
        sfe = services_by_slug["fee-extension"]

        efr_rs = rule_sets_by_slug["emergency-fee-relief"]
        lcg_rs = rule_sets_by_slug["learning-continuity-grant"]
        sfe_rs = rule_sets_by_slug["fee-extension"]

        # App 1: Ananya - needs_information on Emergency Fee Relief
        ec1 = EligibilityCheck(
            student_id=ananya.id,
            service_id=efr.id,
            rule_set_id=efr_rs.id,
            rule_set_version=efr_rs.version,
            input_snapshot_json={"enrolled": True, "annual_family_income": 320000, "outstanding_fees": 42000, "already_received_benefit": False},
            eligible=True,
            passed_conditions_json=[
                "Student is currently enrolled.",
                "Annual family income (₹4,00,000 limit) satisfies the required threshold.",
                "Student has outstanding fees requiring support.",
                "Student has not already received this benefit in the current academic year.",
            ],
            failed_conditions_json=[],
            result_message="Potentially eligible — this is a preliminary screening result, not an approval. Your application will be reviewed by an authorized officer.",
        )
        db.add(ec1)
        db.flush()

        app1 = Application(
            reference_number="CC-2026-S001",
            student_id=ananya.id,
            service_id=efr.id,
            status="needs_information",
            form_data_json={
                "requested_amount_inr": 42000,
                "hardship_reason": "Unexpected medical hospitalization in family reduced household savings this semester.",
                "semester_due_date": "2026-12-20",
            },
            declaration_accepted=True,
            declaration_accepted_at=now - timedelta(days=3),
            eligibility_check_id=ec1.id,
            eligibility_passed=True,
            submitted_at=now - timedelta(days=3),
        )
        db.add(app1)
        db.flush()
        db.add(ReviewAction(application_id=app1.id, actor_id=ananya.id, from_status="draft", to_status="submitted", action="submitted", note="Initial student submission.", created_at=now - timedelta(days=3)))
        db.add(ReviewAction(application_id=app1.id, actor_id=kavita.id, from_status="submitted", to_status="under_review", action="start_review", note="Assigned for Finance Officer verification.", created_at=now - timedelta(days=2)))
        db.add(ReviewAction(application_id=app1.id, actor_id=kavita.id, from_status="under_review", to_status="needs_information", action="request_information", note="Please upload a signed Annual Family Income Declaration PDF/image.", created_at=now - timedelta(days=1)))
        db.add(
            InformationRequest(
                application_id=app1.id,
                requested_by=kavita.id,
                reason="Please upload a clear copy of your Annual Family Income Declaration for the current financial year.",
                requested_items_json=["Annual Family Income Declaration"],
                status="open",
                created_at=now - timedelta(days=1),
            )
        )

        # App 2: Rohan - submitted on Learning Continuity Grant
        ec2 = EligibilityCheck(
            student_id=rohan.id,
            service_id=lcg.id,
            rule_set_id=lcg_rs.id,
            rule_set_version=lcg_rs.version,
            input_snapshot_json={"enrolled": True, "annual_family_income": 400000, "temporary_disruption": True},
            eligible=True,
            passed_conditions_json=["Student is currently enrolled.", "Annual family income satisfies the ₹6,00,000 limit.", "Temporary financial disruption confirmed."],
            failed_conditions_json=[],
            result_message="Potentially eligible — this is a preliminary screening result, not an approval. Your application will be reviewed by an authorized officer.",
        )
        db.add(ec2)
        db.flush()

        app2 = Application(
            reference_number="CC-2026-S002",
            student_id=rohan.id,
            service_id=lcg.id,
            status="submitted",
            form_data_json={
                "requested_amount_inr": 25000,
                "disruption_category": "Temporary loss of household income",
                "disruption_summary": "Parent experienced temporary furlough affecting semester exam and lab fee readiness.",
            },
            declaration_accepted=True,
            declaration_accepted_at=now - timedelta(hours=18),
            eligibility_check_id=ec2.id,
            eligibility_passed=True,
            submitted_at=now - timedelta(hours=18),
        )
        db.add(app2)
        db.flush()
        db.add(ReviewAction(application_id=app2.id, actor_id=rohan.id, from_status="draft", to_status="submitted", action="submitted", note="Submitted with supporting details.", created_at=now - timedelta(hours=18)))

        # App 3: Arjun - approved on Short-Term Fee Extension
        ec3 = EligibilityCheck(
            student_id=arjun.id,
            service_id=sfe.id,
            rule_set_id=sfe_rs.id,
            rule_set_version=sfe_rs.version,
            input_snapshot_json={"enrolled": True, "outstanding_fees": 15000},
            eligible=True,
            passed_conditions_json=["Student is currently enrolled.", "Student has pending fees eligible for an extension request."],
            failed_conditions_json=[],
            result_message="Potentially eligible — this is a preliminary screening result, not an approval. Your application will be reviewed by an authorized officer.",
        )
        db.add(ec3)
        db.flush()

        app3 = Application(
            reference_number="CC-2026-S003",
            student_id=arjun.id,
            service_id=sfe.id,
            status="approved",
            form_data_json={
                "proposed_payment_date": "2027-01-30",
                "extension_reason": "Awaiting final-year internship stipend disbursement scheduled next month.",
            },
            declaration_accepted=True,
            declaration_accepted_at=now - timedelta(days=5),
            eligibility_check_id=ec3.id,
            eligibility_passed=True,
            submitted_at=now - timedelta(days=5),
            decided_at=now - timedelta(days=2),
        )
        db.add(app3)
        db.flush()
        db.add(ReviewAction(application_id=app3.id, actor_id=arjun.id, from_status="draft", to_status="submitted", action="submitted", note="Submitted extension request.", created_at=now - timedelta(days=5)))
        db.add(ReviewAction(application_id=app3.id, actor_id=kavita.id, from_status="submitted", to_status="under_review", action="start_review", note="Reviewed pending fee balance.", created_at=now - timedelta(days=4)))
        db.add(ReviewAction(application_id=app3.id, actor_id=kavita.id, from_status="under_review", to_status="approved", action="approve", note="Fee extension approved up to 2027-01-30.", created_at=now - timedelta(days=2)))

        # 5+ Sample Notifications
        db.add_all([
            Notification(
                user_id=ananya.id,
                event_key=f"app:{app1.id}:submitted",
                title="Application Submitted (CC-2026-S001)",
                body="Your CampusCare Emergency Fee Relief application has been received.",
                link_url=f"/applications/{app1.id}",
                read_at=now - timedelta(days=2),
                created_at=now - timedelta(days=3),
            ),
            Notification(
                user_id=ananya.id,
                event_key=f"app:{app1.id}:needs_info:1",
                title="More Information Needed (CC-2026-S001)",
                body="Finance Officer requested: Annual Family Income Declaration. Please upload and resubmit.",
                link_url=f"/applications/{app1.id}",
                read_at=None,
                created_at=now - timedelta(days=1),
            ),
            Notification(
                user_id=rohan.id,
                event_key=f"app:{app2.id}:submitted",
                title="Application Submitted (CC-2026-S002)",
                body="Your CampusCare Learning Continuity Grant application is queued for review.",
                link_url=f"/applications/{app2.id}",
                read_at=None,
                created_at=now - timedelta(hours=18),
            ),
            Notification(
                user_id=arjun.id,
                event_key=f"app:{app3.id}:approved",
                title="Application Approved (CC-2026-S003)",
                body="Your Short-Term Fee Extension request has been approved.",
                link_url=f"/applications/{app3.id}",
                read_at=None,
                created_at=now - timedelta(days=2),
            ),
            Notification(
                user_id=kavita.id,
                event_key=f"staff:app:{app2.id}:submitted",
                title="New Application Ready for Review",
                body="Rohan Verma submitted CC-2026-S002 for Learning Continuity Grant.",
                link_url=f"/staff/applications/{app2.id}",
                read_at=None,
                created_at=now - timedelta(hours=18),
            ),
        ])

        record_audit_event(
            db,
            actor_id=admin_user.id,
            event_type="sample_data_loaded",
            entity_type="system",
            metadata={"students": 6, "officers": 2, "admins": 1, "schemes": 3, "applications": 3},
        )

    support_requests = seed_support_requests(db)
    db.commit()
    return {"seeded": 1, "support_requests_seeded": support_requests}
