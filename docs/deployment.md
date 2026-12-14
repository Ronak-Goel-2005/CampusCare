# Deployment Guide

CampusCare’s judges’ preview uses a Vercel frontend, a free Render web service, and a dedicated PostgreSQL database on an existing Render instance. The API and database instance run in the same region so they can connect privately.

## 1. PostgreSQL and the Render API

- Deploy the repository root with the free web service in `render.yaml`. It installs from `backend/requirements.txt` and starts with `python scripts/start_judges.py`.
- Set `DATABASE_URL` to the private PostgreSQL URL for `campuscare_judges`, using the dedicated `campuscare_judges_app` login. Use a unique password and `sslmode=require`.
- To bootstrap a fresh judges’ database, temporarily provide `CAMPUSCARE_JUDGE_BOOTSTRAP_URL` for the instance’s private administrative connection, using the Blueprint’s `fromDatabase.connectionString` reference. The startup script creates the dedicated database and login, then loads sample data using distinct `SAMPLE_DATA_PASSWORD` and `SAMPLE_STAFF_PASSWORD` values.
- Remove all three setup variables after seeding. Subsequent boots use the scoped database URL. Keep JWT and signed-URL secrets on Render and set `CORS_ORIGINS` to the public frontend origin.

Free Render web services can take about a minute to wake after inactivity. Their file storage is temporary, so use synthetic attachments and expect uploaded files to disappear after a restart or sleep. The PostgreSQL database holds the application records, and its lifetime follows the existing Render instance.

## 2. Vercel

Deploy `frontend/` with Node.js 22 and `npm run build`. Set `NEXT_PUBLIC_API_BASE_URL` to the Render HTTPS URL ending in `/api/v1` before building. Verify that the production URL opens without a Vercel sign-in.

Open the support finder, check all 15 campus services and three financial schemes, test a sample student sign-in, and open **My support**. The Gemini key is optional.

## 3. Other environments

Use PostgreSQL or local SQLite with the SQLAlchemy models. For MySQL, apply migrations `0001` through `0005` from `database/mysql/migrations`. To seed a separate sample database, configure `DATABASE_URL` and both sample password variables before running `python scripts/seed_sample_data.py`.
