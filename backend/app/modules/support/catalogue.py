from dataclasses import dataclass


@dataclass(frozen=True)
class SupportService:
    slug: str
    category: str
    name: str
    summary: str
    team: str
    next_step: str
    topics: tuple[str, ...]
    keywords: tuple[str, ...]


@dataclass(frozen=True)
class FocusedSupportService:
    name: str
    category: str
    summary: str
    team: str
    scenarios: tuple[tuple[str, str], ...]
    preparation: tuple[str, ...]
    follow_up: str
    question: tuple[str, str]
    keywords: tuple[str, ...]


SERVICES = {
    service.slug: service
    for service in (
        SupportService(
            "student-counselling",
            "mental-health",
            "Student counselling",
            "Ask to speak with a counsellor about stress, loneliness, or feeling overwhelmed.",
            "Counselling Service",
            "The Welfare Desk reviews your request and can help you arrange an introductory conversation.",
            ("Stress and worry", "Loneliness and adjusting to campus", "Personal or study-related pressure"),
            ("counselling", "counseling", "counselor", "therapy", "anxiety", "anxious", "mental wellbeing", "homesick"),
        ),
        SupportService(
            "academic-support",
            "academic",
            "Academic guidance",
            "Get help catching up with coursework or talking through an academic difficulty.",
            "Academic Advising",
            "The Welfare Desk can connect you with an adviser to discuss your study plan and next steps.",
            ("Falling behind in classes", "Study planning and tutoring", "A missed deadline or assessment"),
            ("exams", "assignments", "grades", "extensions", "coursework", "study skills"),
        ),
        SupportService(
            "accessibility-support",
            "accessibility",
            "Accessibility and accommodations",
            "Talk through barriers to attending classes, using campus facilities, or taking assessments.",
            "Accessibility Services",
            "The Welfare Desk can connect you with an adviser who can explain accommodation options.",
            ("Classroom or exam adjustments", "Accessible materials and assistive technology", "Campus access"),
            ("disability", "disabled", "accommodation", "mobility", "neurodiversity", "accessible"),
        ),
        SupportService(
            "campus-health",
            "health",
            "Campus health guidance",
            "Find out how to contact the campus clinic or ask about the campus process for medical leave.",
            "Campus Health Centre",
            "The Welfare Desk can point you to the clinic or the appropriate leave process.",
            ("Accessing the campus clinic", "Returning after illness", "Navigating medical leave"),
            ("physical health", "wellness", "doctor", "medical", "sick", "illness", "injury"),
        ),
        SupportService(
            "food-and-housing",
            "basic-needs",
            "Food and housing support",
            "Get help finding meal support, safe accommodation, or help with a hostel concern.",
            "Student Welfare Desk",
            "The Welfare Desk can discuss available food and accommodation resources with you.",
            ("Access to meals", "Temporary accommodation concerns", "Problems with student housing"),
            ("food insecurity", "hungry", "rent", "hostel", "homelessness", "shelter", "basic needs"),
        ),
    )
}


