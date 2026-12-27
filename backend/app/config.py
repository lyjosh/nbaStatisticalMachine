from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./nba.db"
    redis_url: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cache_ttl: int = 60
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
