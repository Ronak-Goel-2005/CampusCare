# CampusCare Architecture

CampusCare is implemented as a lightweight **modular monolith** optimized for low-memory laptops (Windows 10, 8 GB RAM) and cloud deployment:

`Next.js (App Router, TypeScript, Tailwind) → FastAPI (/api/v1 REST API) → MySQL 8.0+ (SQLAlchemy 2.0) + Private Signed Document Storage + Optional Gemini RAG`

> Note on database choice: MySQL 8.0+ (`database/mysql/migrations/0001_initial_schema.sql`) is used as the primary relational database in place of PostgreSQL. In development, if `DATABASE_URL` is omitted, SQLAlchemy automatically uses a local SQLite database (`campuscare_dev.db`) so developers can explore the prototype before configuring MySQL.

## Trust Boundaries & Security Controls
- **Authoritative identity & RBAC:** FastAPI verifies signed JWT tokens (`Authorization: Bearer` or `cc_access_token` HTTP-only cookie) and loads `User.role` from the database on every request. Client-supplied roles are never trusted; `/auth/register` always creates `student` accounts.
- **Ownership isolation:** Students can read, edit, upload, and download documents only for their own applications. Finance Officers and Administrators have explicit role-guarded endpoints.
- **Private document storage:** Uploaded evidence (`PDF`, `JPG`, `JPEG`, `PNG`, max 5 MB, verified by extension, MIME, and magic bytes) is saved outside `frontend/public/` in `backend/storage/private/` and served only via short-lived HMAC-signed URLs bound to `document_id`, `user_id`, and expiry timestamp.
- **Deterministic eligibility:** Rule evaluation runs purely in Python (`app/modules/eligibility/evaluator.py`) against versioned `eligibility_rule_sets`. Gemini never evaluates eligibility or alters application statuses.
- **AI safety & RAG grounding:** Only `policy_documents` marked `approved = TRUE` are retrieved. Retrieved excerpts are wrapped as untrusted data (`<approved_policy_source>`) with prompt-injection defenses, citation validation, and deterministic abstention when no approved source matches.
