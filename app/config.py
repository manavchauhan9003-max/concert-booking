"""Application settings, loaded from environment variables and an optional .env file."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", env_file_encoding="utf-8", extra="ignore"
    )

    # Local PostgreSQL (psycopg v3 driver). Override in .env.
    database_url: str = (
        "postgresql+psycopg://postgres:postgres@localhost:5432/concert_booking"
    )
    test_database_url: str | None = None

    # Booking rules
    hold_duration_seconds: int = 300  # 5 minutes
    max_seats_per_hold: int = 10

    # Background expiration worker
    enable_expiration_worker: bool = True
    expiration_interval_seconds: int = 15

    # Connection pool (per process)
    db_pool_size: int = 20
    db_max_overflow: int = 20
    db_pool_timeout: int = 30

    sql_echo: bool = False


settings = Settings()
