"""FastAPI entry point and REST API routes for THREATINTEL CTI Platform."""

import csv
import io
import json
import os
import sys
from collections import Counter
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

_BACKEND_ROOT = str(Path(__file__).resolve().parent)
if _BACKEND_ROOT not in sys.path:
    sys.path.insert(0, _BACKEND_ROOT)

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session

from auth import create_access_token, get_current_user, verify_password
from database import Base, SessionLocal, engine, get_db
from engine.correlator import (
    compute_deterministic_assessment,
    get_system_config,
    ingest_parsed_feed,
    reevaluate_all_iocs,
    save_system_config,
)
from engine.parsers import parse_feed_content
from engine.reports import generate_report_csv, generate_report_pdf
from models import ActivityLog, BlocklistRecord, Feed, IOC, IOCSource, User
from schemas import (
    BlocklistGenerateRequest,
    BlocklistPreviewRequest,
    FeedCreateRequest,
    IOCUpdateRequest,
    LoginRequest,
    LoginResponse,
    SettingsUpdateRequest,
    ThresholdUpdateRequest,
    UserProfile,
)
from seed import seed_database

_DB_INITIALIZED = False


def ensure_db_initialized() -> None:
    global _DB_INITIALIZED
    if _DB_INITIALIZED:
        return
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        _DB_INITIALIZED = True
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_db_initialized()
    yield


