"""Deterministic rule-based risk scoring, correlation, and ingestion logic (Non-AI)."""

import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from engine.parsers import ParseReport
from models import ActivityLog, Feed, IOC, IOCSource, SystemSetting

DEFAULT_CORRELATION_CONFIG: Dict[str, Any] = {
    "high_priority_min_sources": 5,
    "elevated_priority_min_sources": 3,
    "critical_score_threshold": 82,
    "high_score_threshold": 62,
    "medium_score_threshold": 38,
    "auto_exclude_whitelisted": True,
    "allow_private_ips": False,
    "org_name": "THREATINTEL SOC",
}

CATEGORY_BASE_WEIGHTS: Dict[str, int] = {
    "ransomware": 48,
    "c2": 46,
    "command & control": 46,
    "cobaltstrike": 46,
    "apt": 45,
    "botnet": 40,
    "malware": 38,
    "phishing": 34,
    "exploit": 40,
    "credential harvesting": 35,
    "scanner": 22,
    "bruteforce": 26,
    "spam": 16,
    "suspicious activity": 25,
}


def get_system_config(db: Session) -> Dict[str, Any]:
    """Load deterministic thresholds and platform settings from SQLite."""
    config = dict(DEFAULT_CORRELATION_CONFIG)
    rows = db.query(SystemSetting).all()
    for row in rows:
        try:
            config[row.key] = json.loads(row.value_json)
        except json.JSONDecodeError:
            pass
    return config


def save_system_config(db: Session, updates: Dict[str, Any]) -> Dict[str, Any]:
    """Persist settings updates and return full resolved config."""
    for k, v in updates.items():
        if k not in DEFAULT_CORRELATION_CONFIG:
            continue
        existing = db.query(SystemSetting).filter(SystemSetting.key == k).first()
        serialized = json.dumps(v)
        if existing:
            existing.value_json = serialized
        else:
            db.add(SystemSetting(key=k, value_json=serialized))
    db.commit()
    return get_system_config(db)


def compute_deterministic_assessment(
    threat_category: str,
    source_count: int,
    validation_status: str,
    false_positive: bool,
    last_seen: datetime,
    raw_severities: List[Optional[str]],
    config: Dict[str, Any],
) -> Tuple[int, str, str, str]:
    """
    Compute (risk_score, severity, priority_level, correlation_confidence) using pure rules.
    Note: source_count contributes to prioritization weight, never as sole proof of maliciousness.
    """
    if false_positive or validation_status == "WHITELISTED":
        return 8, "INFO", "STANDARD", "Allowlisted / False Positive"

    if validation_status == "PRIVATE_IP":
        return 15, "LOW", "STANDARD", "Non-Routable Internal Scope"

    cat_key = (threat_category or "suspicious activity").strip().lower()
    base = 28
    for key, weight in CATEGORY_BASE_WEIGHTS.items():
        if key in cat_key:
            base = weight
            break

    # Cross-feed corroboration bonus (capped at 36 points)
    source_bonus = min(max(source_count, 1) * 7, 36)

    # Recency rule
    now = datetime.now(timezone.utc)
    ls = last_seen if last_seen.tzinfo else last_seen.replace(tzinfo=timezone.utc)
    age = now - ls
    recency_bonus = 10 if age <= timedelta(hours=24) else (6 if age <= timedelta(days=7) else 2)

    # Explicit source severity alignment rule
    sev_bonus = 0
    if any(s == "CRITICAL" for s in raw_severities):
        sev_bonus = 12
    elif any(s == "HIGH" for s in raw_severities):
        sev_bonus = 7

    score = max(0, min(100, base + source_bonus + recency_bonus + sev_bonus))

    if score >= int(config.get("critical_score_threshold", 82)):
        severity = "CRITICAL"
    elif score >= int(config.get("high_score_threshold", 62)):
        severity = "HIGH"
    elif score >= int(config.get("medium_score_threshold", 38)):
        severity = "MEDIUM"
    else:
        severity = "LOW"

    high_min = int(config.get("high_priority_min_sources", 5))
    elevated_min = int(config.get("elevated_priority_min_sources", 3))

    if source_count >= high_min:
        priority_level = "HIGH_PRIORITY"
        correlation_confidence = f"Multi-Source Consensus ({source_count} feeds)"
    elif source_count >= elevated_min:
        priority_level = "ELEVATED"
        correlation_confidence = f"Cross-Feed Corroborated ({source_count} feeds)"
    elif source_count == 2:
        priority_level = "STANDARD"
        correlation_confidence = "Dual-Source Overlap (2 feeds)"
    else:
        priority_level = "STANDARD"
        correlation_confidence = "Single-Source Observation"

    return score, severity, priority_level, correlation_confidence


