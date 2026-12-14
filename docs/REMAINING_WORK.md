# CampusCare — Remaining Work & Handoff Report

**Track:** ServiceNow Virtual Co-Innovation — Track 4 (Self-Service Support Portal)  
**Journey:** Financial welfare (single primary user: student)  
**Source of truth:** `docs/track_4_prd_1.md`

---

## 1. Original Audit

### Automated Checks at the Time of the Audit
| Check | Result | Details |
| :--- | :--- | :--- |
| Backend `pytest -v` | **PASS** | `41 passed, 2 warnings in 18.08s` (`StarletteDeprecationWarning` on `httpx` TestClient and `HTTP_413_REQUEST_ENTITY_TOO_LARGE` in `backend/app/modules/documents/router.py`). |
| Frontend `npm run build` | **PASS** | Next.js 14.2.15 compiled cleanly (all routes built). |
| Playwright `npx playwright test --reporter=list` (against seeded DB copy) | **FAIL (10 passed, 1 failed)** | Test #7 (`frontend/tests/e2e.spec.ts:160`, *"application goes through explicit review and confirmation step before submit"*) failed at line 292 with Playwright strict-mode violation: `getByText('Your application has been submitted for Finance Officer review.')` resolved to **2 elements** because the partial UI update duplicated `app.status_headline` and `app.next_action` inside `frontend/src/app/applications/[id]/page.tsx`. |

---

## 2. Remaining UI Polish (Ordered by What Judges See First)

> **Browser verification status:** Screens 1–4 and initial draft state of Screen 5 were viewed on desktop (`1280x800`) prior to the partial UI update. None of the 10 screens have been checked in a real visible browser **after** the partial UI update at desktop or `390px` mobile width.

1. **[MUST] Application form & Review & Confirm (`frontend/src/app/applications/[id]/page.tsx`, `frontend/src/components/DocumentUpload.tsx`, `frontend/src/app/apply/[slug]/page.tsx`) — Partly done**
   - **Breaks E2E & duplicates copy (`MUST`):** `frontend/src/app/applications/[id]/page.tsx` renders both the status summary box (lines 240–243: `app.status_headline` + `Next step: {app.next_action}`) and `<JourneyHint />` (lines 245–266) repeating the exact same text back-to-back.
     - **Exact change:** Remove the redundant `<div className="rounded-xl bg-slate-50 border border-slate-200/70 p-4">` block (lines 240–243) so `<JourneyHint />` is the single summary and `e2e.spec.ts:292` resolves cleanly to one element.
   - **Raw type fallback (`MUST`):** `docLabelForType` (`frontend/src/app/applications/[id]/page.tsx` lines 193–194) and `docTypeLabel` (`frontend/src/components/DocumentUpload.tsx` lines 95–96) fall back to `docType.replace(/_/g, " ")`, turning `supporting_document` into lowercase `"supporting document"`.
     - **Exact change:** Map `"supporting_document": "Additional Supporting Evidence"` in both helpers before falling back.
   - **Apply redirect page (`NICE`):** `frontend/src/app/apply/[slug]/page.tsx` (lines 68–82) shows `"Active Application Found"` without a `"What is happening / What to do / What happens next"` hint and uses `"→"` arrow text (`Open Existing Application →`).
     - **Exact change:** Add concise plain-language guidance and verify at desktop and `390px`.
   - **Post-fix check (`MUST`):** Verify both `Application form` and `Review & Confirm` in desktop + `390px` viewports, ensuring `"Back to Edit"` and `"Confirm and submit"` are not obscured by the fixed `"Need urgent help?"` pill (`AppShell.tsx` line 51).

2. **[MUST] Application status / timeline & My Applications list (`frontend/src/app/applications/[id]/page.tsx`, `frontend/src/app/applications/page.tsx`, `backend/app/modules/applications/serializer.py`, `frontend/src/components/StatusBadge.tsx`, `frontend/src/components/ApplicationTimeline.tsx`) — Partly done**
   - **Duplicated status box (`MUST`):** Fixed by removing lines 240–243 in `frontend/src/app/applications/[id]/page.tsx` (see item 1).
   - **My Applications list (`MUST`):** `frontend/src/app/applications/page.tsx` was not touched in the partial UI update and lacks `<JourneyHint />`; CTA wording (`"Resume Draft"`, `"Provide Requested Info"`, `"View Timeline"`) should match the detail page and avoid arrows (`View all →` style inconsistency).
     - **Exact change:** Add `<JourneyHint />` explaining the list and update CTA labels/empty state copy cleanly.
   - **Serializer raw-status fallback (`MUST`):** `backend/app/modules/applications/serializer.py` (lines 93–96) falls back to raw `app.status` for `label` and `headline` if an unexpected status string appears.
     - **Exact change:** Map unknown fallback to human-readable `"In Progress"` / `"Your application is being processed."`.
   - **Missing textarea label (`NICE`):** The post-decision feedback `<textarea>` in `frontend/src/app/applications/[id]/page.tsx` (lines 659–665) has no `<label>`, `id`, or `name`.
     - **Exact change:** Add `id="feedback-comment"`, `name="comment"`, and an explicit `<label htmlFor="feedback-comment">`.