app = FastAPI(
    title="ThreatIntel SOC API",
    version="2.0.0",
    description="Rule-based Cyber Threat Intelligence Dashboard API (Non-AI).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.environ.get("THREATINTEL_CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def _init_db_middleware(request, call_next):
    ensure_db_initialized()
    return await call_next(request)


def _serialize_ioc(ioc: IOC) -> Dict[str, Any]:
    return {
        "id": ioc.id,
        "value": ioc.value,
        "ioc_type": ioc.ioc_type,
        "threat_category": ioc.threat_category,
        "severity": ioc.severity,
        "risk_score": ioc.risk_score,
        "priority_level": ioc.priority_level,
        "correlation_confidence": ioc.correlation_confidence,
        "validation_status": ioc.validation_status,
        "false_positive": ioc.false_positive,
        "first_seen": ioc.first_seen.isoformat() if ioc.first_seen else None,
        "last_seen": ioc.last_seen.isoformat() if ioc.last_seen else None,
        "source_count": ioc.source_count,
        "occurrence_count": ioc.occurrence_count,
        "source_names": sorted({s.feed_name for s in ioc.sources}),
        "tags": json.loads(ioc.tags_json or "[]"),
    }


def _serialize_feed(feed: Feed) -> Dict[str, Any]:
    return {
        "id": feed.id,
        "name": feed.name,
        "url": feed.url,
        "format": feed.format,
        "category": feed.category,
        "status": feed.status,
        "last_sync": feed.last_sync.isoformat() if feed.last_sync else None,
        "indicator_count": feed.indicator_count,
        "error_message": feed.error_message,
        "enabled": feed.enabled,
    }


@app.get("/api/health")
def health_check(db: Session = Depends(get_db)):
    feeds = db.query(Feed).all()
    active_feeds = sum(1 for f in feeds if f.status == "ACTIVE")
    error_feeds = sum(1 for f in feeds if f.status == "ERROR")
    latest_sync = max((f.last_sync for f in feeds if f.last_sync), default=None)
    return {
        "status": "OPERATIONAL" if error_feeds == 0 else "DEGRADED",
        "database": "connected",
        "engine": "RuleEngine-v2.0 (Deterministic)",
        "active_feeds": active_feeds,
        "error_feeds": error_feeds,
        "total_feeds": len(feeds),
        "last_sync": latest_sync.isoformat() if latest_sync else None,
        "server_time": datetime.now(timezone.utc).isoformat(),
    }


# ─── Authentication ───────────────────────────────────────────────────────────

@app.post("/api/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        db.add(
            ActivityLog(
                event_type="AUTH",
                status="WARNING",
                category="SECURITY",
                actor=payload.email.strip().lower(),
                summary=f"Failed authentication attempt for '{payload.email.strip().lower()}'",
                details_json=json.dumps({"reason": "Invalid credentials"}),
            )
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid analyst email or password")

    token = create_access_token(user, remember_me=payload.remember_me)
    db.add(
        ActivityLog(
            event_type="AUTH",
            status="SUCCESS",
            category="SECURITY",
            actor=user.email,
            summary=f"Analyst '{user.full_name}' authenticated into THREATINTEL SOC",
            details_json=json.dumps({"remember_me": payload.remember_me}),
        )
    )
    db.commit()
    return LoginResponse(
        access_token=token,
        user=UserProfile(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            department=user.department,
        ),
    )


@app.get("/api/auth/me", response_model=UserProfile)
def get_me(current_user: User = Depends(get_current_user)):
    return UserProfile(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        department=current_user.department,
    )


# ─── Dashboard Analytics ──────────────────────────────────────────────────────

@app.get("/api/dashboard/summary")
def dashboard_summary(
    days: int = Query(default=14, ge=1, le=90),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)
    feeds = db.query(Feed).all()
    all_iocs = db.query(IOC).all()
    filtered_iocs = [
        i for i in all_iocs
        if (i.last_seen.replace(tzinfo=timezone.utc) if i.last_seen.tzinfo is None else i.last_seen) >= cutoff
    ]
    sources = db.query(IOCSource).all()
    config = get_system_config(db)
    high_min = int(config.get("high_priority_min_sources", 5))

    total_collected = sum(i.occurrence_count for i in all_iocs)
    unique_count = len(all_iocs)
    high_risk_count = sum(1 for i in all_iocs if i.severity in {"CRITICAL", "HIGH"} and not i.false_positive)
    repeated_count = sum(1 for i in all_iocs if i.source_count >= 2)
    high_priority_correlated = sum(1 for i in all_iocs if i.source_count >= high_min)
    latest_sync = max((f.last_sync for f in feeds if f.last_sync), default=None)

    # Trends (previous 24h vs prior 24h for deterministic delta)
    recent_24h = sum(
        1 for i in all_iocs
        if (i.last_seen.replace(tzinfo=timezone.utc) if i.last_seen.tzinfo is None else i.last_seen) >= now - timedelta(hours=24)
    )
    prev_24h = sum(
        1 for i in all_iocs
        if now - timedelta(hours=48) <= (i.last_seen.replace(tzinfo=timezone.utc) if i.last_seen.tzinfo is None else i.last_seen) < now - timedelta(hours=24)
    )

    type_counts = Counter(i.ioc_type for i in filtered_iocs)
    # Group Hash subtypes cleanly while preserving exact counts too
    grouped_types = {
        "IP": type_counts.get("IPv4", 0) + type_counts.get("IPv6", 0),
        "Domain": type_counts.get("Domain", 0),
        "URL": type_counts.get("URL", 0),
        "Hash": type_counts.get("MD5", 0) + type_counts.get("SHA1", 0) + type_counts.get("SHA256", 0),
        "Email": type_counts.get("Email", 0),
    }

    sev_counts = Counter(i.severity for i in filtered_iocs)
    severity_distribution = [
        {"severity": sev, "count": sev_counts.get(sev, 0)}
        for sev in ("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO")
    ]

    # Collection timeline across requested day window
    day_buckets: Dict[str, Dict[str, int]] = {}
    for d in range(days - 1, -1, -1):
        day_str = (now - timedelta(days=d)).strftime("%b %d")
        day_buckets[day_str] = {"date": day_str, "new_iocs": 0, "updated_iocs": 0, "high_risk": 0}

    for ioc in all_iocs:
        fs = ioc.first_seen.replace(tzinfo=timezone.utc) if ioc.first_seen.tzinfo is None else ioc.first_seen
        ls = ioc.last_seen.replace(tzinfo=timezone.utc) if ioc.last_seen.tzinfo is None else ioc.last_seen
        fs_key = fs.strftime("%b %d")
        ls_key = ls.strftime("%b %d")
        if fs_key in day_buckets:
            day_buckets[fs_key]["new_iocs"] += 1
        if ls_key in day_buckets:
            day_buckets[ls_key]["updated_iocs"] += ioc.occurrence_count
            if ioc.severity in {"CRITICAL", "HIGH"}:
                day_buckets[ls_key]["high_risk"] += 1

    # Top threat sources
    top_sources = sorted(
        [
            {
                "id": f.id,
                "name": f.name,
                "format": f.format,
                "category": f.category,
                "status": f.status,
                "indicators": f.indicator_count,
                "last_sync": f.last_sync.isoformat() if f.last_sync else None,
                "error_message": f.error_message,
            }
            for f in feeds
        ],
        key=lambda x: x["indicators"],
        reverse=True,
    )

    # Cross-feed correlation stats
    overlap_buckets = Counter(i.source_count for i in all_iocs)
    correlation_stats = [
        {"sources": f"{cnt} Feed{'s' if cnt > 1 else ''}", "source_count": cnt, "iocs": overlap_buckets[cnt]}
        for cnt in sorted(overlap_buckets.keys())
    ]

    recent_discoveries = [
        _serialize_ioc(i)
        for i in sorted(all_iocs, key=lambda x: x.last_seen or now, reverse=True)[:8]
    ]

    recent_logs = [
        {
            "id": log.id,
            "timestamp": log.timestamp.isoformat(),
            "event_type": log.event_type,
            "status": log.status,
            "category": log.category,
            "summary": log.summary,
        }
        for log in db.query(ActivityLog).order_by(desc(ActivityLog.timestamp)).limit(8).all()
    ]

    return {
        "kpis": {
            "total_feeds_connected": len(feeds),
            "active_feeds": sum(1 for f in feeds if f.status == "ACTIVE"),
            "error_feeds": sum(1 for f in feeds if f.status == "ERROR"),
            "total_iocs_collected": total_collected,
            "unique_indicators": unique_count,
            "high_risk_indicators": high_risk_count,
            "repeated_indicators": repeated_count,
            "high_priority_correlated": high_priority_correlated,
            "last_feed_update": latest_sync.isoformat() if latest_sync else None,
            "recent_24h_delta": recent_24h - prev_24h,
            "recent_24h_count": recent_24h,
        },
        "ioc_type_distribution": [{"type": k, "count": v} for k, v in grouped_types.items()],
        "ioc_exact_types": [{"type": k, "count": v} for k, v in type_counts.items()],
        "severity_distribution": severity_distribution,
        "collection_over_time": list(day_buckets.values()),
        "top_threat_sources": top_sources,
        "correlation_stats": correlation_stats,
        "feed_health": {
            "active": sum(1 for f in feeds if f.status == "ACTIVE"),
            "error": sum(1 for f in feeds if f.status == "ERROR"),
            "idle": sum(1 for f in feeds if f.status == "IDLE"),
            "total_attributions": len(sources),
        },
        "recent_discoveries": recent_discoveries,
        "recent_logs": recent_logs,
        "high_priority_min_sources": high_min,
    }


# ─── IOC Explorer & Threat Analysis ──────────────────────────────────────────

@app.get("/api/iocs")
def list_iocs(
    search: Optional[str] = None,
    ioc_type: Optional[str] = None,
    severity: Optional[str] = None,
    source: Optional[str] = None,
    category: Optional[str] = None,
    validation_status: Optional[str] = None,
    min_sources: Optional[int] = Query(default=None, ge=1),
    sort_by: str = Query(default="last_seen"),
    sort_dir: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=100),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    query = db.query(IOC)

    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                IOC.value.ilike(term),
                IOC.threat_category.ilike(term),
                IOC.tags_json.ilike(term),
                IOC.analyst_notes.ilike(term),
            )
        )
    if ioc_type and ioc_type != "ALL":
        query = query.filter(IOC.ioc_type == ioc_type)
    if severity and severity != "ALL":
        query = query.filter(IOC.severity == severity)
    if category and category != "ALL":
        query = query.filter(IOC.threat_category == category)
    if validation_status and validation_status != "ALL":
        query = query.filter(IOC.validation_status == validation_status)
    if min_sources is not None:
        query = query.filter(IOC.source_count >= min_sources)
    if source and source != "ALL":
        query = query.join(IOC.sources).filter(IOCSource.feed_name == source).distinct()

    sort_col_map = {
        "value": IOC.value,
        "ioc_type": IOC.ioc_type,
        "threat_category": IOC.threat_category,
        "source_count": IOC.source_count,
        "severity": IOC.risk_score,
        "risk_score": IOC.risk_score,
        "first_seen": IOC.first_seen,
        "last_seen": IOC.last_seen,
    }
    col = sort_col_map.get(sort_by, IOC.last_seen)
    order_expr = asc(col) if sort_dir == "asc" else desc(col)

    total = query.count()
    items = query.order_by(order_expr).offset((page - 1) * page_size).limit(page_size).all()

    available_sources = [r[0] for r in db.query(Feed.name).order_by(Feed.name).all()]
    available_categories = sorted({r[0] for r in db.query(IOC.threat_category).all()})

    return {
        "items": [_serialize_ioc(i) for i in items],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "filters": {
            "sources": available_sources,
            "categories": available_categories,
            "types": ["IPv4", "IPv6", "Domain", "URL", "MD5", "SHA1", "SHA256", "Email"],
            "severities": ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"],
        },
    }