FOCUSED_SERVICES = {
    "peer-connection": FocusedSupportService(
        name="Peer connection",
        category="mental-health",
        summary="Ask about ways to meet other students and connect with campus groups.",
        team="Student Welfare Desk",
        scenarios=(
            ("Finding student groups", "Ask where to look for groups that fit your interests and availability."),
            ("Meeting other students", "Discuss ways to get involved if you are new to campus or find it hard to meet people."),
        ),
        preparation=("Think about the kinds of activities or groups you would feel comfortable trying.",),
        follow_up="The Welfare Desk can point you to student groups or contacts who can explain how to take part.",
        question=("Can I ask about joining a group by myself?", "Yes. Ask the Welfare Desk which groups welcome new participants and how to get in touch."),
        keywords=("friends", "clubs", "societies", "social", "community", "isolation"),
    ),
    "exam-wellbeing": FocusedSupportService(
        name="Exam wellbeing",
        category="mental-health",
        summary="Ask for wellbeing support around exams and find out whom to talk to about exam pressure.",
        team="Counselling Service",
        scenarios=(
            ("Pressure before exams", "Ask how to speak to someone about how the exam period is affecting you."),
            ("Feeling overwhelmed by assessments", "Find out where to start if assessment pressure is making student life difficult."),
        ),
        preparation=("Keep your exam dates in mind when you choose a time for follow-up.",),
        follow_up="The Welfare Desk can explain how to arrange a conversation with the Counselling Service.",
        question=("Where do I ask about changing an exam arrangement?", "Use assessment guidance for course procedures or exam accommodations for an accessibility adjustment."),
        keywords=("exam stress", "test anxiety", "pressure", "revision"),
    ),
    "study-skills": FocusedSupportService(
        name="Study skills and tutoring",
        category="academic",
        summary="Ask for help organising your study time or finding tutoring for a particular subject.",
        team="Academic Advising",
        scenarios=(
            ("Making a study plan", "Ask for guidance on organising coursework or revision across several modules."),
            ("Finding subject tutoring", "Find out who coordinates tutoring or study sessions in the subject you are working on."),
        ),
        preparation=("Have the module name and a topic you find difficult ready for the conversation.",),
        follow_up="Academic Advising can suggest a starting point and identify the relevant tutoring or course contact.",
        question=("Do I need to have missed work before asking?", "You can ask as soon as you would like guidance with study planning or a subject."),
        keywords=("tutor", "revision", "time management", "study planning", "study groups"),
    ),
    "assessment-guidance": FocusedSupportService(
        name="Assessment guidance",
        category="academic",
        summary="Find out whom to contact about a missed assessment, a deadline, or a coursework submission.",
        team="Academic Advising",
        scenarios=(
            ("Missing an assessment", "Ask which office handles missed assessments for your course."),
            ("Requesting more time for coursework", "Find the contact who can explain the procedure for your assignment."),
        ),
        preparation=("Have your course name, assessment date, and assignment instructions nearby.",),
        follow_up="Academic Advising can explain where to raise your question. The department confirms any deadline or assessment change.",
        question=("Does my original deadline still apply?", "Use the current deadline until your department confirms an adjustment."),
        keywords=("extension", "missed assessment", "deadline", "assignment", "submission"),
    ),
    "accessible-learning-materials": FocusedSupportService(
        name="Accessible learning materials",
        category="accessibility",
        summary="Ask about course materials in a format you can use or about assistive tools.",
        team="Accessibility Services",
        scenarios=(
            ("Using course resources", "Discuss a reading, slide deck, or course resource that is hard to access."),
            ("Finding assistive tools", "Ask which office can help you explore assistive technology for a course."),
        ),
        preparation=("Note the course, the resource, and a format that would help if you know one.",),
        follow_up="Accessibility Services can discuss format options and tell you who can arrange them.",
        question=("Can I ask about a single file or lecture?", "Yes. The course name and the resource or lecture date help the adviser understand what you need."),
        keywords=("captions", "screen reader", "large print", "accessible formats", "assistive technology"),
    ),
    "exam-accommodations": FocusedSupportService(
        name="Exam accommodations",
        category="accessibility",
        summary="Talk to an adviser about accessibility barriers in exams and how to request an arrangement.",
        team="Accessibility Services",
        scenarios=(
            ("Requesting an accessible exam setting", "Ask who handles access to an assessment room or exam setup."),
            ("Discussing an assessment adjustment", "Ask which team can explain possible adjustments and the application process."),
        ),
        preparation=("Keep the course and assessment dates handy. Ask the adviser how to share any supporting information.",),
        follow_up="Accessibility Services can explain the process and identify the office responsible for confirming the arrangement.",
        question=("When is an accommodation confirmed?", "The responsible office confirms the arrangement after reviewing the request."),
        keywords=("exam adjustments", "alternate room", "access arrangements", "assessment access"),
    ),
    "clinic-access": FocusedSupportService(
        name="Campus clinic access",
        category="health",
        summary="Find the campus clinic contact and ask how clinic appointments are arranged.",
        team="Campus Health Centre",
        scenarios=(
            ("Finding the clinic contact", "Ask where to find the clinic’s contact information and opening hours."),
            ("Asking how to book a visit", "Find out which office can explain appointment availability and the booking process."),
        ),
        preparation=("Decide whether you need contact details or guidance on arranging a visit.",),
        follow_up="The Welfare Desk can direct you to the Campus Health Centre, which handles appointment enquiries.",
        question=("Who confirms my appointment?", "The Campus Health Centre confirms appointments directly."),
        keywords=("doctor", "clinic", "appointment", "booking", "opening hours"),
    ),
    "medical-leave-support": FocusedSupportService(
        name="Medical leave and return to class",
        category="health",
        summary="Find the right office for leave paperwork, attendance questions, or returning to classes.",
        team="Campus Health Centre",
        scenarios=(
            ("Finding medical leave forms", "Ask where to get the forms and which office receives them."),
            ("Returning after an absence", "Find out whom to notify about your return and how to discuss missed coursework."),
        ),
        preparation=("Have the dates of the absence and your department’s name ready for the conversation.",),
        follow_up="The Welfare Desk can identify the relevant office. That office confirms the paperwork and the next step.",
        question=("Where should I send supporting records?", "Ask the responsible office which channel to use before sharing records."),
        keywords=("sick leave", "medical leave", "absence", "attendance", "return to class"),
    ),
    "meal-support": FocusedSupportService(
        name="Meal support",
        category="basic-needs",
        summary="Ask what meal assistance or food resources are available on campus.",
        team="Student Welfare Desk",
        scenarios=(
            ("Having difficulty getting meals", "Ask about campus food resources and the teams that coordinate them."),
            ("Finding out how to access meal assistance", "Ask the Welfare Desk where to start and whom to contact about available options."),
        ),
        preparation=("Think about when and where you need help accessing meals.",),
        follow_up="The Welfare Desk can help identify available resources and the team responsible for arranging them.",
        question=("Who confirms meal assistance?", "The team running the relevant resource confirms availability and any arrangement."),
        keywords=("food", "hungry", "groceries", "meals", "meal assistance"),
    ),
    "hostel-and-housing": FocusedSupportService(
        name="Hostel and temporary housing",
        category="basic-needs",
        summary="Find the right contact for a hostel concern or ask about short-term accommodation.",
        team="Student Welfare Desk",
        scenarios=(
            ("Needing a short-term place to stay", "Ask what accommodation contacts or resources the Welfare Desk can point you to."),
            ("Raising a concern about your current room", "Find out which residence or housing team handles the issue."),
        ),
        preparation=("Note the relevant dates and your residence name or housing contact if you have one.",),
        follow_up="The Welfare Desk can connect you with the relevant housing team, which confirms any room arrangement.",
        question=("Who confirms room availability?", "The housing team confirms availability directly."),
        keywords=("hostel", "room", "accommodation", "shelter", "housing", "residence"),
    ),
}

SERVICES.update({
    slug: SupportService(
        slug=slug,
        category=service.category,
        name=service.name,
        summary=service.summary,
        team=service.team,
        next_step=service.follow_up,
        topics=tuple(title for title, _ in service.scenarios),
        keywords=service.keywords,
    )
    for slug, service in FOCUSED_SERVICES.items()
})