3. **[MUST] Staff review (`frontend/src/app/staff/applications/[id]/page.tsx`) — Not started**
   - **Raw form field keys (`MUST`):** Lines 300–307 render submitted answers using raw `k.replace(/_/g, " ")` uppercase instead of the scheme's configured field labels (`app.service_fields`).
     - **Exact change:** Look up `field.label` from `app.service_fields` by `field_key` and only fall back cleanly if missing.
   - **Technical rule version (`MUST`):** Lines 272–273 render `(Rule Set v{app.eligibility_detail.rule_set_version})`.
     - **Exact change:** Replace with `"Checked against scheme rules"`.
   - **Inconsistent rejection wording (`MUST`):** Lines 335 and 349 label the modal `"Reject Application"` / `"Confirm Rejection"` while `StatusBadge` displays `"Not Approved"` and toast (`L111`) says `"Application marked as not approved."` Line 334 also says `"Approve Fictional Demo Application"`.
     - **Exact change:** Keep the action buttons on the page as plain **`"Approve"`** and **`"Reject"`**; update the modal title/confirm text to `"Approve Application"` / `"Confirm Approval"` and `"Mark Application as Not Approved"` / `"Confirm Not Approved"` (matching `StatusBadge`).
   - **Validation UX & framing (`NICE`):** When `reasonText.trim().length < 5` inside `handleModalConfirm` (lines 75–78, 101–104), only a toast fires (partially hidden behind the modal backdrop). Show inline modal error text + add a brief `<JourneyHint />` or staff summary banner. Verify at desktop and `390px`.

4. **[MUST] Eligibility result (`frontend/src/components/EligibilityResultCard.tsx`, `frontend/src/app/eligibility/page.tsx`) — Partly done**
   - **Leftover technical badge (`MUST`):** `EligibilityResultCard.tsx` line 137 on alternative scheme cards still displays `Potentially Eligible · Rule set v{alt.rule_set_version}` even though line 47 was changed to `"Checked against current scheme rules"`.
     - **Exact change:** Replace line 137 with `"Potentially Eligible · Matches current rules"`.
   - **Missing checkbox `id`/`name` & scheme load state (`NICE`):** In `frontend/src/app/eligibility/page.tsx` (lines 188–218), the 3 checkboxes have no `id`/`name` attributes (triggers Chrome DevTools issue), and initial scheme list loading has no skeleton/error handler if `/services` fails. Add `id`/`name` and a lightweight error fallback. Verify desktop + `390px`.

5. **[MUST] Search results / catalogue (`frontend/src/app/services/page.tsx`, `frontend/src/components/ServiceCard.tsx`) — Partly done**
   - **Raw category fallback (`MUST`):** `frontend/src/components/ServiceCard.tsx` line 20 falls back to raw `service.category` if unmapped.
     - **Exact change:** Change `CATEGORY_LABELS[service.category] || service.category` to `CATEGORY_LABELS[service.category] || "Financial support"` (matching `services/[slug]/page.tsx`).
   - **Visual check (`MUST`):** Verify search results grid, category filter, and `"Need urgent help?"` clearance at desktop and `390px`.

6. **[MUST] Staff queue (`frontend/src/app/staff/queue/page.tsx`) — Partly done**
   - **Filter vs badge label mismatch (`MUST`):** WIP updated `needs_information` (`L142`) to `"Waiting for student"` and subtitle (`L86`) to `"approve, or not approve"`, **but** `StatusBadge` displays `"More Info Needed"` and `"Not Approved"`, and `<option value="rejected">` (`L144`) still says `"Rejected"`.
     - **Exact change:** Update `<option value="needs_information">More Info Needed</option>` and `<option value="rejected">Not Approved</option>` so filter labels match `StatusBadge`. Verify card view (`< md`) and table view (`>= md`) at `390px` and desktop.

