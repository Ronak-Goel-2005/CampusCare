import pytest

from app.core.config import Settings


def test_development_settings_generate_random_secrets(caplog, monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)
    monkeypatch.delenv("SIGNED_URL_SECRET", raising=False)
    settings = Settings(_env_file=None)
    second_settings = Settings(_env_file=None)

    assert settings.jwt_secret_key
    assert settings.signed_url_secret
    assert settings.jwt_secret_key != second_settings.jwt_secret_key
    assert settings.signed_url_secret != second_settings.signed_url_secret
    assert "generated random per-process secret" in caplog.text


def test_non_development_requires_both_security_secrets(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("JWT_SECRET_KEY", "")
    monkeypatch.setenv("SIGNED_URL_SECRET", "")
    settings = Settings(_env_file=None)

    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY, SIGNED_URL_SECRET"):
        settings.validate_security_secrets()


def test_non_development_accepts_supplied_security_secrets(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("JWT_SECRET_KEY", "production-jwt-secret")
    monkeypatch.setenv("SIGNED_URL_SECRET", "production-signed-url-secret")
    settings = Settings(_env_file=None)

    settings.validate_security_secrets()
