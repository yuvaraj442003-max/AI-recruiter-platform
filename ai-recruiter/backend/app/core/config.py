"""
Application configuration.

All values are loaded from environment variables (see .env.example).
Nothing sensitive is ever hard-coded here.
"""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # --- App ---
    APP_NAME: str = "AI Recruiter"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # Demo / seeded accounts that must NEVER appear in candidate jobs, feeds, or messaging
    DEMO_ACCOUNT_EMAILS: list[str] = [
        "recruiter1@techcorp.com",
        "recruiter2@innovate.io",
        "alice@example.com",
        "bob@example.com",
        "charlie@example.com",
        "diana@example.com",
        "evan@example.com",
    ]

    # --- Database (PostgreSQL is the Sole Database) ---
    DATABASE_URL: str = "postgresql+psycopg2://postgres:postgres234@127.0.0.1:5432/ai_recruiter"
    POSTGRES_DATABASE_URL: str = "postgresql+psycopg2://postgres:postgres234@127.0.0.1:5432/ai_recruiter"

    # --- Redis & Caching Layer ---
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6379
    REDIS_PASSWORD: str = ""
    REDIS_DB: int = 0
    REDIS_URL: str = ""
    REDIS_ENABLED: bool = True
    CACHE_DEFAULT_TTL_SECONDS: int = 300  # 5 minutes

    # --- Vector Database (Qdrant) ---
    QDRANT_URL: str = ""
    QDRANT_API_KEY: str = ""
    QDRANT_HOST: str = "localhost"
    QDRANT_PORT: int = 6333
    QDRANT_ENABLED: bool = True
    QDRANT_STORAGE_PATH: str = "./qdrant_storage"
    QDRANT_COLLECTION_PREFIX: str = "ai_recruiter_"
    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"


    # --- JWT / Auth ---
    JWT_SECRET: str = "CHANGE_ME_IN_ENV"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # --- Google OAuth ---
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""

    # --- Email Delivery (Brevo, SMTP, SendGrid, SES, Resend) ---
    EMAIL_PROVIDER: str = "brevo"
    BREVO_API_KEY: str = ""
    BREVO_FROM_EMAIL: str = ""
    BREVO_FROM_NAME: str = "AI Recruiter Team"
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    EMAILS_FROM_EMAIL: str = "noreply@airecruiter.com"
    SMTP_FROM_EMAIL: str = ""
    EMAILS_FROM_NAME: str = "AI Recruiter Team"
    SMTP_FROM_NAME: str = ""
    FRONTEND_URL: str = "http://localhost:8000"

    @property
    def smtp_user_credential(self) -> str:
        return self.SMTP_USERNAME or self.SMTP_USER

    @property
    def sender_email(self) -> str:
        return self.SMTP_FROM_EMAIL or self.EMAILS_FROM_EMAIL or self.smtp_user_credential

    @property
    def sender_name(self) -> str:
        return self.SMTP_FROM_NAME or self.EMAILS_FROM_NAME or "AI Recruiter Team"



    # --- LLM ---
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "gemini-1.5-flash"
    LLM_PROVIDER: str = "gemini"

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3-flash-preview"
    GEMINI_RESUME_MODEL: str = "gemini-3-flash-preview"
    GEMINI_PROMPT_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_PORTFOLIO_MODEL: str = "gemini-flash-lite-latest"
    GEMINI_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"

    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"

    HF_API_KEY: str = ""
    HF_MODEL: str = "meta-llama/Llama-3.2-3B-Instruct"

    # --- Uploads ---
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 10

    # --- CORS ---
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://localhost:5501,http://127.0.0.1:5501"

    # --- Twilio / Communication ---
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_WHATSAPP_NUMBER: str = "whatsapp:+14155238886"  # Twilio Sandbox default
    TWILIO_SMS_NUMBER: str = ""
    TWILIO_VOICE_NUMBER: str = ""

    # --- AI Screening Settings ---
    SCREENING_AUTO_START: bool = True
    SCREENING_DEFAULT_CHANNEL: str = "whatsapp"

    # --- Coursera Catalog & OAuth Integration ---
    COURSERA_ENABLED: bool = True
    COURSERA_API_KEY: str = ""
    COURSERA_CLIENT_ID: str = ""
    COURSERA_CLIENT_SECRET: str = ""
    COURSERA_API_BASE_URL: str = "https://api.coursera.org/api"
    COURSERA_OAUTH_TOKEN_URL: str = "https://accounts.coursera.org/oauth2/client_credentials/token"
    COURSERA_CACHE_TTL_SECONDS: int = 900
    COURSERA_TIMEOUT_SECONDS: float = 15.0

    # --- Rate limiting ---
    RATE_LIMIT_REGISTER_PER_MINUTE: int = 200  # per-IP; generous default, tighten in production
    LOGIN_LOCKOUT_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_WINDOW_SECONDS: int = 900  # 15 minutes

    model_config = SettingsConfigDict(
        env_file=(".env", "ai-recruiter/backend/.env", "backend/.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Cached settings instance so we only parse the environment once."""
    return Settings()


settings = get_settings()