7. **[NICE] Notifications page & dropdown (`frontend/src/app/notifications/page.tsx`, `frontend/src/components/NotificationDropdown.tsx`) — Partly done**
   - **Dropdown wording & mobile width (`NICE`):** `NotificationDropdown.tsx` was untouched in the partial UI update: empty text says `"No notifications yet."` (page says `"No messages yet"`), footer says `"View all notifications →"`, failed fetches fail silently, and `w-80 sm:w-96 right-0` should be checked at `390px` (`max-w-[calc(100vw-2rem)]`) so it never clips off the left edge.

8. **[NICE] Home (`frontend/src/app/page.tsx`, `frontend/src/components/AppShell.tsx`) — Done (unverified at `390px` after the earlier Home update)**
   - Already polished in the earlier Home update (`JourneyHint`, single primary CTA `"Find Financial Support"`, friendly loading/error/empty states, mobile footer bottom padding).
   - **Remaining check (`MUST` before demo):** Inspect at `390px` and `1280x800` to confirm `"Need urgent help?"` (`AppShell.tsx` line 51, `fixed bottom-4 right-4`) clears scrolled page content cleanly.

9. **[NICE] Scheme detail (`frontend/src/app/services/[slug]/page.tsx`) — Done (unverified after the partial UI update)**
   - WIP added `JourneyHint`, `CATEGORY_LABELS` with `"Financial support"` fallback, and removed `Rule Set v...`.
   - **Remaining check (`MUST` before demo):** Visually verify at `390px` and `1280x800`.

10. **Assistant extractive notice (already Done in the earlier Home update)**
    - Verified in `backend/app/modules/assistant/service.py` lines 154–158: now returns `"Answer taken directly from approved policy documents:"`, preserving citations and `"Use the Eligibility Checker for deterministic screening."`

---

## 3. PRD Gaps (Excluding Items Already Confirmed Working)

Compared against the included product requirements:
1. The product requirements are included at `docs/track_4_prd_1.md`.
2. **`[MUST]` Error-summary / first-invalid-field focus on form validation (`A11Y-02`):** PRD line 800 specifies moving focus to an error summary or first invalid field on validation errors. `applications/[id]/page.tsx` moves focus to `reviewHeadingRef` when entering Review & Confirm, but form/submit/resubmit/staff-modal validation errors do not move focus to the alert or invalid input.
3. **`[NICE]` Approved amount field & scheme snapshot on submit:** PRD line 508 includes `approved_amount_inr` on staff approval decisions validated against scheme limits, and line 223 specifies snapshotting scheme metadata on submit. Currently staff approve only accepts a text note (`staff/applications/[id]/page.tsx` line 96), and submit (`backend/app/modules/applications/router.py` line 319) validates against current scheme rules/deadline/status without freezing a separate scheme-metadata JSON snapshot on `Application`.
4. **`[NICE]` Assistant response cancellation (`NFR`):** PRD line 231 calls for progress indication and cancellation on AI requests; `AIAssistantPanel.tsx` lines 166–171 shows progress dots with no Cancel/Abort button.
5. **`[NICE]` Content Security Policy header (`CSP`):** PRD line 607 recommends a strict CSP; `frontend/next.config.mjs` defines no CSP headers (though `AIAssistantPanel.tsx` renders plain text rather than HTML, mitigating Markdown XSS).
6. **`[NICE]` Full `360px`/`390px` responsive check:** PRD line 235 requires zero horizontal overflow across mobile viewports; Playwright currently checks only the mobile drawer toggle on `/services`.

---

## 4. Manual Verification Checklist (Untested End-to-End in a Real Browser)

Use **two separate browser windows/profiles** (one Student, one Staff) against a **seeded copy** of the database. Use the synthetic password configured in `DEMO_SEED_PASSWORD` (keep passwords private).

1. **`[MUST]` Full Student Upload -> Review & Confirm -> Submit (`arjun.demo@example.edu`)**
   - Sign in as `arjun.demo@example.edu` -> go to `Emergency Fee Relief` -> run Eligibility Screening (`income <= 400000`, `fees > 0`, `enrolled`, not received) -> click **Start application**.
   - Fill all required dynamic form fields and save draft. Confirm **Review & Submit** stays **disabled** with mandatory document checklist showing `Missing`.
   - Upload synthetic PDFs for **Current Semester Fee Statement** and **Annual Family Income Declaration** -> verify checklist turns `Uploaded` and **Review & Submit** enables.
   - Click **Review & Submit** -> verify all entered values, filenames, and consent text appear -> confirm **Confirm and submit** stays disabled until consent is ticked -> tick consent -> click **Confirm and submit**.
   - **Expected:** Redirect/update to `Submitted` status, unique `CC-2026-...` reference number shown, timeline shows `"Draft created"` + `"Application submitted"`, no duplicate submission on fast click.

