from sqlalchemy import create_engine, text

from app.db.migrations import ensure_sqlite_application_version, ensure_sqlite_eligibility_check_stale


def test_existing_sqlite_applications_table_gets_version_default():
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE applications (id TEXT PRIMARY KEY)"))
        connection.execute(text("INSERT INTO applications (id) VALUES ('existing-app')"))

    ensure_sqlite_application_version(engine)

    with engine.connect() as connection:
        version = connection.execute(
            text("SELECT version FROM applications WHERE id = 'existing-app'")
        ).scalar_one()
    assert version == 1


def test_existing_sqlite_eligibility_checks_table_gets_stale_columns():
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE eligibility_checks (id TEXT PRIMARY KEY)"))
        connection.execute(text("INSERT INTO eligibility_checks (id) VALUES ('existing-check')"))

    ensure_sqlite_eligibility_check_stale(engine)

    with engine.connect() as connection:
        row = connection.execute(
            text("SELECT is_stale, stale_at FROM eligibility_checks WHERE id = 'existing-check'")
        ).one()
    assert row[0] == 0
    assert row[1] is None