def reevaluate_all_iocs(db: Session) -> int:
    """Re-run deterministic scoring and correlation classification across all IOCs."""
    config = get_system_config(db)
    iocs = db.query(IOC).all()
    updated = 0
    for ioc in iocs:
        sources = db.query(IOCSource).filter(IOCSource.ioc_id == ioc.id).all()
        ioc.source_count = max(len(sources), 1)
        raw_sevs = [s.raw_severity for s in sources]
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
        ioc.severity = sev
        ioc.priority_level = prio
        ioc.correlation_confidence = conf
        updated += 1
    db.commit()
    return updated


def ingest_parsed_feed(
    db: Session,
    feed: Feed,
    report: ParseReport,
    actor: str = "SYSTEM",
) -> Dict[str, int]:
    """Persist parsed indicators into SQLite, deduplicate, link feed attribution, and score deterministically."""
    config = get_system_config(db)
    now = datetime.now(timezone.utc)
    created_count = 0
    updated_count = 0

    for item in report.indicators:
        ioc = db.query(IOC).filter(IOC.value == item.value).first()
        if ioc is None:
            ioc = IOC(
                value=item.value,
                ioc_type=item.ioc_type,
                threat_category=item.threat_category or feed.category,
                validation_status=item.validation_status,
                first_seen=now,
                last_seen=now,
                source_count=1,
                occurrence_count=1,
                tags_json=json.dumps(sorted(set(item.tags))),
                metadata_json=json.dumps(
                    {
                        "validation_reason": item.validation_reason,
                        "ingested_format": feed.format,
                    }
                ),
            )
            db.add(ioc)
            db.flush()
            created_count += 1
        else:
            ioc.last_seen = now
            ioc.occurrence_count += 1
            existing_tags = set(json.loads(ioc.tags_json or "[]"))
            existing_tags.update(item.tags)
            ioc.tags_json = json.dumps(sorted(existing_tags))
            updated_count += 1

        src = (
            db.query(IOCSource)
            .filter(IOCSource.ioc_id == ioc.id, IOCSource.feed_id == feed.id)
            .first()
        )
        if src is None:
            src = IOCSource(
                ioc_id=ioc.id,
                feed_id=feed.id,
                feed_name=feed.name,
                threat_category=item.threat_category or feed.category,
                raw_severity=item.raw_severity,
                raw_confidence=item.raw_confidence,
                first_seen_in_feed=now,
                last_seen_in_feed=now,
                reference_url=item.reference_url or feed.url,
                evidence_json=json.dumps(item.evidence),
            )
            db.add(src)
            db.flush()
        else:
            src.last_seen_in_feed = now
            if item.raw_severity:
                src.raw_severity = item.raw_severity
            src.evidence_json = json.dumps(item.evidence)

        all_sources = db.query(IOCSource).filter(IOCSource.ioc_id == ioc.id).all()
        ioc.source_count = len(all_sources)
        score, sev, prio, conf = compute_deterministic_assessment(
            threat_category=ioc.threat_category,
            source_count=ioc.source_count,
            validation_status=ioc.validation_status,
            false_positive=ioc.false_positive,
            last_seen=ioc.last_seen,
            raw_severities=[s.raw_severity for s in all_sources],
            config=config,
        )
        ioc.risk_score = score
        ioc.severity = sev
        ioc.priority_level = prio
        ioc.correlation_confidence = conf

    feed.last_sync = now
    feed.indicator_count = db.query(IOCSource).filter(IOCSource.feed_id == feed.id).count()
    feed.status = "ACTIVE"
    feed.error_message = (
        f"{len(report.failures)} malformed lines skipped" if report.failures else None
    )

    db.add(
        ActivityLog(
            timestamp=now,
            event_type="IOC_EXTRACTION",
            status="WARNING" if report.failures else "SUCCESS",
            category="FEED_SYNC",
            actor=actor,
            summary=f"Processed feed '{feed.name}': {created_count} new, {updated_count} updated, {len(report.failures)} rejected",
            details_json=json.dumps(
                {
                    "feed_id": feed.id,
                    "format": feed.format,
                    "created": created_count,
                    "updated": updated_count,
                    "rejected": len(report.failures),
                    "rejected_entries": report.failures[:5],
                }
            ),
        )
    )
    if report.failures:
        db.add(
            ActivityLog(
                timestamp=now,
                event_type="VALIDATION_FAILURE",
                status="WARNING",
                category="VALIDATION",
                actor=actor,
                summary=f"{len(report.failures)} indicator(s) failed deterministic format validation in '{feed.name}'",
                details_json=json.dumps({"failures": report.failures[:10]}),
            )
        )

    db.commit()
    return {
        "created": created_count,
        "updated": updated_count,
        "rejected": len(report.failures),
        "total_in_feed": feed.indicator_count,
    }
