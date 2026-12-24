"""Deterministic multi-format threat feed parsers (CSV, TXT, JSON, STIX 2.x)."""

import csv
import io
import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from engine.validators import ValidationResult, detect_and_validate_ioc

STIX_VALUE_RE = re.compile(
    r"\[\s*([a-z0-9\-_.:']+)\s*=\s*'([^']+)'\s*\]",
    re.IGNORECASE,
)


@dataclass
class ParsedIndicator:
    value: str
    ioc_type: str
    validation_status: str
    validation_reason: str
    threat_category: str
    raw_severity: Optional[str] = None
    raw_confidence: int = 70
    reference_url: Optional[str] = None
    tags: List[str] = field(default_factory=list)
    evidence: Dict[str, Any] = field(default_factory=dict)


@dataclass
class ParseReport:
    indicators: List[ParsedIndicator] = field(default_factory=list)
    failures: List[Dict[str, str]] = field(default_factory=list)


def _normalize_severity(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    val = str(raw).strip().upper()
    mapping = {
        "CRIT": "CRITICAL",
        "CRITICAL": "CRITICAL",
        "HIGH": "HIGH",
        "MED": "MEDIUM",
        "MEDIUM": "MEDIUM",
        "LOW": "LOW",
        "INFO": "INFO",
        "INFORMATIONAL": "INFO",
    }
    return mapping.get(val)


def _build_indicator(
    raw_value: str,
    default_category: str,
    declared_type: Optional[str] = None,
    raw_severity: Optional[str] = None,
    raw_confidence: int = 70,
    reference_url: Optional[str] = None,
    tags: Optional[List[str]] = None,
    evidence: Optional[Dict[str, Any]] = None,
) -> Tuple[Optional[ParsedIndicator], Optional[Dict[str, str]]]:
    res: ValidationResult = detect_and_validate_ioc(raw_value, declared_type=declared_type)
    if res.validation_status == "MALFORMED" or not res.ioc_type:
        return None, {"raw": str(raw_value)[:200], "reason": res.reason}
    return (
        ParsedIndicator(
            value=res.normalized_value,
            ioc_type=res.ioc_type,
            validation_status=res.validation_status,
            validation_reason=res.reason,
            threat_category=default_category or "Suspicious Activity",
            raw_severity=_normalize_severity(raw_severity),
            raw_confidence=max(10, min(100, int(raw_confidence))),
            reference_url=reference_url,
            tags=tags or [],
            evidence=evidence or {},
        ),
        None,
    )


def parse_txt_feed(content: str, default_category: str = "Malware") -> ParseReport:
    report = ParseReport()
    for line_no, raw_line in enumerate(content.splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#") or line.startswith(";"):
            continue
        # Handle inline comments or CSV-like pair inside txt
        clean_part = line.split("#", 1)[0].strip()
        parts = [p.strip() for p in clean_part.split(",") if p.strip()]
        raw_val = parts[0] if parts else clean_part
        cat = parts[1] if len(parts) > 1 else default_category
        sev = parts[2] if len(parts) > 2 else None
        parsed, failure = _build_indicator(
            raw_val,
            default_category=cat,
            raw_severity=sev,
            evidence={"line": line_no, "parser": "TXT"},
        )
        if parsed:
            report.indicators.append(parsed)
        elif failure:
            failure["line"] = str(line_no)
            report.failures.append(failure)
    return report


def parse_csv_feed(content: str, default_category: str = "Malware") -> ParseReport:
    report = ParseReport()
    lines = [ln for ln in content.splitlines() if ln.strip() and not ln.strip().startswith("#")]
    if not lines:
        return report

    first_line_lower = lines[0].lower()
    has_header = any(
        k in first_line_lower
        for k in ("indicator", "ioc", "value", "ip", "domain", "url", "hash", "email", "type", "category")
    )
    if has_header:
        reader = csv.DictReader(io.StringIO("\n".join(lines)))
        for idx, row in enumerate(reader, start=2):
            norm_row = {str(k).strip().lower(): (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k}
            raw_val = (
                norm_row.get("indicator")
                or norm_row.get("ioc")
                or norm_row.get("value")
                or norm_row.get("ip")
                or norm_row.get("domain")
                or norm_row.get("url")
                or norm_row.get("hash")
                or norm_row.get("email")
                or ""
            )
            cat = norm_row.get("category") or norm_row.get("threat_category") or norm_row.get("threat_type") or default_category
            sev = norm_row.get("severity")
            conf_raw = norm_row.get("confidence") or "75"
            try:
                conf = int(float(conf_raw))
            except ValueError:
                conf = 75
            ref = norm_row.get("reference") or norm_row.get("reference_url")
            tags = [t.strip() for t in (norm_row.get("tags") or "").split("|") if t.strip()]
            parsed, failure = _build_indicator(
                raw_val,
                default_category=cat,
                declared_type=norm_row.get("type") or norm_row.get("ioc_type"),
                raw_severity=sev,
                raw_confidence=conf,
                reference_url=ref,
                tags=tags,
                evidence={"row": idx, "parser": "CSV"},
            )
            if parsed:
                report.indicators.append(parsed)
            elif failure:
                failure["line"] = str(idx)
                report.failures.append(failure)
    else:
        csv_reader = csv.reader(io.StringIO("\n".join(lines)))
        for idx, row in enumerate(csv_reader, start=1):
            if not row:
                continue
            raw_val = row[0].strip()
            cat = row[1].strip() if len(row) > 1 and row[1].strip() else default_category
            sev = row[2].strip() if len(row) > 2 and row[2].strip() else None
            parsed, failure = _build_indicator(
                raw_val,
                default_category=cat,
                raw_severity=sev,
                evidence={"row": idx, "parser": "CSV"},
            )
            if parsed:
                report.indicators.append(parsed)
            elif failure:
                failure["line"] = str(idx)
                report.failures.append(failure)
    return report


def parse_json_feed(content: str, default_category: str = "Malware") -> ParseReport:
    report = ParseReport()
    data = json.loads(content)
    items: List[Any]
    if isinstance(data, list):
        items = data
    elif isinstance(data, dict):
        items = data.get("indicators") or data.get("data") or data.get("iocs") or data.get("objects") or []
    else:
        report.failures.append({"raw": str(data)[:120], "reason": "Unsupported JSON root structure"})
        return report

    for idx, item in enumerate(items, start=1):
        if isinstance(item, str):
            parsed, failure = _build_indicator(item, default_category=default_category, evidence={"index": idx, "parser": "JSON"})
        elif isinstance(item, dict):
            raw_val = (
                item.get("indicator")
                or item.get("ioc")
                or item.get("value")
                or item.get("ip")
                or item.get("domain")
                or item.get("url")
                or item.get("hash")
                or ""
            )
            cat = item.get("category") or item.get("threat_category") or item.get("threat_type") or default_category
            sev = item.get("severity")
            conf = item.get("confidence", 75)
            try:
                conf_int = int(conf)
            except (TypeError, ValueError):
                conf_int = 75
            tags = item.get("tags") if isinstance(item.get("tags"), list) else []
            ref = item.get("reference") or item.get("reference_url")
            parsed, failure = _build_indicator(
                str(raw_val),
                default_category=str(cat),
                declared_type=item.get("type") or item.get("ioc_type"),
                raw_severity=sev,
                raw_confidence=conf_int,
                reference_url=ref,
                tags=[str(t) for t in tags],
                evidence={"index": idx, "parser": "JSON"},
            )
        else:
            parsed, failure = None, {"raw": str(item)[:120], "reason": "Unsupported JSON entry type"}

        if parsed:
            report.indicators.append(parsed)
        elif failure:
            failure["line"] = str(idx)
            report.failures.append(failure)
    return report


def parse_stix_feed(content: str, default_category: str = "Malware") -> ParseReport:
    report = ParseReport()
    bundle = json.loads(content)
    objects = bundle.get("objects", []) if isinstance(bundle, dict) else (bundle if isinstance(bundle, list) else [])

    for idx, obj in enumerate(objects, start=1):
        if not isinstance(obj, dict) or obj.get("type") != "indicator":
            continue
        pattern = obj.get("pattern", "")
        labels = obj.get("labels") or obj.get("indicator_types") or []
        cat = labels[0] if labels else default_category
        conf = obj.get("confidence", 75)
        try:
            conf_int = int(conf)
        except (TypeError, ValueError):
            conf_int = 75

        ext_refs = obj.get("external_references") or []
        ref_url = ext_refs[0].get("url") if ext_refs and isinstance(ext_refs[0], dict) else None

        matches = STIX_VALUE_RE.findall(pattern)
        if not matches:
            report.failures.append({"raw": pattern[:160], "reason": "No recognizable STIX 2.x observable pattern"})
            continue

        for obs_path, obs_val in matches:
            declared_type = None
            obs_l = obs_path.lower()
            if "ipv4" in obs_l:
                declared_type = "IPv4"
            elif "ipv6" in obs_l:
                declared_type = "IPv6"
            elif "domain" in obs_l:
                declared_type = "Domain"
            elif "url" in obs_l:
                declared_type = "URL"
            elif "email" in obs_l:
                declared_type = "Email"
            elif "sha-256" in obs_l:
                declared_type = "SHA256"
            elif "sha-1" in obs_l:
                declared_type = "SHA1"
            elif "md5" in obs_l:
                declared_type = "MD5"

            parsed, failure = _build_indicator(
                obs_val,
                default_category=str(cat),
                declared_type=declared_type,
                raw_confidence=conf_int,
                reference_url=ref_url,
                tags=[str(x) for x in labels],
                evidence={
                    "stix_id": obj.get("id"),
                    "pattern_type": obj.get("pattern_type", "stix"),
                    "valid_from": obj.get("valid_from"),
                    "parser": "STIX",
                },
            )
            if parsed:
                report.indicators.append(parsed)
            elif failure:
                failure["line"] = str(idx)
                report.failures.append(failure)
    return report


def parse_feed_content(content: str, fmt: str, default_category: str = "Malware") -> ParseReport:
    """Dispatch content to the appropriate deterministic parser."""
    normalized_fmt = (fmt or "TXT").strip().upper()
    if normalized_fmt == "CSV":
        return parse_csv_feed(content, default_category=default_category)
    if normalized_fmt == "JSON":
        return parse_json_feed(content, default_category=default_category)
    if normalized_fmt == "STIX":
        return parse_stix_feed(content, default_category=default_category)
    return parse_txt_feed(content, default_category=default_category)
