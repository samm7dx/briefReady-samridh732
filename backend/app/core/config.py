from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


# Load .env file from backend directory if it exists
_backend_dir = Path(__file__).resolve().parents[2]
_env_path = _backend_dir / ".env"
if _env_path.exists():
    load_dotenv(_env_path)


@dataclass(frozen=True)
class Settings:
    """Server configuration loaded strictly from environment variables."""

    env: str
    provider: str
    cors_origins: tuple[str, ...]
    app_version: str = "0.1.0"
    contract_version: str = "1.0.0"
    max_request_chars: int = 12_000
    max_request_bytes: int = 48 * 1024
    provider_timeout_seconds: float = 30.0
    max_provider_output_bytes: int = 24 * 1024
    static_dir: str | None = None


def load_settings() -> Settings:
    """Build immutable settings from environment without storing secrets in defaults."""
    raw_origins = os.getenv("BRIEFREADY_CORS_ORIGINS", "http://localhost:3000")
    origins = tuple(o.strip() for o in raw_origins.split(",") if o.strip())
    return Settings(
        env=os.getenv("BRIEFREADY_ENV", "development").strip() or "development",
        provider=os.getenv("BRIEFREADY_PROVIDER", "mock").strip().lower() or "mock",
        cors_origins=origins or ("http://localhost:3000",),
        static_dir=os.getenv("BRIEFREADY_STATIC_DIR", "").strip() or None,
    )
