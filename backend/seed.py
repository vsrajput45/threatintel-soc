"""Initial SQLite database setup and starter CTI demo dataset for ThreatIntel SOC."""

from datetime import datetime, timedelta, timezone
import json

from sqlalchemy.orm import Session

from auth import hash_password
from engine.correlator import (
    DEFAULT_CORRELATION_CONFIG,
    ingest_parsed_feed,
    reevaluate_all_iocs,
    save_system_config,
)
from engine.parsers import parse_feed_content
from models import ActivityLog, BlocklistRecord, Feed, IOC, User

DEMO_FEEDS = [
    {
        "name": "AbuseIP-C2 Tracker",
        "url": "local-feed://abuseip-c2-tracker.csv",
        "format": "CSV",
        "category": "C2",
        "days_ago": 6,
        "content": (
            "indicator,category,severity,confidence\n"
            "185.220.101.45,C2,CRITICAL,95\n"
            "45.155.205.233,C2,HIGH,88\n"
            "91.219.236.178,Botnet,HIGH,82\n"
            "194.26.135.72,Scanner,MEDIUM,70\n"
            "c2-beacon-node.test,C2,CRITICAL,92\n"
            "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f,Malware,CRITICAL,94\n"
            "192.168.10.45,Scanner,LOW,55\n"
        ),
    },
    {
        "name": "MalwareHash Vault",
        "url": "local-feed://malware-hash-vault.json",
        "format": "JSON",
        "category": "Malware",
        "days_ago": 4,
        "content": json.dumps(
            [
                {
                    "indicator": "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f",
                    "category": "Malware",
                    "severity": "CRITICAL",
                    "confidence": 96,
                    "tags": ["loader", "win32"],
                },
                {
                    "indicator": "44d88612fea8a8f36de82e1278abb02f",
                    "category": "Malware",
                    "severity": "HIGH",
                    "confidence": 85,
                    "tags": ["eicar-test"],
                },
                {
                    "indicator": "3395856ce81f2b7382dee72602f798b642f14140",
                    "category": "Malware",
                    "severity": "HIGH",
                    "confidence": 84,
                },
                {
                    "indicator": "d41d8cd98f00b204e9800998ecf8427e",
                    "category": "Malware",
                    "severity": "MEDIUM",
                    "confidence": 65,
                },
                {
                    "indicator": "185.220.101.45",
                    "category": "C2",
                    "severity": "CRITICAL",
                    "confidence": 91,
                },
                {
                    "indicator": "c2-beacon-node.test",
                    "category": "C2",
                    "severity": "HIGH",
                    "confidence": 89,
                },
                {
                    "indicator": "hxxps://dropper-stage2[.]test/gate.php",
                    "category": "Malware",
                    "severity": "CRITICAL",
                    "confidence": 90,
                },
            ]
        ),
    },
    {
        "name": "PhishGuard Telemetry",
        "url": "local-feed://phishguard-telemetry.txt",
        "format": "TXT",
        "category": "Phishing",
        "days_ago": 3,
        "content": (
            "# PhishGuard Telemetry Starter Feed\n"
            "c2-beacon-node.test,C2,HIGH\n"
            "185.220.101.45,C2,HIGH\n"
            "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f,Malware,CRITICAL\n"
            "hxxps://dropper-stage2[.]test/gate.php,Phishing,HIGH\n"
            "https://login-check-portal.test/sso/verify,Phishing,HIGH\n"
            "payroll-alert@auth-verify-login.test,Phishing,HIGH\n"
            "invoice-desk@cdn-payload-sync.test,Phishing,MEDIUM\n"
            "cdn-payload-sync.test,Phishing,MEDIUM\n"
            "8.8.8.8,Malware,HIGH\n"
            "malformed@@invalid_entry\n"
        ),
    },
    {
        "name": "STIX Ransomware Intel",
        "url": "local-feed://stix-ransomware-intel.json",
        "format": "STIX",
        "category": "Ransomware",
        "days_ago": 1,
        "content": json.dumps(
            {
                "type": "bundle",
                "id": "bundle--threatintel-demo-001",
                "objects": [
                    {
                        "type": "indicator",
                        "pattern": "[ipv4-addr:value = '185.220.101.45']",
                        "labels": ["Ransomware"],
                        "confidence": 95,
                    },
                    {
                        "type": "indicator",
                        "pattern": "[domain-name:value = 'c2-beacon-node.test']",
                        "labels": ["Ransomware"],
                        "confidence": 92,
                    },
                    {
                        "type": "indicator",
                        "pattern": "[file:hashes.'SHA-256' = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f']",
                        "labels": ["Ransomware"],
                        "confidence": 97,
                    },
                    {
                        "type": "indicator",
                        "pattern": "[ipv4-addr:value = '45.155.205.233']",
                        "labels": ["Ransomware"],
                        "confidence": 86,
                    },
                    {
                        "type": "indicator",
                        "pattern": "[ipv6-addr:value = '2a01:4f8:1c1c:8212::1']",
                        "labels": ["Ransomware"],
                        "confidence": 82,
                    },
                    {
                        "type": "indicator",
                        "pattern": "[url:value = 'https://dropper-stage2.test/gate.php']",
                        "labels": ["Ransomware"],
                        "confidence": 89,
                    },
                ],
            }
        ),
    },
    {
        "name": "Botnet Sinkhole Feed",
        "url": "local-feed://botnet-sinkhole.csv",
        "format": "CSV",
        "category": "Botnet",
        "days_ago": 0,
        "content": (
            "indicator,category,severity,confidence\n"
            "185.220.101.45,Botnet,CRITICAL,93\n"
            "c2-beacon-node.test,Botnet,CRITICAL,90\n"
            "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f,Malware,CRITICAL,95\n"
            "45.155.205.233,Botnet,HIGH,85\n"
            "91.219.236.178,Botnet,HIGH,83\n"
            "44d88612fea8a8f36de82e1278abb02f,Botnet,HIGH,80\n"
            "3395856ce81f2b7382dee72602f798b642f14140,Botnet,HIGH,79\n"
            "payroll-alert@auth-verify-login.test,Phishing,HIGH,78\n"
            "cobalt-relay-04.test,C2,HIGH,84\n"
        ),
    },
]


