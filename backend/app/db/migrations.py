from sqlalchemy import Engine, inspect


def ensure_sqlite_application_version(engine: Engine) -> None:
    if engine.dialect.name != "sqlite":
        return

    with engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("applications")}
        if columns and "version" not in columns:
            connection.exec_driver_sql(
                "ALTER TABLE applications ADD COLUMN version INTEGER NOT NULL DEFAULT 1"
            )


def ensure_sqlite_application_submission_details(engine: Engine) -> None:
    if engine.dialect.name != "sqlite":
        return

    with engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("applications")}
        if "submission_snapshot_json" not in columns:
            connection.exec_driver_sql(
                "ALTER TABLE applications ADD COLUMN submission_snapshot_json JSON NULL"
            )
        if "approved_amount_inr" not in columns:
            connection.exec_driver_sql(
                "ALTER TABLE applications ADD COLUMN approved_amount_inr INTEGER NULL"
            )


def ensure_sqlite_eligibility_check_stale(engine: Engine) -> None:
    if engine.dialect.name != "sqlite":
        return

    with engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("eligibility_checks")}
        if not columns:
            return
        if "is_stale" not in columns:
            connection.exec_driver_sql(
                "ALTER TABLE eligibility_checks ADD COLUMN is_stale BOOLEAN NOT NULL DEFAULT 0"
            )
        if "stale_at" not in columns:
            connection.exec_driver_sql(
                "ALTER TABLE eligibility_checks ADD COLUMN stale_at DATETIME NULL"
            )
