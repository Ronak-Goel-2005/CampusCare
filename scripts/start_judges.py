"""Provision and run the judges' API with a dedicated PostgreSQL database."""

import os
import sys

import psycopg
from psycopg import sql
from sqlalchemy.engine import make_url

DATABASE = "campuscare_judges"
ROLE = "campuscare_judges_app"
MARKER = "CampusCare judges preview"


def prepare_database(admin_url: str, app_url: str) -> None:
    target = make_url(app_url)
    admin = make_url(admin_url)
    if (
        target.database != DATABASE
        or target.username != ROLE
        or not target.password
        or target.host != admin.host
        or (target.port or 5432) != (admin.port or 5432)
    ):
        raise ValueError("Configure the dedicated CampusCare database URL before bootstrapping.")

    with psycopg.connect(admin_url, autocommit=True, connect_timeout=10) as connection:
        connection.execute("SELECT pg_advisory_lock(hashtext(%s))", (DATABASE,))
        role = connection.execute(
            "SELECT shobj_description(oid, 'pg_authid') FROM pg_roles WHERE rolname = %s", (ROLE,)
        ).fetchone()
        database = connection.execute(
            "SELECT shobj_description(oid, 'pg_database') FROM pg_database WHERE datname = %s",
            (DATABASE,),
        ).fetchone()
        if any(item is not None and item[0] != MARKER for item in (role, database)):
            raise ValueError("The CampusCare database or role name is already in use.")

        if role is None:
            connection.execute(
                sql.SQL("CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD {}").format(
                    sql.Identifier(ROLE), sql.Literal(target.password)
                )
            )
            connection.execute(
                sql.SQL("COMMENT ON ROLE {} IS {}").format(sql.Identifier(ROLE), sql.Literal(MARKER))
            )

        if database is None:
            connection.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(DATABASE)))
            connection.execute(
                sql.SQL("COMMENT ON DATABASE {} IS {}").format(
                    sql.Identifier(DATABASE), sql.Literal(MARKER)
                )
            )

        with psycopg.connect(
            admin_url, dbname=DATABASE, autocommit=True, connect_timeout=10
        ) as preview:
            preview.execute(
                sql.SQL("REVOKE CONNECT ON DATABASE {} FROM PUBLIC").format(sql.Identifier(DATABASE))
            )
            preview.execute(
                sql.SQL("GRANT CONNECT ON DATABASE {} TO {}").format(
                    sql.Identifier(DATABASE), sql.Identifier(ROLE)
                )
            )
            preview.execute(
                sql.SQL("GRANT USAGE, CREATE ON SCHEMA public TO {}").format(sql.Identifier(ROLE))
            )


def main() -> None:
    admin_url = os.environ.pop("CAMPUSCARE_JUDGE_BOOTSTRAP_URL", "")
    if admin_url:
        try:
            prepare_database(admin_url, os.environ["DATABASE_URL"])
        except psycopg.Error as error:
            raise SystemExit(
                f"CampusCare PostgreSQL setup failed (SQLSTATE {error.sqlstate or 'unavailable'})."
            ) from None

        from seed_sample_data import main as seed_samples

        seed_samples()

    os.environ.pop("SAMPLE_DATA_PASSWORD", None)
    os.environ.pop("SAMPLE_STAFF_PASSWORD", None)
    os.execv(
        sys.executable,
        [
            sys.executable, "-m", "uvicorn", "--app-dir", "backend", "app.main:app",
            "--host", "0.0.0.0", "--port", os.environ.get("PORT", "8000"),
        ],
    )


if __name__ == "__main__":
    main()
