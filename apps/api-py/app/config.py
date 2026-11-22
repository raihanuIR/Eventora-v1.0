import os

from dotenv import load_dotenv

load_dotenv()


class Settings:
    port = int(os.getenv("PORT", "4000"))
    database_url = os.getenv("DATABASE_URL", "postgresql://eventora:eventora@localhost:5432/eventora")
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379")
    jwt_secret = os.getenv("JWT_SECRET", "dev-secret")
    is_prod = os.getenv("ENV", os.getenv("NODE_ENV", "development")) == "production"

    # Payments: "sandbox" (no real money, dev only) or "stripe"
    payment_provider = os.getenv("PAYMENT_PROVIDER", "sandbox")
    stripe_secret_key = os.getenv("STRIPE_SECRET_KEY", "")
    stripe_webhook_secret = os.getenv("STRIPE_WEBHOOK_SECRET", "")
    currency = os.getenv("CURRENCY", "bdt")
    public_web_url = os.getenv("PUBLIC_WEB_URL", "http://localhost:8081")

    # Platform commission rates (deducted from organizer settlement)
    online_commission_rate = float(os.getenv("ONLINE_COMMISSION_RATE", "0.05"))
    box_office_commission_rate = float(os.getenv("BOX_OFFICE_COMMISSION_RATE", "0.02"))
    organizer_terms_version = "v1.0"

    # Google OAuth & designated real Admin email
    google_client_id = os.getenv(
        "GOOGLE_CLIENT_ID",
        "868415687430-7d3bucbgsbecskhmq5pmmsbiiqr9tjms.apps.googleusercontent.com",
    )
    # Google OAuth "authorization code" sign-in for the phone and Windows apps. Empty = the old (implicit) flow is used.
    google_client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    admin_email = os.getenv("ADMIN_EMAIL", "").strip().lower()  # no default: set ADMIN_EMAIL explicitly
    openrouter_api_key = os.getenv("OPENROUTER_API_KEY", "").strip()

    # Email (FR16). If SMTP_HOST is empty, emails are printed to the console.
    smtp_host = os.getenv("SMTP_HOST", "")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_pass = os.getenv("SMTP_PASS", "")
    mail_from = os.getenv("MAIL_FROM", "Eventora <no-reply@eventora.local>")
    # Reminder / follow-up emails: stay under the mail provider's daily cap (Brevo free = 300/day)
    reminder_daily_limit = int(os.getenv("REMINDER_DAILY_LIMIT", "250"))
    reminder_interval_s = int(os.getenv("REMINDER_INTERVAL_SECONDS", "600"))
    cors_origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()] or ["*"]
    # Sponsor logo hosting (Cloudinary free plan). Format: cloudinary://<api_key>:<api_secret>@<cloud_name>
    cloudinary_url = os.getenv("CLOUDINARY_URL", "")


settings = Settings()

if settings.is_prod and settings.jwt_secret == "dev-secret":
    raise RuntimeError("Set JWT_SECRET in production.")
if settings.is_prod and settings.payment_provider == "sandbox":
    raise RuntimeError("PAYMENT_PROVIDER=sandbox is not allowed in production.")