2. **`[MUST]` Staff Queue, Read, Request More Information (`officer.kavita@example.edu`)**
   - In Staff window, sign in as `officer.kavita@example.edu` -> open **Review Queue** -> confirm Arjun's new `CC-2026-...` application appears without manual refresh/DB edits.
   - Open the application -> inspect student profile, eligibility check, form answers, download a private PDF via signed URL.
   - Click **Request Info**, enter a requested item (e.g., `"Updated Income Declaration with parent signature"`) and clear reason, then submit.
   - **Expected:** Status updates immediately; staff read/download audit events are recorded; status badge shows `More Info Needed`.

3. **`[MUST]` Student Notification & Resubmit With Same Reference Number (`arjun.demo@example.edu`)**
   - Refresh/check Student window -> verify unread notification badge increments and **Notifications** lists the information request -> click **Open application**.
   - Verify page displays plain `"We need more information from you."` banner (no raw `needs_information`) and shows the officer's note + requested item.
   - Upload another synthetic PDF, enter a response note, click **Resubmit Application**.
   - **Expected:** Same application ID and exact same `CC-2026-...` reference number retained; status becomes `Resubmitted`; timeline appends `"Additional information requested"` and `"Updated information resubmitted"`.

4. **`[MUST]` Staff Approve & Student Final Timeline (`officer.kavita@example.edu` -> `arjun.demo@example.edu`)**
   - In Staff window, reload/view the resubmitted application -> click **Approve**, add an approval note, confirm.
   - Switch to Student window -> verify notification arrived -> open application.
   - **Expected:** Status is **Approved**, decision note and next step appear, timeline shows all events in chronological order (`Draft created` -> `Application submitted` -> `Additional information requested` -> `Updated information resubmitted` -> `Application approved`).