@app.get("/api/iocs/{ioc_id}")
def get_ioc_detail(
    ioc_id: int,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    ioc = db.query(IOC).filter(IOC.id == ioc_id).first()
    if not ioc:
        raise HTTPException(status_code=404, detail="Indicator not found")

    sources_detail = [
        {
            "id": s.id,
            "feed_id": s.feed_id,
            "feed_name": s.feed_name,
            "threat_category": s.threat_category,
            "raw_severity": s.raw_severity,
            "raw_confidence": s.raw_confidence,
            "first_seen_in_feed": s.first_seen_in_feed.isoformat() if s.first_seen_in_feed else None,
            "last_seen_in_feed": s.last_seen_in_feed.isoformat() if s.last_seen_in_feed else None,
            "reference_url": s.reference_url,
            "evidence": json.loads(s.evidence_json or "{}"),
        }
        for s in ioc.sources
    ]

    # Find associated indicators sharing at least one feed or exact category/subnet
    feed_ids = [s.feed_id for s in ioc.sources]
    associated_query = (
        db.query(IOC)
        .join(IOC.sources)
        .filter(IOC.id != ioc.id)
        .filter(or_(IOCSource.feed_id.in_(feed_ids) if feed_ids else False, IOC.threat_category == ioc.threat_category))
        .distinct()
        .order_by(desc(IOC.risk_score))
        .limit(6)
        .all()
    )

    detail = _serialize_ioc(ioc)
    detail["metadata"] = json.loads(ioc.metadata_json or "{}")
    detail["analyst_notes"] = ioc.analyst_notes
    detail["sources"] = sources_detail
    detail["associated_indicators"] = [_serialize_ioc(a) for a in associated_query]
    detail["deterministic_rationale"] = {
        "rule_engine": "RuleEngine-v2.0 (Non-AI)",
        "source_count": ioc.source_count,
        "validation_status": ioc.validation_status,
        "false_positive": ioc.false_positive,
        "disclaimer": "Source count elevates triage priority but is not standalone proof of maliciousness. Inspect source references and validation status.",
    }
    return detail


@app.patch("/api/iocs/{ioc_id}")
def update_ioc(
    ioc_id: int,
    payload: IOCUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ioc = db.query(IOC).filter(IOC.id == ioc_id).first()
    if not ioc:
        raise HTTPException(status_code=404, detail="Indicator not found")

    if payload.analyst_notes is not None:
        ioc.analyst_notes = payload.analyst_notes
    if payload.false_positive is not None:
        ioc.false_positive = payload.false_positive
    if payload.tags is not None:
        ioc.tags_json = json.dumps(sorted(set(t.strip() for t in payload.tags if t.strip())))
    if payload.threat_category is not None:
        ioc.threat_category = payload.threat_category.strip()

    config = get_system_config(db)
    raw_sevs = [s.raw_severity for s in ioc.sources]
    score, sev, prio, conf = compute_deterministic_assessment(
        threat_category=ioc.threat_category,
        source_count=ioc.source_count,
        validation_status=ioc.validation_status,
        false_positive=ioc.false_positive,
        last_seen=ioc.last_seen,
        raw_severities=raw_sevs,
        config=config,
    )
    ioc.risk_score = score
    ioc.severity = payload.severity_override or sev
    ioc.priority_level = prio
    ioc.correlation_confidence = conf

    db.add(
        ActivityLog(
            event_type="ANALYST_ACTION",
            status="SUCCESS",
            category="INVESTIGATION",
            actor=current_user.email,
            summary=f"Updated IOC '{ioc.value}' (false_positive={ioc.false_positive}, severity={ioc.severity})",
            details_json=json.dumps({"ioc_id": ioc.id, "value": ioc.value}),
        )
    )
    db.commit()
    db.refresh(ioc)
    return get_ioc_detail(ioc.id, db=db, _user=current_user)


# ─── Feed Management ──────────────────────────────────────────────────────────

@app.get("/api/feeds")
def list_feeds(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    feeds = db.query(Feed).order_by(Feed.id).all()
    return {"items": [_serialize_feed(f) for f in feeds]}


@app.post("/api/feeds", status_code=status.HTTP_201_CREATED)
def add_feed(
    payload: FeedCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = db.query(Feed).filter(Feed.name == payload.name.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="A feed with this name already exists")

    feed = Feed(
        name=payload.name.strip(),
        url=payload.url.strip(),
        format=payload.format,
        category=payload.category.strip(),
        status="IDLE",
        enabled=True,
    )
    db.add(feed)
    db.flush()

    db.add(
        ActivityLog(
            event_type="FEED_IMPORT",
            status="SUCCESS",
            category="FEED_SYNC",
            actor=current_user.email,
            summary=f"Added threat feed source '{feed.name}' ({feed.format})",
            details_json=json.dumps({"feed_id": feed.id, "url": feed.url}),
        )
    )
    db.commit()

    if payload.raw_content:
        report = parse_feed_content(payload.raw_content, feed.format, default_category=feed.category)
        stats = ingest_parsed_feed(db, feed, report, actor=current_user.email)
        db.refresh(feed)
        return {"feed": _serialize_feed(feed), "ingestion": stats}

    db.refresh(feed)
    return {"feed": _serialize_feed(feed), "ingestion": None}


@app.post("/api/feeds/upload")
async def upload_feed_file(
    name: str = Form(...),
    format: str = Form(...),
    category: str = Form("Malware"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    fmt = format.strip().upper()
    if fmt not in {"CSV", "TXT", "JSON", "STIX"}:
        raise HTTPException(status_code=400, detail="Unsupported format. Use CSV, TXT, JSON, or STIX.")

    raw_bytes = await file.read()
    try:
        content = raw_bytes.decode("utf-8", errors="replace")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Unable to decode uploaded file as UTF-8") from exc

    feed = db.query(Feed).filter(Feed.name == name.strip()).first()
    if not feed:
        feed = Feed(
            name=name.strip(),
            url=f"local-upload://{file.filename}",
            format=fmt,
            category=category.strip(),
            status="SYNCING",
            enabled=True,
        )
        db.add(feed)
        db.flush()
    else:
        feed.format = fmt
        feed.category = category.strip()

    try:
        report = parse_feed_content(content, fmt, default_category=category.strip())
    except Exception as exc:
        feed.status = "ERROR"
        feed.error_message = str(exc)
        db.add(
            ActivityLog(
                event_type="FEED_IMPORT",
                status="ERROR",
                category="FEED_SYNC",
                actor=current_user.email,
                summary=f"Failed parsing uploaded feed '{feed.name}': {exc}",
                details_json=json.dumps({"filename": file.filename}),
            )
        )
        db.commit()
        raise HTTPException(status_code=422, detail=f"Parse error: {exc}") from exc

    stats = ingest_parsed_feed(db, feed, report, actor=current_user.email)
    db.refresh(feed)
    return {"feed": _serialize_feed(feed), "ingestion": stats}


def _sync_single_feed(db: Session, feed: Feed, actor: str) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    if feed.url and feed.url.startswith(("http://", "https://")):
        try:
            with httpx.Client(timeout=8.0, follow_redirects=True) as client:
                resp = client.get(feed.url)
                resp.raise_for_status()
            report = parse_feed_content(resp.text, feed.format, default_category=feed.category)
            stats = ingest_parsed_feed(db, feed, report, actor=actor)
            return {"feed_id": feed.id, "name": feed.name, "status": "ACTIVE", **stats}
        except Exception as exc:
            feed.status = "ERROR"
            feed.error_message = str(exc)
            feed.last_sync = now
            db.add(
                ActivityLog(
                    event_type="FEED_SYNC",
                    status="ERROR",
                    category="FEED_SYNC",
                    actor=actor,
                    summary=f"Sync failed for '{feed.name}': {exc}",
                    details_json=json.dumps({"url": feed.url}),
                )
            )
            db.commit()
            return {"feed_id": feed.id, "name": feed.name, "status": "ERROR", "error": str(exc)}

    feed.last_sync = now
    feed.status = "ACTIVE"
    db.add(
        ActivityLog(
            event_type="FEED_SYNC",
            status="SUCCESS",
            category="FEED_SYNC",
            actor=actor,
            summary=f"Verified local feed '{feed.name}' ({feed.indicator_count} indicators)",
            details_json=json.dumps({"feed_id": feed.id}),
        )
    )
    db.commit()
    return {"feed_id": feed.id, "name": feed.name, "status": "ACTIVE", "total_in_feed": feed.indicator_count}


@app.post("/api/feeds/sync-all")
def sync_all_feeds(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    feeds = db.query(Feed).filter(Feed.enabled.is_(True)).all()
    results = [_sync_single_feed(db, f, current_user.email) for f in feeds]
    db.add(
        ActivityLog(
            event_type="FEED_SYNC",
            status="SUCCESS",
            category="FEED_SYNC",
            actor=current_user.email,
            summary=f"Manual Sync-All executed across {len(feeds)} threat feeds",
            details_json=json.dumps({"results": results}),
        )
    )
    db.commit()
    return {"synced_count": len(results), "results": results}


@app.post("/api/feeds/{feed_id}/sync")
def sync_feed(
    feed_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    feed = db.query(Feed).filter(Feed.id == feed_id).first()
    if not feed:
        raise HTTPException(status_code=404, detail="Feed not found")
    res = _sync_single_feed(db, feed, current_user.email)
    db.refresh(feed)
    return {"feed": _serialize_feed(feed), "sync_result": res}


@app.delete("/api/feeds/{feed_id}")
def delete_feed(
    feed_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    feed = db.query(Feed).filter(Feed.id == feed_id).first()
    if not feed:
        raise HTTPException(status_code=404, detail="Feed not found")
    name = feed.name
    db.delete(feed)
    db.flush()
    # Clean up orphan IOCs and re-evaluate remaining source counts
    orphans = db.query(IOC).filter(~IOC.sources.any()).all()
    for orphan in orphans:
        db.delete(orphan)
    db.commit()
    reevaluate_all_iocs(db)
    db.add(
        ActivityLog(
            event_type="FEED_SYNC",
            status="WARNING",
            category="FEED_SYNC",
            actor=current_user.email,
            summary=f"Removed feed '{name}' and recalculated cross-feed correlation",
            details_json=json.dumps({"removed_orphans": len(orphans)}),
        )
    )
    db.commit()
    return {"deleted": True, "name": name}


# ─── IOC Correlation Engine ───────────────────────────────────────────────────

@app.get("/api/correlation")
def get_correlation_view(
    min_sources: Optional[int] = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    config = get_system_config(db)
    effective_min = min_sources if min_sources is not None else 2
    high_min = int(config.get("high_priority_min_sources", 5))
    elevated_min = int(config.get("elevated_priority_min_sources", 3))

    correlated_iocs = (
        db.query(IOC)
        .filter(IOC.source_count >= effective_min)
        .order_by(desc(IOC.source_count), desc(IOC.risk_score))
        .all()
    )

    feeds = db.query(Feed).all()
    source_stats = [
        {
            "feed_name": f.name,
            "total_indicators": f.indicator_count,
            "shared_indicators": sum(
                1 for s in f.sources if s.ioc and s.ioc.source_count >= 2
            ),
            "high_priority_overlap": sum(
                1 for s in f.sources if s.ioc and s.ioc.source_count >= high_min
            ),
            "category": f.category,
        }
        for f in feeds
    ]

    # Build deterministic relationship graph: IOC -> Feed Sources -> Threat Categories
    top_graph_iocs = correlated_iocs[:8]
    ioc_nodes = []
    feed_nodes_map: Dict[str, Dict[str, Any]] = {}
    cat_nodes_map: Dict[str, Dict[str, Any]] = {}
    edges: List[Dict[str, Any]] = []

    for idx, ioc in enumerate(top_graph_iocs):
        ioc_node_id = f"ioc-{ioc.id}"
        ioc_nodes.append({
            "id": ioc_node_id,
            "ioc_id": ioc.id,
            "label": ioc.value,
            "ioc_type": ioc.ioc_type,
            "severity": ioc.severity,
            "source_count": ioc.source_count,
            "priority_level": ioc.priority_level,
            "validation_status": ioc.validation_status,
            "risk_score": ioc.risk_score,
            "order": idx,
        })
        for src in ioc.sources:
            f_node_id = f"feed-{src.feed_id}"
            if f_node_id not in feed_nodes_map:
                feed_nodes_map[f_node_id] = {
                    "id": f_node_id,
                    "label": src.feed_name,
                    "category": src.threat_category,
                }
            edges.append({"from": ioc_node_id, "to": f_node_id, "kind": "ioc_feed"})

            cat_key = src.threat_category or ioc.threat_category
            c_node_id = f"cat-{cat_key.lower().replace(' ', '-')}"
            if c_node_id not in cat_nodes_map:
                cat_nodes_map[c_node_id] = {"id": c_node_id, "label": cat_key}
            edge_fc = {"from": f_node_id, "to": c_node_id, "kind": "feed_category"}
            if edge_fc not in edges:
                edges.append(edge_fc)

    return {
        "thresholds": {
            "high_priority_min_sources": high_min,
            "elevated_priority_min_sources": elevated_min,
            "critical_score_threshold": int(config.get("critical_score_threshold", 82)),
            "high_score_threshold": int(config.get("high_score_threshold", 62)),
            "medium_score_threshold": int(config.get("medium_score_threshold", 38)),
        },
        "summary": {
            "multi_feed_iocs": len(correlated_iocs),
            "high_priority_count": sum(1 for i in correlated_iocs if i.source_count >= high_min),
            "elevated_count": sum(1 for i in correlated_iocs if elevated_min <= i.source_count < high_min),
            "rule_note": f"Deterministic Rule: IOCs appearing in >= {high_min} independent feeds are elevated to High Priority. Source count alone does not prove maliciousness; always inspect validation status and feed provenance.",
        },
        "ranked_iocs": [_serialize_ioc(i) for i in correlated_iocs],
        "source_statistics": source_stats,
        "graph": {
            "ioc_nodes": ioc_nodes,
            "feed_nodes": list(feed_nodes_map.values()),
            "category_nodes": list(cat_nodes_map.values()),
            "edges": edges,
        },
    }


@app.put("/api/correlation/thresholds")
def update_correlation_thresholds(
    payload: ThresholdUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.elevated_priority_min_sources >= payload.high_priority_min_sources:
        raise HTTPException(
            status_code=400,
            detail="elevated_priority_min_sources must be lower than high_priority_min_sources",
        )
    if not (payload.medium_score_threshold < payload.high_score_threshold < payload.critical_score_threshold):
        raise HTTPException(
            status_code=400,
            detail="Score thresholds must satisfy medium < high < critical",
        )

    save_system_config(db, payload.model_dump())
    count = reevaluate_all_iocs(db)
    db.add(
        ActivityLog(
            event_type="CORRELATION_RUN",
            status="SUCCESS",
            category="CORRELATION",
            actor=current_user.email,
            summary=f"Updated deterministic thresholds (High Priority >= {payload.high_priority_min_sources} feeds) and re-scored {count} IOCs",
            details_json=json.dumps(payload.model_dump()),
        )
    )
    db.commit()
    return get_correlation_view(db=db, _user=current_user)


# ─── Blocklist Generator ──────────────────────────────────────────────────────

def _filter_blocklist_iocs(db: Session, payload: BlocklistPreviewRequest) -> List[IOC]:
    query = db.query(IOC)
    if payload.ioc_types:
        query = query.filter(IOC.ioc_type.in_(payload.ioc_types))
    if payload.categories:
        query = query.filter(IOC.threat_category.in_(payload.categories))
    if payload.severities:
        query = query.filter(IOC.severity.in_(payload.severities))
    if payload.exclude_false_positives:
        query = query.filter(IOC.false_positive.is_(False))
    if payload.exclude_invalid:
        query = query.filter(IOC.validation_status == "VALID")
    if payload.feed_names:
        query = query.join(IOC.sources).filter(IOCSource.feed_name.in_(payload.feed_names)).distinct()

    results = query.order_by(desc(IOC.risk_score), desc(IOC.source_count)).all()
    if payload.excluded_ioc_ids:
        excluded_set = set(payload.excluded_ioc_ids)
        results = [r for r in results if r.id not in excluded_set]
    return results


def _format_blocklist_payload(items: List[IOC], fmt: str, name: str) -> str:
    fmt_u = fmt.upper()
    if fmt_u == "JSON":
        return json.dumps(
            {
                "blocklist_name": name,
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "warning": "REVIEW REQUIRED BEFORE PRODUCTION DEPLOYMENT",
                "count": len(items),
                "indicators": [_serialize_ioc(i) for i in items],
            },
            indent=2,
        )
    if fmt_u == "CSV":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["value", "ioc_type", "threat_category", "severity", "risk_score", "source_count", "validation_status"])
        for i in items:
            writer.writerow([i.value, i.ioc_type, i.threat_category, i.severity, i.risk_score, i.source_count, i.validation_status])
        return buf.getvalue()
    # TXT
    header = [
        f"# THREATINTEL Blocklist: {name}",
        f"# Generated: {datetime.now(timezone.utc).isoformat()}",
        "# WARNING: Review indicators before deploying to production firewalls/proxies/EDR.",
        f"# Count: {len(items)}",
        "",
    ]
    return "\n".join(header + [i.value for i in items]) + "\n"


@app.post("/api/blocklists/preview")
def preview_blocklist(
    payload: BlocklistPreviewRequest,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    items = _filter_blocklist_iocs(db, payload)
    return {
        "count": len(items),
        "items": [_serialize_ioc(i) for i in items],
        "preview_txt": _format_blocklist_payload(items, "TXT", "Preview"),
    }


@app.get("/api/blocklists")
def list_blocklists(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    records = db.query(BlocklistRecord).order_by(desc(BlocklistRecord.created_at)).all()
    return {
        "items": [
            {
                "id": r.id,
                "name": r.name,
                "ioc_types": json.loads(r.ioc_types_json or "[]"),
                "categories": json.loads(r.categories_json or "[]"),
                "severities": json.loads(r.severities_json or "[]"),
                "feeds": json.loads(r.feeds_json or "[]"),
                "format": r.format,
                "item_count": r.item_count,
                "created_by": r.created_by,
                "created_at": r.created_at.isoformat(),
            }
            for r in records
        ]
    }


@app.post("/api/blocklists/generate")
def generate_blocklist(
    payload: BlocklistGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    items = _filter_blocklist_iocs(db, payload)
    record = BlocklistRecord(
        name=payload.name.strip(),
        ioc_types_json=json.dumps(payload.ioc_types),
        categories_json=json.dumps(payload.categories),
        severities_json=json.dumps(payload.severities),
        feeds_json=json.dumps(payload.feed_names),
        format=payload.format,
        item_count=len(items),
        excluded_ids_json=json.dumps(payload.excluded_ioc_ids),
        ioc_ids_json=json.dumps([i.id for i in items]),
        created_by=current_user.email,
    )
    db.add(record)
    db.flush()
    db.add(
        ActivityLog(
            event_type="BLOCKLIST_EXPORT",
            status="SUCCESS",
            category="BLOCKLIST",
            actor=current_user.email,
            summary=f"Generated blocklist '{record.name}' ({record.format}, {record.item_count} indicators)",
            details_json=json.dumps({"blocklist_id": record.id, "count": record.item_count}),
        )
    )
    db.commit()
    return {
        "record": {
            "id": record.id,
            "name": record.name,
            "format": record.format,
            "item_count": record.item_count,
            "created_at": record.created_at.isoformat(),
        },
        "content": _format_blocklist_payload(items, payload.format, record.name),
    }


@app.get("/api/blocklists/{blocklist_id}/download")
def download_blocklist(
    blocklist_id: int,
    format: Optional[str] = Query(default=None, pattern="^(TXT|CSV|JSON|txt|csv|json)$"),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    record = db.query(BlocklistRecord).filter(BlocklistRecord.id == blocklist_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Blocklist not found")
    ioc_ids = json.loads(record.ioc_ids_json or "[]")
    items = db.query(IOC).filter(IOC.id.in_(ioc_ids)).all() if ioc_ids else []
    fmt = (format or record.format).upper()
    body = _format_blocklist_payload(items, fmt, record.name)
    media = {"TXT": "text/plain", "CSV": "text/csv", "JSON": "application/json"}[fmt]
    safe_name = record.name.lower().replace(" ", "_")
    return Response(
        content=body,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.{fmt.lower()}"'},
    )


# ─── Reports & Analytics ──────────────────────────────────────────────────────

def _build_report_summary(db: Session, start_date: Optional[str], end_date: Optional[str]) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    start_dt = datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc) if start_date else now - timedelta(days=30)
    end_dt = datetime.fromisoformat(end_date).replace(tzinfo=timezone.utc) + timedelta(days=1) if end_date else now + timedelta(days=1)

    feeds = db.query(Feed).all()
    all_iocs = db.query(IOC).all()
    window_iocs = [
        i for i in all_iocs
        if start_dt <= (i.last_seen.replace(tzinfo=timezone.utc) if i.last_seen.tzinfo is None else i.last_seen) <= end_dt
    ]
    config = get_system_config(db)
    high_min = int(config.get("high_priority_min_sources", 5))
    failures = db.query(ActivityLog).filter(ActivityLog.status == "ERROR").count()
    blocklists = db.query(BlocklistRecord).order_by(desc(BlocklistRecord.created_at)).all()

    type_counts = Counter(i.ioc_type for i in window_iocs)
    high_priority = [
        _serialize_ioc(i)
        for i in sorted(
            [x for x in window_iocs if x.severity in {"CRITICAL", "HIGH"} or x.source_count >= high_min],
            key=lambda x: (x.source_count, x.risk_score),
            reverse=True,
        )
    ]

    return {
        "generated_at": now.isoformat(),
        "start_date": start_dt.strftime("%Y-%m-%d"),
        "end_date": (end_dt - timedelta(days=1)).strftime("%Y-%m-%d"),
        "kpis": {
            "total_feeds_processed": len(feeds),
            "total_indicators_collected": sum(i.occurrence_count for i in window_iocs),
            "total_unique_iocs": len(window_iocs),
            "high_priority_indicators": len(high_priority),
            "cross_feed_correlated": sum(1 for i in window_iocs if i.source_count >= 2),
            "feed_processing_failures": failures,
            "generated_blocklists": len(blocklists),
        },
        "ioc_type_distribution": [{"type": k, "count": v} for k, v in type_counts.items()],
        "high_priority_iocs": high_priority,
        "feed_failures": [
            _serialize_feed(f) for f in feeds if f.status == "ERROR" or f.error_message
        ],
        "generated_blocklists": [
            {
                "id": b.id,
                "name": b.name,
                "format": b.format,
                "item_count": b.item_count,
                "created_at": b.created_at.isoformat(),
            }
            for b in blocklists[:10]
        ],
    }


@app.get("/api/reports/summary")
def get_report_summary(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    return _build_report_summary(db, start_date, end_date)


@app.get("/api/reports/export")
def export_report(
    format: str = Query(default="csv", pattern="^(csv|json|pdf)$"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    summary = _build_report_summary(db, start_date, end_date)
    db.add(
        ActivityLog(
            event_type="REPORT_EXPORT",
            status="SUCCESS",
            category="REPORTING",
            actor=current_user.email,
            summary=f"Exported executive CTI report in {format.upper()} format ({summary['start_date']} to {summary['end_date']})",
            details_json=json.dumps({"format": format.upper()}),
        )
    )
    db.commit()

    if format == "json":
        return Response(
            content=json.dumps(summary, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": 'attachment; filename="threatintel_cti_report.json"'},
        )
    if format == "pdf":
        pdf_bytes = generate_report_pdf(summary)
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": 'attachment; filename="threatintel_cti_report.pdf"'},
        )
    csv_text = generate_report_csv(summary)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="threatintel_cti_report.csv"'},
    )


# ─── Activity Logs & Settings ─────────────────────────────────────────────────

@app.get("/api/logs")
def list_activity_logs(
    search: Optional[str] = None,
    category: Optional[str] = None,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    query = db.query(ActivityLog)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(or_(ActivityLog.summary.ilike(term), ActivityLog.actor.ilike(term), ActivityLog.event_type.ilike(term)))
    if category and category != "ALL":
        query = query.filter(ActivityLog.category == category)
    if status_filter and status_filter != "ALL":
        query = query.filter(ActivityLog.status == status_filter)

    total = query.count()
    items = query.order_by(desc(ActivityLog.timestamp)).offset((page - 1) * page_size).limit(page_size).all()
    return {
        "items": [
            {
                "id": log.id,
                "timestamp": log.timestamp.isoformat(),
                "event_type": log.event_type,
                "status": log.status,
                "category": log.category,
                "actor": log.actor,
                "summary": log.summary,
                "details": json.loads(log.details_json or "{}"),
            }
            for log in items
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    return get_system_config(db)


@app.put("/api/settings")
def update_settings(
    payload: SettingsUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    updated = save_system_config(db, updates)
    reevaluate_all_iocs(db)
    db.add(
        ActivityLog(
            event_type="ANALYST_ACTION",
            status="SUCCESS",
            category="SETTINGS",
            actor=current_user.email,
            summary="Updated deterministic platform settings & re-evaluated IOC scores",
            details_json=json.dumps(updates),
        )
    )
    db.commit()
    return updated


# ─── Optional Production Static Frontend Mount ────────────────────────────────
FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        target = FRONTEND_DIST / full_path
        if target.is_file():
            return FileResponse(target)
        return FileResponse(FRONTEND_DIST / "index.html")

