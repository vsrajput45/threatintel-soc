"""Initial SQLite database setup for ThreatIntel SOC."""

import os
from sqlalchemy.orm import Session

from auth import hash_password
from engine.correlator import DEFAULT_CORRELATION_CONFIG, save_system_config
from models import User


def seed_database(db: Session) -> None:
    """Create initial SOC analyst account and default rule settings if empty."""
    configured_password = os.environ.get("THREATINTEL_ADMIN_PASSWORD")
    analyst = db.query(User).filter(User.email == "analyst@threatintel.sec").first()
    if configured_password and analyst:
        # Apply the deployment-managed credential to an existing first-run seed.
        analyst.password_hash = hash_password(configured_password)
        db.commit()
    elif db.query(User).count() == 0:
        db.add(
            User(
                email="analyst@threatintel.sec",
                full_name="SOC Analyst",
                role="CTI Analyst",
                department="Security Operations",
                password_hash=hash_password(configured_password or "ThreatIntel!2026"),
            )
        )
        db.commit()

    save_system_config(db, DEFAULT_CORRELATION_CONFIG)
