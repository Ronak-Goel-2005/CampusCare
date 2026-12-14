# CampusCare — Student Self-Service Support Portal

CampusCare is a student welfare portal built for **ServiceNow Virtual Co-Innovation Day**. It addresses **Track 4, Self-Service Support Portal**, by helping students find, request, and track support in one place.

> The judges’ preview uses synthetic student records and sample policies.

[Open the CampusCare judges’ preview](https://campuscare-judges.vercel.app/support)

Students can describe what they need in **Find the right service**, browse policies, and go directly to a campus request or financial scheme. **My support** shows the status of campus requests and financial applications in one place. The eligibility checker sits under Financial Support.

## Services

| Support area | Services |
| --- | --- |
| Mental health | Student counselling, Peer connection, Exam wellbeing |
| Academic support | Academic guidance, Study skills and tutoring, Assessment guidance |
| Accessibility | Accessibility and accommodations, Accessible learning materials, Exam accommodations |
| Physical health | Campus health guidance, Campus clinic access, Medical leave and return to class |
| Food and housing | Food and housing support, Meal support, Hostel and temporary housing |
| Financial support | Emergency Fee Relief, Learning Continuity Grant, Short-Term Fee Extension |

For the judges’ walkthrough, sign in as the supplied sample student and try **“I need more time to pay my fees and I’m stressed about exams.”** The finder suggests a financial scheme and a campus service. Open each option to see its policy and next steps, then use **My support** to review the student’s sample activity.

## Technology Stack
- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons, React Hook Form + Zod, Recharts
- **Backend:** Python, FastAPI modular monolith (`/api/v1`), Pydantic v2, SQLAlchemy 2.0
- **Database:** PostgreSQL on Render for the judges’ preview, with SQLite for local development and MySQL 8.0+ support
- **Auth & Private Storage:** FastAPI JWT + HTTP-only cookie auth, PBKDF2-HMAC-SHA256 hashing, role-based access control (`student`, `finance_officer`, `welfare_coordinator`, `admin`), and private file storage with short-lived HMAC-signed URLs
- **AI Assistant (Optional):** Backend-only Google Gemini REST integration + Retrieval-Augmented Generation (RAG) strictly over approved policy documents, with automatic safe abstention & extractive fallback when Gemini is unavailable
- **Testing:** Pytest (backend API, RBAC, eligibility, workflow, documents, RAG) + Playwright (frontend E2E)

---

## Windows 10/11 PowerShell Setup (Laptop-Friendly, 8 GB RAM)

### 1. Database setup
*(By default, `backend\.env.example` leaves `DATABASE_URL=` blank so development automatically uses local `campuscare_dev.db` SQLite without running a database server.)*

For PostgreSQL, create an empty database and set `DATABASE_URL=postgresql://user:password@host:5432/database`. The backend creates the initial schema.

If using local or cloud MySQL:
1. Ensure MySQL 8.0+ is running.
2. Open the MySQL client from the project root.
```powershell
mysql -u root -p
```
Apply outstanding migrations in order inside that client. For a fresh database, run all five.
```sql
SOURCE database/mysql/migrations/0001_initial_schema.sql;
USE campuscare;
SOURCE database/mysql/migrations/0002_application_version.sql;
SOURCE database/mysql/migrations/0003_eligibility_check_stale.sql;
SOURCE database/mysql/migrations/0004_application_submission_details.sql;
SOURCE database/mysql/migrations/0005_welfare_support.sql;
```
3. Set `DATABASE_URL` in `backend\.env`, for example:
```env
DATABASE_URL=mysql+pymysql://root:your_password@127.0.0.1:3306/campuscare
```
SQLite startup adds missing development tables and columns automatically. For existing MySQL databases, apply each outstanding migration in order.
Development generates random JWT and signed-URL secrets per process if omitted; configure `JWT_SECRET_KEY` and `SIGNED_URL_SECRET` to preserve sessions across restarts. Non-development environments must provide both values.

### 2. Start the Backend (Terminal 1)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```
*(If `python` is missing on your PATH, use `py -m venv .venv` instead.)*

Before starting `uvicorn`, open `backend\.env` and set `SAMPLE_DATA_PASSWORD=<your-chosen-password>` (required whenever `AUTO_SEED_DEV=true`; startup fails with a `ValueError` naming `SAMPLE_DATA_PASSWORD` if left blank).

Then start the backend:
```powershell
uvicorn app.main:app --reload
```
- Backend API: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

*(Optional manual seed command if `AUTO_SEED_DEV=false`:)*
```powershell
cd backend
python ..\scripts\seed_sample_data.py
```
The manual seed command reads `SAMPLE_DATA_PASSWORD` from the environment or `backend\.env`, and also accepts `--password "<chosen-password>"`.
To restore the synthetic users, schemes, policies, sample applications, and notifications to their starting state, point `DATABASE_URL` at a disposable development database or a copy before running:
```powershell
python ..\scripts\seed_sample_data.py --reset
```

### 3. Start the Frontend (Terminal 2)
```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```
- Frontend App: `http://localhost:3000`

---

## Sample accounts

Sample students use the password set in `SAMPLE_DATA_PASSWORD` when the records are loaded. The hosted preview uses a separate `SAMPLE_STAFF_PASSWORD` for staff. Credentials are distributed separately from the repository.

- **Students:** `ananya@example.edu`, `rohan@example.edu`, `meera@example.edu`, `karthik@example.edu`, `priya@example.edu`, `arjun@example.edu`
- **Finance Officers:** `officer.kavita@example.edu`, `officer.vikram@example.edu`
- **Welfare Coordinator:** `coordinator.nisha@example.edu` (opens the Welfare Desk)
- **Admin:** `admin.suresh@example.edu`

Start at **Find support**. Open a service to request help, or open a financial scheme to check eligibility and apply. **My support** brings requests and financial applications together after sign-in.

Restart with development auto-seeding enabled or rerun the normal seed command to refresh the local database. Sample history covers all 15 campus services and all three financial schemes. The Welfare Coordinator can review campus requests. Live appointment booking and email delivery require campus integrations.

---

## Running Automated Tests

### Backend Tests (Pytest)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest -v
```

### Frontend E2E Tests (Playwright)
Run the backend against a seeded, disposable development database or a copy. With both backend and frontend running:
```powershell
cd frontend
npx playwright install chromium
npm run test:e2e
```

---

## Documentation
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
- [Architecture & Trust Boundaries](docs/architecture.md)
- [Application Workflow](docs/workflow.md)
- [Financial Support Walkthrough](docs/demo_walkthrough.md)
- [Deployment Guide](docs/deployment.md)
