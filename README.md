# ThreatIntel SOC — Threat Intelligence Dashboard (Non-AI)

A rule-based Cyber Threat Intelligence (CTI) dashboard built with **FastAPI**, **SQLite / SQLAlchemy**, **ReportLab**, **React**, **Vite**, **Tailwind CSS**, **Framer Motion**, **Lucide React**, and **Recharts**.

All IOC validation, feed parsing (`CSV`, `TXT`, `JSON`, `STIX 2.x`), cross-feed correlation, risk scoring, and prioritization use deterministic rule-based logic.

## Quick Start

### 1. Run Backend API (FastAPI + SQLite)
```powershell
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8010 --reload
```

### 2. Run Frontend UI (React + Vite)
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173` in your browser.

### Initial Analyst Login
- **Email:** `analyst@threatintel.sec`
- **Password:** `ThreatIntel!2026`

## Running Tests
```powershell
python -m pytest backend/tests/test_engine.py -v
```

## Deploying with Vercel and Supabase

`vercel.json` defines the Vite frontend and FastAPI backend as Vercel Services.
The frontend calls `/api` on the same Vercel origin. Supabase provides the
persistent PostgreSQL database.

1. The `threatintel-soc` Vercel project is deployed from this repository root.
   To enable automatic deployments on Git pushes, connect GitHub under Vercel
   Account Settings → Authentication, then run `vercel git connect`.
   `vercel.json` routes `/api/*` to FastAPI and all other paths to the Vite
   frontend.
2. The Vercel Supabase integration provisions PostgreSQL and supplies
   `POSTGRES_URL` to Production, Preview, and Development. The backend uses this
   value automatically. The integration's URL is server-side and is not used in
   browser code.
3. Set `THREATINTEL_SECRET_KEY` and `THREATINTEL_ADMIN_PASSWORD` as sensitive
   variables for Production, Preview, and Development. Use long random values
   and do not use a `VITE_` prefix. The admin password is applied to the seeded
   analyst account when the backend initializes.
4. Deploy. On the first API request, SQLAlchemy creates the application tables
   and seeds the demo analyst and default settings.
5. The deployment-managed admin password replaces the demo credential on
   startup. Do not share the demo password from the local quick-start section.

The Vercel backend intentionally fails to start without `DATABASE_URL` or
`POSTGRES_URL`, rather than silently falling back to temporary SQLite storage.
For other hosts, use the Supabase transaction pooler connection string for
serverless workloads. Supabase's browser-facing Data API is not used by this
app; the FastAPI service connects directly to PostgreSQL.