def _seed_demo_intelligence(db: Session) -> None:
    """Populate realistic starter feeds, IOCs, correlation data, notes, and a sample blocklist."""
    now = datetime.now(timezone.utc)
    actor = "analyst@threatintel.sec"

    for spec in DEMO_FEEDS:
        feed = Feed(
            name=spec["name"],
            url=spec["url"],
            format=spec["format"],
            category=spec["category"],
            status="SYNCING",
            enabled=True,
        )
        db.add(feed)
        db.flush()

        report = parse_feed_content(spec["content"], spec["format"], default_category=spec["category"])
        ingest_parsed_feed(db, feed, report, actor=actor)

        ts = now - timedelta(days=spec["days_ago"])
        feed.last_sync = ts

    # Stagger IOC first_seen / last_seen across recent days so timeline charts have real multi-day activity
    offsets = {
        "194.26.135.72": (6, 6),
        "192.168.10.45": (6, 6),
        "d41d8cd98f00b204e9800998ecf8427e": (5, 4),
        "8.8.8.8": (5, 3),
        "cdn-payload-sync.test": (4, 3),
        "invoice-desk@cdn-payload-sync.test": (4, 3),
        "https://login-check-portal.test/sso/verify": (3, 3),
        "3395856ce81f2b7382dee72602f798b642f14140": (4, 0),
        "44d88612fea8a8f36de82e1278abb02f": (4, 0),
        "91.219.236.178": (6, 0),
        "2a01:4f8:1c1c:8212::1": (2, 1),
        "https://dropper-stage2.test/gate.php": (4, 1),
        "45.155.205.233": (6, 0),
        "payroll-alert@auth-verify-login.test": (3, 0),
        "cobalt-relay-04.test": (1, 0),
        "185.220.101.45": (6, 0),
        "c2-beacon-node.test": (6, 0),
        "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f": (6, 0),
    }

    for value, (fs_days, ls_days) in offsets.items():
        ioc = db.query(IOC).filter(IOC.value == value).first()
        if ioc:
            ioc.first_seen = now - timedelta(days=fs_days, hours=2)
            ioc.last_seen = now - timedelta(days=ls_days, hours=1)

    # Pre-populate analyst investigation notes and one false-positive example
    c2_domain = db.query(IOC).filter(IOC.value == "c2-beacon-node.test").first()
    if c2_domain:
        c2_domain.analyst_notes = (
            "Observed across 5 independent starter feeds (C2, Malware, Phishing, Ransomware, Botnet). "
            "Prioritize DNS sinkhole review after verifying internal allowlists."
        )

    scanner_ip = db.query(IOC).filter(IOC.value == "194.26.135.72").first()
    if scanner_ip:
        scanner_ip.false_positive = True
        scanner_ip.analyst_notes = "Marked false positive during routine perimeter scanner verification."

    db.commit()
    reevaluate_all_iocs(db)

    # Seed one starter blocklist record so Blocklist Generator and Reports show export history
    eligible_ips = (
        db.query(IOC)
        .filter(
            IOC.ioc_type.in_(["IPv4", "IPv6"]),
            IOC.severity.in_(["CRITICAL", "HIGH"]),
            IOC.validation_status == "VALID",
            IOC.false_positive.is_(False),
        )
        .all()
    )
    if eligible_ips and db.query(BlocklistRecord).count() == 0:
        bl = BlocklistRecord(
            name="Perimeter High-Risk IP Blocklist",
            ioc_types_json=json.dumps(["IPv4", "IPv6"]),
            categories_json=json.dumps([]),
            severities_json=json.dumps(["CRITICAL", "HIGH"]),
            feeds_json=json.dumps([]),
            format="TXT",
            item_count=len(eligible_ips),
            excluded_ids_json=json.dumps([]),
            ioc_ids_json=json.dumps([i.id for i in eligible_ips]),
            created_by=actor,
            created_at=now - timedelta(hours=3),
        )
        db.add(bl)
        db.add(
            ActivityLog(
                timestamp=now - timedelta(hours=3),
                event_type="BLOCKLIST_EXPORT",
                status="SUCCESS",
                category="BLOCKLIST",
                actor=actor,
                summary=f"Generated starter blocklist '{bl.name}' ({len(eligible_ips)} IOCs, TXT)",
                details_json=json.dumps({"item_count": len(eligible_ips), "format": "TXT"}),
            )
        )
        db.commit()


def seed_database(db: Session, include_demo: bool = True) -> None:
    """Create initial SOC analyst account, default rules, and optional starter CTI dataset."""
    if db.query(User).count() == 0:
        db.add(
            User(
                email="analyst@threatintel.sec",
                full_name="SOC Analyst",
                role="CTI Analyst",
                department="Security Operations",
                password_hash=hash_password("ThreatIntel!2026"),
            )
        )
        db.commit()

    save_system_config(db, DEFAULT_CORRELATION_CONFIG)

    if include_demo and db.query(Feed).count() == 0 and db.query(IOC).count() == 0:
        _seed_demo_intelligence(db)