5. **`[MUST]` Two Staff Windows Optimistic Lock (`409` Reload Message) (`officer.kavita@example.edu` & `officer.vikram@example.edu` or two tabs)**
   - Open `CC-2026-DEMO02` (Rohan's submitted application) in **two** staff browser tabs (Tab A and Tab B).
   - In Tab A, click **Start Review** (status becomes `Under Review`, version increments).
   - In Tab B (without refreshing), click **Approve** -> **Confirm Approval**.
   - **Expected:** Backend returns `409 Conflict`; Tab B displays `"This application changed, please reload before acting."` without crashing.

6. **`[MUST]` Complete Mobile Flow at `390px` Viewport (`rohan.demo@example.edu` or `ananya.demo@example.edu`)**
   - Resize browser width to `390px` (e.g., DevTools responsive mode).
   - Walk through: Home -> Search `"cannot pay fees"` -> Scheme detail -> Eligibility check -> Draft form + document upload -> Review & Confirm -> Status & timeline -> Notifications -> Staff queue/review.
   - **Expected:** Zero horizontal page overflow (`scrollWidth <= clientWidth`), mobile drawer nav opens/closes via keyboard, and `"Need urgent help?"` does not block primary action buttons.

---

## 5. Known Issues & Leftovers

- **Playwright E2E Failure on the partial UI update (`MUST`):** Test #7 in `frontend/tests/e2e.spec.ts` currently fails (strict mode violation on `"Your application has been submitted for Finance Officer review."`) because `applications/[id]/page.tsx` duplicates `status_headline` above `JourneyHint`.
- **Console Warning (`NICE`):** Chrome DevTools logs `A form field element should have an id or name attribute` on pages with unlabeled/id-less inputs (e.g., checkboxes in `frontend/src/app/eligibility/page.tsx` and feedback textarea in `frontend/src/app/applications/[id]/page.tsx`).
- **Date Input Automation Quirk (`NICE`):** Browser `fill_form` on native `<input type="date">` requires typing into Day/Month/Year spinbuttons during automated demos (human mouse/keyboard input works normally).
- **Documentation Accuracy:**
  - `docs/deployment.md` (line 5) lists only `0001_initial_schema.sql` and `0002_application_version.sql` and omits `0003_eligibility_check_stale.sql`.
  - `README.md` (lines 64 & 98–103) is accurate for fresh setup (`python -m venv .venv`, `backend/.env` with `DATABASE_URL=` blank and `DEMO_SEED_PASSWORD` required when `AUTO_SEED_DEV=true`, migrations `0001`–`0003`), though adding an explicit note to run `seed_demo.py --reset` and Playwright only against a dev/copied database helps prevent accidental wipes.
- **Live Demo Risks:** Leaving `uvicorn` or `next dev/start` running on ports `8000` / `3000` causes `[Errno 10048]` / `EADDRINUSE` when restarting or running E2E; with `GEMINI_API_KEY` blank, the assistant runs in grounded extractive mode (stable and deterministic for live pitches).

---

## 6. Deferred (Explicitly Out of Scope — Do Not Implement Now)

- Renaming API routes to match PRD draft contract paths (`/api/v1/services/{id}/eligibility-checks`, `/decision`, etc.).
- Per-officer service scoping in the staff review queue.
- Controlled admin override/correction workflow for finalized (`approved`/`rejected`) decisions.
- Stronger LLM citation claim-level validation (when Gemini is enabled).
- P1/P2 features (saved bookmarks, vector semantic search, counselling booking, medical leave, ServiceNow/SIS integrations, multilingual UI).

---

## 7. Deployment Notes (Not Executed Now)

If deploying for judges later (matching PRD & `docs/deployment.md`):
- **Database:** Provision managed MySQL 8.0+ (or switch to Postgres) and run **all three** SQL migrations (`0001_initial_schema.sql`, `0002_application_version.sql`, `0003_eligibility_check_stale.sql` — note `docs/deployment.md` currently misses `0003`). Set `AUTO_SEED_DEV=false` after running `seed_demo.py` once.
- **Backend (Render / Python host):** Must run with `APP_ENV=production`, strong unique `JWT_SECRET_KEY` and `SIGNED_URL_SECRET` (startup refuses to boot without them outside development), `CORS_ORIGINS` set to exact deployed frontend URL, persistent/shared disk or S3-compatible object storage if scaling beyond one instance (`upload_dir` is local filesystem right now), and a paid/always-warm tier so judges don't hit 60s cold starts.
- **Frontend (Vercel / Next.js host):** Set `NEXT_PUBLIC_API_BASE_URL` to the deployed backend `/api/v1` URL, `NEXT_PUBLIC_APP_ENV=production`, and consider adding CSP headers in `next.config.mjs`.

---

## 8. How to Run and Test (Commands Only, No Secrets)

### Local Dev (Two Terminals)
Terminal 1 (Backend, from `CampusCare\backend`):
```powershell
.\.venv\Scripts\Activate.ps1
# Ensure backend\.env has DATABASE_URL= (blank for SQLite) and DEMO_SEED_PASSWORD set locally
uvicorn app.main:app --reload
```

Terminal 2 (Frontend, from `CampusCare\frontend`):
```powershell
npm run dev
```

### Automated Checks
Backend unit & integration tests (from `CampusCare\backend`):
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

Frontend build (from `CampusCare\frontend`):
```powershell
npm run build
```

Playwright E2E on a **seeded copy** of the database (Windows PowerShell):
```powershell
# 1. Copy your database first (never run --reset against campuscare_dev.db)
Copy-Item .\backend\campuscare_dev.db .\backend\campuscare_e2e_copy.db -Force

# 2. Terminal 1: point DATABASE_URL at the copy, seed the copy, and start backend
$env:DATABASE_URL = "sqlite:///./campuscare_e2e_copy.db"
$env:AUTO_SEED_DEV = "true"
# Ensure DEMO_SEED_PASSWORD is set in backend\.env or your current shell session
cd backend
.\.venv\Scripts\python.exe ..\scripts\seed_demo.py --reset
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# 3. Terminal 2: build/start frontend and run Playwright
cd frontend
npm run build
npm run start
# In Terminal 3 (from frontend):
npx playwright test --reporter=list
```

---

## 9. Rules for the Next Person

1. **No scope beyond `track_4_prd_1.md`:** Finish only the remaining UI polish and verification items; do not add new features or workflows.
2. **Never weaken or delete tests:** Fix the duplicated status summary in `applications/[id]/page.tsx` rather than loosening `e2e.spec.ts:292`; only update a test assertion if visible copy was intentionally improved and explain why.
3. **No API endpoint renames and no new dependencies.**
4. **Protect secrets and the main database:** Keep these files and values private. Avoid printing `.env`, `.env.local`, `.db` files, uploads, logs, or passwords. Always run E2E and `seed_demo.py --reset` against a **copy** of the database, never `backend\campuscare_dev.db`.
