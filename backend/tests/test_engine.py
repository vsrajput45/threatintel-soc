"""Unit and API tests for ThreatIntel SOC backend (Non-AI)."""

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from database import Base, SessionLocal, engine
from engine.parsers import parse_feed_content
from engine.validators import detect_and_validate_ioc
import main
from main import app
from seed import seed_database


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, include_demo=False)
    finally:
        db.close()
    main._DB_INITIALIZED = True
    with TestClient(app) as c:
        yield c


def _auth_headers(client: TestClient):
    resp = client.post(
        "/api/auth/login",
        json={"email": "analyst@threatintel.sec", "password": "ThreatIntel!2026"},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_deterministic_validators():
    assert detect_and_validate_ioc("198.51.100.45").ioc_type == "IPv4"
    assert detect_and_validate_ioc("192.168.1.5").validation_status == "PRIVATE_IP"
    assert detect_and_validate_ioc("8.8.8.8").validation_status == "WHITELISTED"
    assert detect_and_validate_ioc("2001:db8:85a3::8a2e:370:7334").ioc_type == "IPv6"
    assert detect_and_validate_ioc("hxxps://bad-host[.]invalid/drop.exe").ioc_type == "URL"
    assert detect_and_validate_ioc("44d88612fea8a8f36de82e1278abb02f").ioc_type == "MD5"
    assert detect_and_validate_ioc("3395856ce81f2b7382dee72602f798b642f14140").ioc_type == "SHA1"
    assert detect_and_validate_ioc("275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f").ioc_type == "SHA256"
    assert detect_and_validate_ioc("phish@bad-mail.invalid").ioc_type == "Email"
    assert detect_and_validate_ioc("not_a_valid_ioc_@@@").validation_status == "MALFORMED"


def test_parsers_all_formats():
    txt_rep = parse_feed_content("198.51.100.45,C2,CRITICAL\nbad_line_here\n", "TXT")
    assert len(txt_rep.indicators) == 1
    assert len(txt_rep.failures) == 1

    csv_rep = parse_feed_content("indicator,category,severity\nbad-c2.invalid,C2,HIGH\n", "CSV")
    assert len(csv_rep.indicators) == 1
    assert csv_rep.indicators[0].ioc_type == "Domain"

    json_rep = parse_feed_content(json.dumps([{"indicator": "44d88612fea8a8f36de82e1278abb02f", "category": "Malware"}]), "JSON")
    assert len(json_rep.indicators) == 1
    assert json_rep.indicators[0].ioc_type == "MD5"

    stix_payload = json.dumps({
        "type": "bundle",
        "objects": [
            {"type": "indicator", "pattern": "[ipv4-addr:value = '203.0.113.10']", "labels": ["Ransomware"], "confidence": 90}
        ],
    })
    stix_rep = parse_feed_content(stix_payload, "STIX")
    assert len(stix_rep.indicators) == 1
    assert stix_rep.indicators[0].value == "203.0.113.10"


def test_api_empty_state_ingestion_correlation_blocklist_and_pdf(client: TestClient):
    headers = _auth_headers(client)

    # Starts clean with empty feed/IOC counts
    dash_empty = client.get("/api/dashboard/summary?days=14", headers=headers)
    assert dash_empty.status_code == 200
    assert dash_empty.json()["kpis"]["total_feeds_connected"] == 0
    assert dash_empty.json()["kpis"]["unique_indicators"] == 0

    # Ingest 5 feeds containing an overlapping SHA256 indicator
    test_sha256 = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f"
    for idx in range(1, 6):
        resp = client.post(
            "/api/feeds",
            headers=headers,
            json={
                "name": f"Test Feed {idx}",
                "url": f"https://feed-{idx}.invalid/list.csv",
                "format": "CSV",
                "category": "C2",
                "raw_content": f"indicator,category,severity\n{test_sha256},C2,CRITICAL\n",
            },
        )
        assert resp.status_code == 201

    dash = client.get("/api/dashboard/summary?days=14", headers=headers)
    assert dash.status_code == 200
    data = dash.json()
    assert data["kpis"]["total_feeds_connected"] == 5
    assert data["kpis"]["unique_indicators"] == 1

    corr = client.get("/api/correlation", headers=headers)
    assert corr.status_code == 200
    corr_data = corr.json()
    assert corr_data["summary"]["high_priority_count"] == 1
    assert len(corr_data["graph"]["ioc_nodes"]) == 1

    bl = client.post(
        "/api/blocklists/generate",
        headers=headers,
        json={"name": "Test Hash Blocklist", "ioc_types": ["SHA256"], "severities": ["CRITICAL"], "format": "TXT"},
    )
    assert bl.status_code == 200
    assert test_sha256 in bl.json()["content"]

    pdf_resp = client.get("/api/reports/export?format=pdf", headers=headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.content[:4] == b"%PDF"


def test_seeded_demo_dashboard_state():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, include_demo=True)
    finally:
        db.close()
    main._DB_INITIALIZED = True

    with TestClient(app) as c:
        headers = _auth_headers(c)

        health = c.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "OPERATIONAL"
        assert health.json()["total_feeds"] == 5

        dash = c.get("/api/dashboard/summary?days=14", headers=headers)
        assert dash.status_code == 200
        kpis = dash.json()["kpis"]
        assert kpis["total_feeds_connected"] == 5
        assert kpis["unique_indicators"] >= 15
        assert kpis["high_priority_correlated"] >= 2
        assert kpis["repeated_indicators"] >= 6

        corr = c.get("/api/correlation", headers=headers)
        assert corr.status_code == 200
        assert corr.json()["summary"]["high_priority_count"] >= 2
        assert len(corr.json()["graph"]["ioc_nodes"]) >= 5

        bl = c.get("/api/blocklists", headers=headers)
        assert bl.status_code == 200
        assert len(bl.json()["items"]) == 1

        logs = c.get("/api/logs", headers=headers)
        assert logs.status_code == 200
        assert logs.json()["total"] >= 5
