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
