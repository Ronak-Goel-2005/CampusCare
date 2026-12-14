# CampusCare End-to-End Demo Walkthrough (Competition Judges)

> All users, schemes, policies, amounts, and decisions are **fictional demonstration data**.

## Synthetic Demo Accounts
Set `DEMO_SEED_PASSWORD` in `backend/.env` before seeding; the password is intentionally not stored in the repository.

- **Student 1 (has an open Information Request):** `ananya.demo@example.edu`
- **Student 2 (income exactly ₹4,00,000 boundary):** `rohan.demo@example.edu`
- **Student 3 (clean fresh application flow):** `meera.demo@example.edu`
- **Finance Officer:** `officer.kavita@example.edu`
- **Administrator:** `admin.suresh@example.edu`

## Complete Judge Flow (~5 minutes)

1. **Need-Oriented Discovery:** Open `http://localhost:3000`. Click *"I need help paying my fees"* or *"Find Financial Support"* to browse the 3 fictional schemes.
2. **AI Policy Assistant + Abstention:** Open *Ask Policy AI* in the header.
   - Ask: *"What documents are required for Emergency Fee Relief?"* → Returns grounded answer with approved policy citations.
   - Ask: *"What is the hostel Wi-Fi password?"* → Returns the exact safe abstention message.
3. **Deterministic Eligibility Boundary Check:**
   - Open `/eligibility`, select **CampusCare Emergency Fee Relief**.
   - Test income `400000` with enrolled checked and outstanding fees `25000` → **Potentially eligible** with screening disclaimer.
   - Change income to `400001` → **Not Eligible** showing the exact ₹4,00,000 limit failure reason.
4. **Student Registration / Login & Draft → Upload → Submit:**
   - Sign in as `meera.demo@example.edu` (or register a new student).
   - Open **Short-Term Fee Extension**, click **Start Application**, fill the form, click **Save Draft**, upload a PDF/PNG (`fee_statement`), accept the declaration, and click **Submit Application**.
   - Note the generated reference number (`CC-2026-...`).
5. **Finance Officer Request Info → Student Resubmit → Approval:**
   - Sign in as `officer.kavita@example.edu` → `/staff/queue`.
   - Open Meera's application, click **Start Review**, then **Request Info** (enter missing detail explanation).
   - Sign back in as `meera.demo@example.edu` → see the notification & amber banner on `/dashboard`, open the same application, upload the requested document, and click **Resubmit Application** (same application ID and reference number preserved).
   - Sign back in as `officer.kavita@example.edu` → open the resubmitted application and click **Approve**.
   - Verify the complete visual timeline on the student's tracking page and inspect the audit trail as `admin.suresh@example.edu` at `/admin/audit`.
