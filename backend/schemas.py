"""Pydantic schemas for THREATINTEL API endpoints."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=4)
    remember_me: bool = False


class UserProfile(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    department: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile


class FeedCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    url: str = Field(..., min_length=4, max_length=512)
    format: str = Field(default="CSV", pattern="^(CSV|TXT|JSON|STIX)$")
    category: str = Field(default="Malware", min_length=2, max_length=64)
    raw_content: Optional[str] = None


class IOCUpdateRequest(BaseModel):
    analyst_notes: Optional[str] = None
    false_positive: Optional[bool] = None
    tags: Optional[List[str]] = None
    threat_category: Optional[str] = None
    severity_override: Optional[str] = Field(default=None, pattern="^(CRITICAL|HIGH|MEDIUM|LOW|INFO)$")


class ThresholdUpdateRequest(BaseModel):
    high_priority_min_sources: int = Field(ge=2, le=20)
    elevated_priority_min_sources: int = Field(ge=2, le=15)
    critical_score_threshold: int = Field(ge=50, le=100)
    high_score_threshold: int = Field(ge=30, le=95)
    medium_score_threshold: int = Field(ge=10, le=80)


class SettingsUpdateRequest(BaseModel):
    high_priority_min_sources: Optional[int] = Field(default=None, ge=2, le=20)
    elevated_priority_min_sources: Optional[int] = Field(default=None, ge=2, le=15)
    critical_score_threshold: Optional[int] = Field(default=None, ge=50, le=100)
    high_score_threshold: Optional[int] = Field(default=None, ge=30, le=95)
    medium_score_threshold: Optional[int] = Field(default=None, ge=10, le=80)
    auto_exclude_whitelisted: Optional[bool] = None
    allow_private_ips: Optional[bool] = None
    org_name: Optional[str] = Field(default=None, min_length=2, max_length=80)


class BlocklistPreviewRequest(BaseModel):
    ioc_types: List[str] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    severities: List[str] = Field(default_factory=list)
    feed_names: List[str] = Field(default_factory=list)
    exclude_false_positives: bool = True
    exclude_invalid: bool = True
    excluded_ioc_ids: List[int] = Field(default_factory=list)


class BlocklistGenerateRequest(BlocklistPreviewRequest):
    name: str = Field(..., min_length=2, max_length=160)
    format: str = Field(default="TXT", pattern="^(TXT|CSV|JSON)$")


class FeedOut(BaseModel):
    id: int
    name: str
    url: Optional[str]
    format: str
    category: str
    status: str
    last_sync: Optional[datetime]
    indicator_count: int
    error_message: Optional[str]
    enabled: bool


class IOCSummaryOut(BaseModel):
    id: int
    value: str
    ioc_type: str
    threat_category: str
    severity: str
    risk_score: int
    priority_level: str
    correlation_confidence: str
    validation_status: str
    false_positive: bool
    first_seen: datetime
    last_seen: datetime
    source_count: int
    occurrence_count: int
    source_names: List[str]
    tags: List[str]
