from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "R13 · SUNSET"
    env: str = "dev"
    api_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://sunset:sunset@localhost:5432/sunset"
    search_budget_ms: float = 300.0
    jwt_secret: str = "sunset-r13-ubma-secret-key-2026-v1"
    jwt_ttl_min: int = 480
    smtp_host: str = ""
    smtp_port: int = 1025

    model_config = {"env_file": ".env", "env_prefix": "SUNSET_", "extra": "ignore"}


settings = Settings()
