import argparse
import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.models import User  # noqa: E402
from app.db.seed import DEMO_USER_EMAILS, seed_demo_data  # noqa: E402
from app.db.migrations import (  # noqa: E402
    ensure_sqlite_application_submission_details,
    ensure_sqlite_application_version,
    ensure_sqlite_eligibility_check_stale,
)
from app.db.session import Base, SessionLocal, engine  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Load CampusCare sample records into the configured database.")
    parser.add_argument(
        "--password",
        default=settings.sample_data_password,
        help="Password assigned to sample accounts (defaults to SAMPLE_DATA_PASSWORD).",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Reset CampusCare sample records before reloading them.",
    )
    args = parser.parse_args()
    if not args.password:
        parser.error("Provide --password or set SAMPLE_DATA_PASSWORD.")
    staff_password = os.environ.get("SAMPLE_STAFF_PASSWORD")
    if staff_password and staff_password == args.password:
        parser.error("Use a different SAMPLE_STAFF_PASSWORD for sample staff accounts.")

    Base.metadata.create_all(bind=engine)
    ensure_sqlite_application_version(engine)
    ensure_sqlite_application_submission_details(engine)
    ensure_sqlite_eligibility_check_stale(engine)
    db = SessionLocal()
    try:
        result = seed_demo_data(db, demo_password=args.password, reset_demo=args.reset)
        if staff_password:
            staff = db.query(User).filter(
                User.email.in_(DEMO_USER_EMAILS),
                User.role.in_(("admin", "finance_officer", "welfare_coordinator")),
            )
            password_hash = hash_password(staff_password)
            for user in staff:
                user.password_hash = password_hash
            db.commit()
        print(f"CampusCare sample records: {result}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
