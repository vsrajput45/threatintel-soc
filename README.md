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

## Deploying the frontend with AWS Amplify Hosting

The repository contains a Vite frontend and a separate FastAPI backend. Amplify
Hosting builds and serves the frontend; it does not run this FastAPI service.
Deploy the backend separately to a persistent host and database before expecting
the deployed UI to work.

1. Push this repository to GitHub and choose **Deploy from GitHub** in the
   Amplify console.
2. Select the production branch. Mark the repository as a monorepo and set the
   app root to `frontend`. The root `amplify.yml` builds `frontend/dist`.
3. Add the Amplify environment variable `VITE_API_BASE_URL` with the public
   HTTPS origin of the FastAPI service (for example, `https://api.example.com`,
   without a trailing slash). This value is included in the public browser
   bundle and must not contain secrets.
4. In the backend host, set `THREATINTEL_CORS_ORIGINS` to the exact Amplify
   frontend origin. Multiple origins can be comma-separated. Also set a strong,
   unique `THREATINTEL_SECRET_KEY` and a persistent `DATABASE_URL` there.
5. In Amplify **Rewrites and redirects**, add a `200` rewrite from `/<*>` to
   `/index.html` if direct requests to client-side routes need to load the app.
   Keep static asset requests available as normal.
6. Deploy, then verify sign-in, API requests, file uploads, and report downloads
   against the deployed backend.

The guide's integrated PostgreSQL/auth flow uses Amplify's newer full-stack
backend architecture. It is not a drop-in deployment path for this project's
FastAPI API; adopting it would require a backend and authentication migration.
Also replace the seeded demo analyst credentials before exposing the service to
the public internet.
