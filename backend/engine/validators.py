"""Deterministic IOC type detection, normalization, and RFC/format validation."""

import ipaddress
import re
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse

MD5_RE = re.compile(r"^[a-fA-F0-9]{32}$")
SHA1_RE = re.compile(r"^[a-fA-F0-9]{40}$")
SHA256_RE = re.compile(r"^[a-fA-F0-9]{64}$")
EMAIL_RE = re.compile(r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$")
DOMAIN_RE = re.compile(
    r"^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$"
)

WHITELISTED_DOMAINS = {
    "localhost",
    "google.com",
    "microsoft.com",
    "cloudflare.com",
    "github.com",
    "ubuntu.com",
}

WHITELISTED_IPS = {
    "8.8.8.8",
    "8.8.4.4",
    "1.1.1.1",
    "1.0.0.1",
    "9.9.9.9",
}


@dataclass(frozen=True)
class ValidationResult:
    normalized_value: str
    ioc_type: Optional[str]
    validation_status: str  # VALID, MALFORMED, PRIVATE_IP, WHITELISTED
    reason: str


def detect_and_validate_ioc(raw_value: str, declared_type: Optional[str] = None) -> ValidationResult:
    """Deterministically detect IOC type, normalize value, and validate syntax/scope."""
    if not raw_value or not isinstance(raw_value, str):
        return ValidationResult("", None, "MALFORMED", "Empty or non-string indicator")

    cleaned = raw_value.strip().strip('"').strip("'")
    # Support defanged indicators like hxxp://, [.], [@]
    cleaned = (
        cleaned.replace("hxxps://", "https://")
        .replace("hxxp://", "http://")
        .replace("[.]", ".")
        .replace("(.)", ".")
        .replace("[@]", "@")
    )
    if not cleaned:
        return ValidationResult("", None, "MALFORMED", "Blank indicator after normalization")

    # 1. Check URL first (scheme present)
    if "://" in cleaned:
        parsed = urlparse(cleaned)
        if parsed.scheme.lower() in {"http", "https", "ftp"} and parsed.netloc:
            host = parsed.hostname or ""
            if host.lower() in WHITELISTED_DOMAINS or host in WHITELISTED_IPS:
                return ValidationResult(cleaned, "URL", "WHITELISTED", "URL host matches known safe allowlist")
            return ValidationResult(cleaned, "URL", "VALID", "Valid URL syntax")
        return ValidationResult(cleaned, "URL", "MALFORMED", "Invalid URL scheme or missing host")

    # 2. Check IPv4 / IPv6
    candidate_ip = cleaned.split("/", 1)[0] if "/" in cleaned else cleaned
    try:
        ip_obj = ipaddress.ip_address(candidate_ip)
        ioc_type = "IPv4" if ip_obj.version == 4 else "IPv6"
        normalized = str(ip_obj)
        if normalized in WHITELISTED_IPS:
            return ValidationResult(normalized, ioc_type, "WHITELISTED", "Known public resolver allowlist IP")
        if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved or ip_obj.is_multicast:
            return ValidationResult(
                normalized,
                ioc_type,
                "PRIVATE_IP",
                f"Non-routable/reserved {ioc_type} address space",
            )
        return ValidationResult(normalized, ioc_type, "VALID", f"Valid public {ioc_type} address")
    except ValueError:
        pass

    # 3. Check cryptographic hashes
    lowered = cleaned.lower()
    if SHA256_RE.match(lowered):
        return ValidationResult(lowered, "SHA256", "VALID", "Valid 64-char hexadecimal SHA256 digest")
    if SHA1_RE.match(lowered):
        return ValidationResult(lowered, "SHA1", "VALID", "Valid 40-char hexadecimal SHA1 digest")
    if MD5_RE.match(lowered):
        return ValidationResult(lowered, "MD5", "VALID", "Valid 32-char hexadecimal MD5 digest")

    # 4. Check Email address
    if "@" in lowered:
        if EMAIL_RE.match(lowered):
            domain_part = lowered.split("@", 1)[1]
            if domain_part in WHITELISTED_DOMAINS:
                return ValidationResult(lowered, "Email", "WHITELISTED", "Email domain is on allowlist")
            return ValidationResult(lowered, "Email", "VALID", "Valid email indicator")
        return ValidationResult(lowered, "Email", "MALFORMED", "Invalid email syntax")

    # 5. Check Domain
    domain_candidate = lowered.rstrip(".")
    if DOMAIN_RE.match(domain_candidate):
        if domain_candidate in WHITELISTED_DOMAINS:
            return ValidationResult(domain_candidate, "Domain", "WHITELISTED", "Domain matches built-in allowlist")
        return ValidationResult(domain_candidate, "Domain", "VALID", "Valid FQDN syntax")

    fallback_type = declared_type if declared_type in {"IPv4", "IPv6", "Domain", "URL", "MD5", "SHA1", "SHA256", "Email"} else None
    return ValidationResult(cleaned, fallback_type, "MALFORMED", "Failed deterministic format validation rules")
