# Property Management API

FastAPI backend for multi-tenant rental management. PostgreSQL records are owner-scoped; rent and notification rows also use composite foreign keys to prevent cross-owner unit references.

## Local setup (Windows PowerShell)

1. Copy `.env.example` to `.env`, then set `DATABASE_URL` to a Neon PostgreSQL connection string with `sslmode=require` and replace `JWT_SECRET` with a unique random value of at least 32 characters.
2. Activate the environment and start the API:

   ```powershell
   .\venv\Scripts\Activate.ps1
   uvicorn main:app --reload
   ```

3. Check `http://127.0.0.1:8000/health` for the API health response. Swagger, ReDoc, and OpenAPI endpoints are disabled.

The app creates missing tables on startup. The reminder scheduler runs daily at 09:00 Asia/Kolkata and uses a PostgreSQL advisory lock to avoid duplicate runs across app workers. If the service starts after 09:00 IST, it also runs a startup catch-up check. Configure Brevo or `SMTP_EMAIL` and `SMTP_APP_PASSWORD` to send email. Without email delivery configured, a `Preview` delivery event is stored without logging tenant or message details to application logs. WhatsApp and SMS links are returned by `GET /api/properties/{unit_id}/reminder-links`.

Set `CORS_ORIGINS` to a comma-separated list of trusted frontend origins before deployment. Keep `.env` private and use a database migration workflow when evolving an existing production schema.

For an existing database, apply `migrations/20261210_expand_user_currency_check.sql` before deploying the profile currency update. It widens the existing `users.currency_code` check constraint without adding or removing columns or tables. Fresh databases receive the expanded constraint from the SQLAlchemy model.
