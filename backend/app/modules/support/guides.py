from dataclasses import dataclass

from app.modules.support.catalogue import FOCUSED_SERVICES


@dataclass(frozen=True)
class GuideItem:
    title: str
    detail: str


@dataclass(frozen=True)
class ServiceGuide:
    reasons: tuple[GuideItem, ...]
    preparation: tuple[str, ...]
    steps: tuple[GuideItem, ...]
    questions: tuple[GuideItem, ...]


SERVICE_GUIDES = {
    "student-counselling": ServiceGuide(
        reasons=(
            GuideItem("You feel overwhelmed", "Talk through worries about coursework, exams, or changes in your personal life."),
            GuideItem("You feel isolated on campus", "Start a conversation about loneliness, homesickness, or adjusting to university."),
            GuideItem("You want a first conversation", "Ask which counselling options are available and how to arrange an introduction."),
        ),
        preparation=(
            "Choose a contact window when you can read and respond to messages privately.",
            "Think of one thing you would like to talk about. You can bring it up in the conversation.",
            "Use your college account to send the request. The form asks only for a preferred contact window.",
        ),
        steps=(
            GuideItem("Send a request", "Choose a contact window for the Welfare Desk to follow up."),
            GuideItem("Talk through your options", "The team can explain how to arrange an introductory conversation with Counselling."),
            GuideItem("See your update", "Use My support to check the status of the request or withdraw it."),
        ),
        questions=(
            GuideItem("Where do I explain what I’m going through?", "Save personal details for the conversation. The request includes your college email, the service you choose, and your contact window."),
            GuideItem("How do I check whether a conversation has been arranged?", "Check My support for a status update and your college email for any follow-up from the Welfare Desk."),
        ),
    ),
    "academic-support": ServiceGuide(
        reasons=(
            GuideItem("You missed classes or coursework", "Ask an adviser to help you identify what to catch up on first and who to contact."),
            GuideItem("You are juggling several deadlines", "Bring your assignment dates so you can discuss priorities and a realistic study plan."),
            GuideItem("You missed an assessment", "Ask who handles the course’s assessment process and what information they need from you."),
        ),
        preparation=(
            "Write down the course or module name and any important dates.",
            "Keep the assignment brief or course announcement handy for the adviser.",
            "Decide whether you want help with one deadline, a study plan, or finding the right course contact.",
        ),
        steps=(
            GuideItem("Request academic guidance", "Choose when it would be easiest for the Welfare Desk to follow up."),
            GuideItem("Discuss the course", "The desk can connect you with Academic Advising to review your situation and identify the next step."),
            GuideItem("Follow the course process", "Use the adviser’s guidance when speaking with your lecturer or assessment office."),
        ),
        questions=(
            GuideItem("Does sending a request move my deadline?", "Your existing deadline stays in place unless the department confirms an adjustment."),
            GuideItem("Can I ask before I fall behind?", "Yes. You can ask for help planning your workload or finding course support before missing a deadline."),
        ),
    ),
    "accessibility-support": ServiceGuide(
        reasons=(
            GuideItem("Materials are hard to use", "Ask about accessible formats, lecture materials, or assistive tools for a course."),
            GuideItem("A room or activity is hard to access", "Discuss a barrier in a classroom, lab, campus facility, or assessment venue."),
            GuideItem("You need an assessment adjustment", "Ask how to discuss exam arrangements and which team handles the formal request."),
        ),
        preparation=(
            "Note the course, building, activity, or assessment where the barrier occurs.",
            "If you know a format or adjustment that has helped before, have that example ready for the adviser.",
            "Keep any supporting documents private until the adviser explains what is needed and how to share it.",
        ),
        steps=(
            GuideItem("Ask for an accessibility conversation", "Send a request with a preferred window for follow-up."),
            GuideItem("Explain where the barrier occurs", "An adviser can discuss suitable options and the process for requesting adjustments."),
            GuideItem("Confirm the arrangement", "Ask which office will confirm changes and who you should contact about an upcoming assessment."),
        ),
        questions=(
            GuideItem("Can I ask about one class or one assessment?", "Yes. Bring the course name and date so the adviser can discuss that specific situation."),
            GuideItem("Where should I submit supporting records?", "Ask Accessibility Services which records are relevant and which channel to use. The first request asks for your contact preference."),
        ),
    ),
    "campus-health": ServiceGuide(
        reasons=(
            GuideItem("You want to use the campus clinic", "Ask how clinic appointments are arranged and which office can confirm availability."),
            GuideItem("You have a question about medical leave", "Find out which office handles leave forms and where the completed form should go."),
            GuideItem("You are returning to classes", "Ask who can explain campus procedures for notifying your department and catching up after an absence."),
        ),
        preparation=(
            "Decide whether your question is about clinic access, leave paperwork, or returning to class.",
            "For a leave or return query, have the dates and department contact ready for the conversation.",
            "Keep medical records private and ask the relevant office how it accepts supporting documents.",
        ),
        steps=(
            GuideItem("Send a campus health enquiry", "Choose a preferred contact window for a reply from the Welfare Desk."),
            GuideItem("Get the right campus contact", "The desk can point you to the Campus Health Centre or the office that handles the relevant paperwork."),
            GuideItem("Confirm directly with that office", "Ask the clinic or department for current availability, forms, and the next step."),
        ),
        questions=(
            GuideItem("Is a clinic appointment confirmed when I submit?", "The portal sends an enquiry. The clinic confirms appointments separately."),
            GuideItem("Where do I ask about attendance after leave?", "Start with a campus health enquiry to identify the relevant office. Your department can confirm the attendance process for your course."),
        ),
    ),
    "food-and-housing": ServiceGuide(
        reasons=(
            GuideItem("You are having difficulty getting meals", "Ask what campus meal support or referrals the Welfare Desk can help you explore."),
            GuideItem("You need help with temporary accommodation", "Discuss when you need a place to stay and what campus options may be available."),
            GuideItem("You have a hostel or housing concern", "Find the right contact for issues with a room, a housing arrangement, or a campus residence."),
        ),
        preparation=(
            "Think about whether your main concern is meals, somewhere to stay, or a problem with your current housing.",
            "Keep relevant dates or a housing contact handy if you already have them.",
            "If you need help with both food and housing, bring up both in the follow-up conversation.",
        ),
        steps=(
            GuideItem("Start a request", "Choose a contact window and send the request to the Welfare Desk."),
            GuideItem("Discuss the immediate need", "The desk can review available resources with you and identify the appropriate campus contact."),
            GuideItem("Check the follow-up", "Use My support for status updates and confirm any arrangement with the relevant team."),
        ),
        questions=(
            GuideItem("Do I need to know who runs the hostel or meal programme?", "You can start with the Welfare Desk. It can help identify the contact for your situation."),
            GuideItem("Does submitting reserve a room or meal?", "The request starts a conversation about availability. The team responsible for the resource confirms any arrangement."),
        ),
    ),
    "emergency-fee-relief": ServiceGuide(
        reasons=(
            GuideItem("A sudden hardship has affected your fee payment", "Consider this scheme if your current tuition or hostel fees are still outstanding."),
            GuideItem("You can document the outstanding balance", "Use a current fee statement showing unpaid dues so the reviewer can check what remains."),
        ),
        preparation=(
            "Have your current fee statement and income declaration ready for the application.",
            "Check the fee deadline and amount shown on your statement before filling in the form.",
            "Review the current income, enrollment, and previous-benefit rules below.",
        ),
        steps=(
            GuideItem("Check your eligibility", "Use the current scheme rules to see whether your situation meets the preliminary criteria."),
            GuideItem("Submit the fee details and evidence", "Open the application, add the requested amount, and upload the listed documents."),
            GuideItem("Follow the Finance Officer’s review", "Use My support to see the decision or respond to a request for clearer evidence."),
        ),
        questions=(
            GuideItem("Which fee statement should I use?", "Use a current statement that shows the unpaid semester tuition or hostel fees."),
            GuideItem("What if a Finance Officer needs a clearer document?", "Open your existing application in My support, replace or add the requested evidence, and resubmit from there."),
        ),
    ),
    "learning-continuity-grant": ServiceGuide(
        reasons=(
            GuideItem("A temporary financial disruption is affecting your studies", "Consider this scheme when a short-term change has made it harder to continue coursework."),
            GuideItem("You can explain how your studies were affected", "Describe what changed, when it happened, and the impact on attendance, coursework, or fees."),
        ),
        preparation=(
            "Gather the required supporting declaration and current fee evidence shown below.",
            "Note when the disruption began and what support would help you continue studying.",
            "Review the current eligibility rules and grant amount before starting.",
        ),
        steps=(
            GuideItem("Run the eligibility check", "Check the enrollment, income, and disruption criteria for this scheme."),
            GuideItem("Explain the interruption", "Record the circumstances in the application and upload the listed evidence."),
            GuideItem("Watch for a review update", "Open the same application in My support if a Finance Officer requests more information."),
        ),
        questions=(
            GuideItem("What should I include in the disruption summary?", "Explain when the temporary disruption happened, what changed, and how it is affecting your ability to continue studying."),
            GuideItem("Can I resume an unfinished application?", "Yes. Open the saved draft in Financial applications to continue adding details or uploading evidence."),
        ),
    ),
    "fee-extension": ServiceGuide(
        reasons=(
            GuideItem("You need more time to pay an outstanding fee", "Use this route when you expect to pay the balance but need to request a later date."),
            GuideItem("You can propose a realistic payment date", "Check your current fee statement and choose a date you can explain in your request."),
        ),
        preparation=(
            "Keep your current statement showing the outstanding fees ready to upload.",
            "Have your existing deadline and proposed payment date on hand.",
            "Prepare a short reason for the change and review the scheme description for the permitted extension window.",
        ),
        steps=(
            GuideItem("Check the scheme criteria", "Confirm that you meet the current enrollment and outstanding-fee rules."),
            GuideItem("Enter your proposed date", "Add the reason for more time and upload the pending-fee statement."),
            GuideItem("Check the recorded decision", "Use My support to view the outcome and any terms recorded by the Finance Officer."),
        ),
        questions=(
            GuideItem("Which date should I enter?", "Enter the date you are proposing to pay, and use the current statement to check your original deadline."),
            GuideItem("When does my payment deadline change?", "Use the deadline in your existing fee statement until Finance confirms an extension."),
        ),
    ),
}

SERVICE_GUIDES.update({
    slug: ServiceGuide(
        reasons=tuple(GuideItem(title, detail) for title, detail in service.scenarios),
        preparation=service.preparation,
        steps=(
            GuideItem("Send a request", "Choose a preferred contact window for the Welfare Desk to follow up."),
            GuideItem("Discuss your options", service.follow_up),
            GuideItem("Track replies", "Open My support to check for updates or withdraw the request."),
        ),
        questions=(
            GuideItem(*service.question),
            GuideItem("What should I include when I send a request?", "Choose a preferred contact window. You can discuss your situation with the team during follow-up."),
        ),
    )
    for slug, service in FOCUSED_SERVICES.items()
})
