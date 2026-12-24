"""SQLAlchemy ORM models for the THREATINTEL CTI Aggregator."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    role = Column(String(64), nullable=False, default="Senior CTI Analyst")
    department = Column(String(120), nullable=False, default="Security Operations Center")
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Feed(Base):
    __tablename__ = "feeds"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), unique=True, nullable=False, index=True)
    url = Column(String(512), nullable=True)
    format = Column(String(16), nullable=False, default="CSV")  # CSV, TXT, JSON, STIX
    category = Column(String(64), nullable=False, default="Malware")
    status = Column(String(24), nullable=False, default="ACTIVE")  # ACTIVE, SYNCING, ERROR, IDLE
    last_sync = Column(DateTime(timezone=True), nullable=True)
    indicator_count = Column(Integer, nullable=False, default=0)
    error_message = Column(Text, nullable=True)
    enabled = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    sources = relationship("IOCSource", back_populates="feed", cascade="all, delete-orphan")


class IOC(Base):
    __tablename__ = "iocs"

    id = Column(Integer, primary_key=True, index=True)
    value = Column(String(512), unique=True, nullable=False, index=True)
    ioc_type = Column(String(24), nullable=False, index=True)  # IPv4, IPv6, Domain, URL, MD5, SHA1, SHA256, Email
    threat_category = Column(String(64), nullable=False, default="Suspicious Activity", index=True)
    severity = Column(String(16), nullable=False, default="MEDIUM", index=True)  # CRITICAL, HIGH, MEDIUM, LOW, INFO
    risk_score = Column(Integer, nullable=False, default=50)
    priority_level = Column(String(32), nullable=False, default="STANDARD")  # HIGH_PRIORITY, ELEVATED, STANDARD
    correlation_confidence = Column(String(48), nullable=False, default="Single-Source")
    validation_status = Column(String(24), nullable=False, default="VALID", index=True)  # VALID, MALFORMED, PRIVATE_IP, WHITELISTED
    false_positive = Column(Boolean, nullable=False, default=False)
    first_seen = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    last_seen = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    source_count = Column(Integer, nullable=False, default=1, index=True)
    occurrence_count = Column(Integer, nullable=False, default=1)
    tags_json = Column(Text, nullable=False, default="[]")
    metadata_json = Column(Text, nullable=False, default="{}")
    analyst_notes = Column(Text, nullable=False, default="")

    sources = relationship("IOCSource", back_populates="ioc", cascade="all, delete-orphan")


class IOCSource(Base):
    __tablename__ = "ioc_sources"
    __table_args__ = (UniqueConstraint("ioc_id", "feed_id", name="uq_ioc_feed"),)

    id = Column(Integer, primary_key=True, index=True)
    ioc_id = Column(Integer, ForeignKey("iocs.id", ondelete="CASCADE"), nullable=False, index=True)
    feed_id = Column(Integer, ForeignKey("feeds.id", ondelete="CASCADE"), nullable=False, index=True)
    feed_name = Column(String(160), nullable=False)
    threat_category = Column(String(64), nullable=False, default="Suspicious Activity")
    raw_severity = Column(String(16), nullable=True)
    raw_confidence = Column(Integer, nullable=False, default=70)
    first_seen_in_feed = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    last_seen_in_feed = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    reference_url = Column(String(512), nullable=True)
    evidence_json = Column(Text, nullable=False, default="{}")

    ioc = relationship("IOC", back_populates="sources")
    feed = relationship("Feed", back_populates="sources")


class BlocklistRecord(Base):
    __tablename__ = "blocklists"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(160), nullable=False)
    ioc_types_json = Column(Text, nullable=False, default="[]")
    categories_json = Column(Text, nullable=False, default="[]")
    severities_json = Column(Text, nullable=False, default="[]")
    feeds_json = Column(Text, nullable=False, default="[]")
    format = Column(String(16), nullable=False, default="TXT")
    item_count = Column(Integer, nullable=False, default=0)
    excluded_ids_json = Column(Text, nullable=False, default="[]")
    ioc_ids_json = Column(Text, nullable=False, default="[]")
    created_by = Column(String(120), nullable=False, default="analyst@threatintel.sec")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    event_type = Column(String(48), nullable=False, index=True)
    status = Column(String(24), nullable=False, default="SUCCESS", index=True)  # SUCCESS, WARNING, ERROR
    category = Column(String(48), nullable=False, default="FEED_SYNC", index=True)
    actor = Column(String(120), nullable=False, default="SYSTEM")
    summary = Column(String(512), nullable=False)
    details_json = Column(Text, nullable=False, default="{}")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key = Column(String(64), primary_key=True)
    value_json = Column(Text, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
