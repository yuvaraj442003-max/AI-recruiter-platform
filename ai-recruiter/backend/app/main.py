"""
AI Recruiter — FastAPI application entrypoint (Phase 1: auth foundation, Phase 2: resume AI).
"""
import os

# Restrict multi-threading memory consumption for low-RAM cloud instances (e.g. Render 512MB free tier)
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
os.environ.setdefault("NUMEXPR_NUM_THREADS", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
from app.core.exceptions import register_exception_handlers
from app.middleware.security_headers import SecurityHeadersMiddleware
# Import all models to ensure metadata registration
from app.models import user, candidate, job, application, interview, interview_scorecard, talent_rediscovery, candidate_feedback, audit_log, recruiter, notification, application_history, message, saved_search, portfolio, student
from app.routers import (
    admin,
    analytics,
    applications,
    ats,
    auth,
    candidate_comparison,
    candidate_search,
    calendar,
    coding,
    email_settings,
    interviews,
    interview_ws,
    interview_scorecard as interview_scorecard_router,
    talent_rediscovery as talent_rediscovery_router,
    feedback as feedback_router,
    jobs,
    matching,
    messages,
    notifications,
    recommendations,
    recruiter_profile,
    resumes,
    screening,
    proctoring,
    speech,
    portfolio as portfolio_router,
    student as student_router,
    aptitude as aptitude_router,
    study_materials as study_materials_router,
    weekly_challenge as weekly_challenge_router,
    vector as vector_router,
    placement_compass as placement_compass_router,
    coursera as coursera_router,
)
from app.services.resume_service import seed_skills
from app.services.student_seed_service import seed_student_ecosystem
from app.services.weekly_challenge_service import ensure_all_weekly_challenges

logging.basicConfig(level=logging.INFO)


from sqlalchemy import inspect, text

def _auto_migrate_db(target_engine=None):
    """Ensure all tables and newly added columns exist in database without data loss."""
    active_engine = target_engine or engine
    Base.metadata.create_all(bind=active_engine)

    is_pg = active_engine.dialect.name == "postgresql"
    uuid_type = "UUID" if is_pg else "VARCHAR(36)"

    # Helper to add column to database table if missing
    columns_to_ensure = [
        # (table_name, column_name, col_type)
        ("users", "is_active", "BOOLEAN DEFAULT TRUE"),
        ("users", "verification_status", "VARCHAR(50) DEFAULT 'approved'"),
        ("users", "verification_reasons", "TEXT"),

        ("recruiter_profiles", "phone", "VARCHAR(50)"),
        ("recruiter_profiles", "recruiter_linkedin_url", "VARCHAR(255)"),
        ("recruiter_profiles", "company_linkedin_url", "VARCHAR(255)"),

        ("jobs", "company_name", "VARCHAR(255)"),
        ("jobs", "company_logo", "VARCHAR(500)"),
        ("jobs", "company_description", "TEXT"),
        ("jobs", "company_website", "VARCHAR(255)"),
        ("jobs", "company_location", "VARCHAR(255)"),
        ("jobs", "industry", "VARCHAR(150)"),
        ("jobs", "company_size", "VARCHAR(100)"),
        ("jobs", "linkedin_profile", "VARCHAR(255)"),
        ("jobs", "github_profile", "VARCHAR(255)"),
        ("jobs", "other_links", "TEXT"),
        ("jobs", "fraud_risk_score", "FLOAT DEFAULT 0.0"),
        ("jobs", "fraud_risk_level", "VARCHAR(20) DEFAULT 'LOW'"),
        ("jobs", "fraud_reasons", "TEXT"),
        ("jobs", "status", "VARCHAR(50) DEFAULT 'DRAFT'"),
        ("jobs", "anti_cheat_rules", "TEXT"),
        ("jobs", "anti_cheat_score", "INTEGER DEFAULT 0"),

        ("companies", "ssl_details", "TEXT"),
        ("companies", "verification_notes", "TEXT"),

        ("candidate_profiles", "profile_photo", "VARCHAR(500)"),
        ("candidate_profiles", "headline", "VARCHAR(255)"),
        ("candidate_profiles", "current_role", "VARCHAR(255)"),
        ("candidate_profiles", "skills", "TEXT"),
        ("candidate_profiles", "experience_years", "INTEGER DEFAULT 0"),
        ("candidate_profiles", "status", "VARCHAR(50) DEFAULT 'ACTIVE'"),
        ("candidate_profiles", "certifications", "TEXT"),
        ("candidate_profiles", "portfolio_url", "VARCHAR(255)"),
        ("candidate_profiles", "linkedin_url", "VARCHAR(255)"),
        ("candidate_profiles", "github_url", "VARCHAR(255)"),
        ("candidate_profiles", "other_links", "TEXT"),
        ("candidate_profiles", "created_by_recruiter_id", uuid_type),
        ("candidate_profiles", "source", "VARCHAR(100) DEFAULT 'direct_candidate'"),
        ("candidate_profiles", "is_student", "BOOLEAN DEFAULT TRUE"),
        ("candidate_profiles", "college_name", "VARCHAR(255)"),
        ("candidate_profiles", "degree", "VARCHAR(100)"),
        ("candidate_profiles", "branch", "VARCHAR(150)"),
        ("candidate_profiles", "graduation_year", "INTEGER"),
        ("candidate_profiles", "cgpa", "FLOAT"),
        ("candidate_profiles", "current_semester", "INTEGER"),
        ("candidate_profiles", "target_role", "VARCHAR(150)"),
        ("candidate_profiles", "twelfth_school", "VARCHAR(255)"),
        ("candidate_profiles", "twelfth_board", "VARCHAR(100)"),
        ("candidate_profiles", "twelfth_year", "INTEGER"),
        ("candidate_profiles", "twelfth_percentage", "FLOAT"),
        ("candidate_profiles", "tenth_school", "VARCHAR(255)"),
        ("candidate_profiles", "tenth_board", "VARCHAR(100)"),
        ("candidate_profiles", "tenth_year", "INTEGER"),
        ("candidate_profiles", "tenth_percentage", "FLOAT"),

        # ATS Screening & Composite Scores for applications
        ("applications", "ats_score", "FLOAT"),
        ("applications", "coding_score", "FLOAT"),
        ("applications", "interview_score", "FLOAT"),
        ("applications", "overall_score", "FLOAT"),
        ("applications", "job_match_score", "FLOAT"),
        ("applications", "skills_match_score", "FLOAT"),
        ("applications", "experience_match_score", "FLOAT"),
        ("applications", "education_match_score", "FLOAT"),
        ("applications", "location_match_score", "FLOAT"),
        ("applications", "keyword_match_score", "FLOAT"),
        ("applications", "responsibility_match_score", "FLOAT"),
        ("applications", "matched_skills", "TEXT"),
        ("applications", "missing_skills", "TEXT"),
        ("applications", "matched_keywords", "TEXT"),
        ("applications", "missing_keywords", "TEXT"),
        ("applications", "recommendation", "VARCHAR(100)"),
        ("applications", "screening_status", "VARCHAR(100)"),
        ("applications", "is_eligible", "BOOLEAN DEFAULT FALSE"),
        ("applications", "is_shortlisted", "BOOLEAN DEFAULT FALSE"),
        ("applications", "screened_at", "TIMESTAMP"),
        ("applications", "screening_version", "VARCHAR(50) DEFAULT 'v1.0'"),
        ("applications", "recruiter_override", "BOOLEAN DEFAULT FALSE"),
        ("applications", "override_reason", "TEXT"),
        ("applications", "uploaded_by_recruiter_id", uuid_type),
        ("applications", "source", "VARCHAR(100) DEFAULT 'direct_candidate'"),

        # Live Interview fields
        ("interviews", "duration_minutes", "INTEGER DEFAULT 30"),
        ("interviews", "camera_required", "BOOLEAN DEFAULT FALSE"),
        ("interviews", "adaptive", "BOOLEAN DEFAULT TRUE"),
        ("interviews", "live_transcript", "TEXT"),
        ("interviews", "expires_at", "TIMESTAMP"),

        # Email Logs extended fields
        ("email_logs", "provider_message_id", "VARCHAR(255)"),
        ("email_logs", "idempotency_key", "VARCHAR(255)"),
        ("email_logs", "retry_count", "INTEGER DEFAULT 0"),
        ("email_logs", "candidate_id", uuid_type),
        ("email_logs", "job_id", uuid_type),
        ("email_logs", "interview_id", uuid_type),
        ("email_logs", "failed_at", "TIMESTAMP"),

        # Coding Assessments proctoring & monitoring fields
        ("coding_assessments", "enable_tab_monitoring", "BOOLEAN DEFAULT TRUE"),
        ("coding_assessments", "enable_fullscreen", "BOOLEAN DEFAULT TRUE"),
        ("coding_assessments", "enable_webcam", "BOOLEAN DEFAULT TRUE"),
        ("coding_assessments", "enable_audio", "BOOLEAN DEFAULT TRUE"),
        ("coding_assessments", "enable_code_similarity", "BOOLEAN DEFAULT TRUE"),
        ("coding_assessments", "clipboard_policy", "VARCHAR(20) DEFAULT 'monitor'"),

        # Scheduled Interviews extended fields
        ("scheduled_interviews", "application_id", uuid_type),
        ("scheduled_interviews", "meeting_room_id", "VARCHAR(255)"),
        ("scheduled_interviews", "join_url", "TEXT"),
        ("scheduled_interviews", "recruiter_joined_at", "TIMESTAMP"),
        ("scheduled_interviews", "candidate_joined_at", "TIMESTAMP"),
        ("scheduled_interviews", "calendar_provider", "VARCHAR(50)"),
        ("scheduled_interviews", "calendar_event_id", "VARCHAR(255)"),
        ("scheduled_interviews", "calendar_event_url", "TEXT"),
        ("scheduled_interviews", "calendar_sync_status", "VARCHAR(50) DEFAULT 'synced'"),
        ("scheduled_interviews", "reminder_sent", "BOOLEAN DEFAULT FALSE"),
        ("scheduled_interviews", "reminder_24h_sent", "BOOLEAN DEFAULT FALSE"),
        ("scheduled_interviews", "reminder_1h_sent", "BOOLEAN DEFAULT FALSE"),
        ("scheduled_interviews", "invitation_sent", "BOOLEAN DEFAULT FALSE"),
        ("scheduled_interviews", "calendar_synced", "BOOLEAN DEFAULT FALSE"),
        ("scheduled_interviews", "cancelled_at", "TIMESTAMP"),
        ("scheduled_interviews", "cancellation_reason", "TEXT"),
        ("scheduled_interviews", "rescheduled_from_id", uuid_type),

        # Chat Audio Messages
        ("chat_messages", "is_audio", "BOOLEAN DEFAULT FALSE"),
        ("chat_messages", "audio_url", "VARCHAR(500)"),

        # Email Settings
        ("recruiter_email_settings", "candidate_selected", "BOOLEAN DEFAULT TRUE"),

        # Proctoring & Integrity monitoring extended fields
        ("assessment_events", "interview_id", uuid_type),
        ("assessment_events", "assessment_id", uuid_type),
        ("assessment_events", "duration_seconds", "FLOAT"),
        ("assessment_events", "metadata_json", "TEXT"),
        ("assessment_consents", "interview_id", uuid_type),
        ("assessment_consents", "camera_consent", "BOOLEAN DEFAULT TRUE"),
        ("assessment_consents", "microphone_consent", "BOOLEAN DEFAULT TRUE"),
        ("assessment_consents", "browser_consent", "BOOLEAN DEFAULT TRUE"),
        ("assessment_consents", "clipboard_consent", "BOOLEAN DEFAULT TRUE"),
        ("integrity_results", "interview_id", uuid_type),
        ("integrity_results", "assessment_id", uuid_type),
        ("integrity_results", "reviewed_by_user_id", uuid_type),

        # Portfolio module columns
        ("portfolios", "slug", "VARCHAR(120)"),
        ("portfolios", "is_published", "BOOLEAN DEFAULT FALSE"),
        ("portfolios", "views_count", "INTEGER DEFAULT 0"),
        ("portfolios", "theme_id", "VARCHAR(50) DEFAULT 'modern'"),
        ("portfolios", "primary_color", "VARCHAR(50) DEFAULT '#4f46e5'"),
        ("portfolios", "secondary_color", "VARCHAR(50) DEFAULT '#06b6d4'"),
        ("portfolios", "font", "VARCHAR(50) DEFAULT 'Plus Jakarta Sans'"),
        ("portfolios", "background_style", "VARCHAR(50) DEFAULT 'mesh'"),
        ("portfolios", "background_image", "VARCHAR(500)"),
        ("portfolios", "dark_mode", "BOOLEAN DEFAULT FALSE"),
        ("portfolios", "button_style", "VARCHAR(50) DEFAULT 'rounded'"),
        ("portfolios", "card_style", "VARCHAR(50) DEFAULT 'glass'"),
        ("portfolios", "layout", "VARCHAR(50) DEFAULT 'standard'"),
        ("portfolios", "section_order", "TEXT"),
        ("portfolios", "section_visibility", "TEXT"),
        ("portfolios", "profile_image", "VARCHAR(500)"),
        ("portfolios", "professional_headline", "VARCHAR(255)"),
        ("portfolios", "headline_options", "TEXT"),
        ("portfolios", "about", "TEXT"),
        ("portfolios", "skills", "TEXT"),
        ("portfolios", "experience", "TEXT"),
        ("portfolios", "education", "TEXT"),
        ("portfolios", "projects", "TEXT"),
        ("portfolios", "certifications", "TEXT"),
        ("portfolios", "achievements", "TEXT"),
        ("portfolios", "services", "TEXT"),
        ("portfolios", "social_links", "TEXT"),
        ("portfolios", "custom_css", "TEXT"),
        ("portfolios", "generation_prompt", "TEXT"),
        ("portfolios", "custom_html", "TEXT"),

        # Weekly aptitude & coding questions status and rotation tracking
        ("aptitude_questions", "status", "VARCHAR(50) DEFAULT 'approved'"),
        ("aptitude_questions", "week_assigned", "VARCHAR(50)"),
        ("coding_questions", "status", "VARCHAR(50) DEFAULT 'approved'"),
        ("coding_questions", "week_assigned", "VARCHAR(50)"),

        # AI Aptitude Generator extended columns
        ("aptitude_tests", "topics_json", "TEXT"),
        ("aptitude_tests", "difficulty", "VARCHAR(50) DEFAULT 'mixed'"),
        ("aptitude_tests", "marks_per_question", "FLOAT DEFAULT 1.0"),
        ("aptitude_tests", "total_marks", "FLOAT DEFAULT 15.0"),
        ("aptitude_tests", "status", "VARCHAR(50) DEFAULT 'published'"),
        ("aptitude_tests", "created_by_user_id", uuid_type),
        ("aptitude_questions", "test_id", uuid_type),
        ("aptitude_questions", "topic_name", "VARCHAR(150)"),
        ("aptitude_questions", "marks", "FLOAT DEFAULT 1.0"),
        ("student_roadmap_progress", "scores_json", "TEXT DEFAULT '{}'"),
        ("student_learning_preferences", "journey_state_json", "TEXT"),
    ]

    with active_engine.begin() as conn:
        inspector = inspect(conn)
        for table, col, col_type in columns_to_ensure:
            try:
                if inspector.has_table(table):
                    cols_info = {r["name"]: r for r in inspector.get_columns(table)}
                    if col not in cols_info:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}"))
                        logging.info(f"Auto-migrated: Added {col} to {table}")
                    elif is_pg and col_type == "UUID":
                        current_type = str(cols_info[col]["type"]).lower()
                        if "varchar" in current_type or "char" in current_type:
                            conn.execute(text(f"ALTER TABLE {table} ALTER COLUMN {col} TYPE UUID USING (NULLIF({col}, '')::UUID)"))
                            logging.info(f"Auto-migrated: Converted {table}.{col} to UUID")
            except Exception as e:
                logging.warning(f"Auto-migration check for {table}.{col} skipped: {e}")

        # Relax attempt_id NOT NULL for proctoring tables so interview events can be stored without an attempt_id
        if is_pg:
            for p_table in ["assessment_events", "assessment_consents", "integrity_results"]:
                try:
                    if inspector.has_table(p_table):
                        conn.execute(text(f"ALTER TABLE {p_table} ALTER COLUMN attempt_id DROP NOT NULL"))
                except Exception as e:
                    logging.warning(f"Could not drop NOT NULL on {p_table}.attempt_id: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):

    # Startup: ensure database schema is up-to-date and seed skills.
    try:
        _auto_migrate_db()
    except Exception:
        logging.getLogger("ai_recruiter").exception("Database migration failed at startup")

    db = SessionLocal()
    try:
        seed_skills(db)
        seed_student_ecosystem(db)
        ensure_all_weekly_challenges(db)
        from scripts.rebalance_aptitude_options import rebalance_aptitude_options
        rebalance_aptitude_options(db)
        # Auto-seed demo accounts when the database is completely empty.
        # Runs on PostgreSQL database.
        # Only skipped when ENVIRONMENT is explicitly set to "production".
        is_production = getattr(settings, "ENVIRONMENT", "development").lower() == "production"
        if not is_production and db.query(user.User).count() == 0:
            logging.info("Empty database detected on startup. Auto-seeding initial demo accounts and data...")
            from scripts.seed_demo_data import seed_demo
            seed_demo()
        elif is_production and db.query(user.User).count() == 0:
            logging.info("Empty database in production mode — skipping demo seed. Register your real account at /api/v1/auth/register")
    except Exception:
        logging.getLogger("ai_recruiter").exception("Startup initialization failed")
    finally:
        db.close()

    try:
        from app.services.redis_service import init_redis_client
        init_redis_client()
    except Exception as err:
        logging.getLogger("ai_recruiter").warning(f"Redis initialization notice: {err}")

    try:
        from app.services.qdrant_service import ensure_collections
        ensure_collections()
    except Exception as err:
        logging.getLogger("ai_recruiter").warning(f"Qdrant initialization notice: {err}")

    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="AI-Powered Recruitment & Interview Platform API",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityHeadersMiddleware)

@app.middleware("http")
async def add_no_cache_for_frontend_assets(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.endswith(".html") or path.startswith("/js/") or path.startswith("/css/"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response

register_exception_handlers(app)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(resumes.router, prefix="/api/v1")
app.include_router(resumes.resume_singular_router, prefix="/api/v1")
app.include_router(jobs.router, prefix="/api/v1")
app.include_router(applications.router, prefix="/api/v1")
app.include_router(matching.router, prefix="/api/v1")
app.include_router(recommendations.router, prefix="/api/v1")
app.include_router(interviews.router, prefix="/api/v1")
app.include_router(speech.router, prefix="/api/v1")
app.include_router(analytics.router, prefix="/api/v1")
app.include_router(analytics.recruiter_router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(recruiter_profile.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(messages.router, prefix="/api/v1")
app.include_router(ats.router, prefix="/api/v1")
app.include_router(candidate_comparison.router, prefix="/api/v1")
app.include_router(candidate_search.router, prefix="/api/v1")
app.include_router(candidate_search.candidate_singular_router, prefix="/api/v1")
app.include_router(candidate_search.recruiter_candidates_router, prefix="/api/v1")
app.include_router(coding.router, prefix="/api/v1")
app.include_router(interview_ws.router, prefix="/api/v1")
app.include_router(calendar.router, prefix="/api/v1")
app.include_router(email_settings.router, prefix="/api/v1")
app.include_router(screening.router, prefix="/api/v1")
app.include_router(proctoring.router, prefix="/api/v1")
app.include_router(interview_scorecard_router.router, prefix="/api/v1")
app.include_router(talent_rediscovery_router.router, prefix="/api/v1")
app.include_router(feedback_router.router)
app.include_router(portfolio_router.router, prefix="/api/v1")
app.include_router(student_router.router, prefix="/api/v1")
app.include_router(aptitude_router.router, prefix="/api/v1")
app.include_router(aptitude_router.router, prefix="/api")
app.include_router(study_materials_router.router, prefix="/api/v1")
app.include_router(study_materials_router.router, prefix="/api")
app.include_router(weekly_challenge_router.router, prefix="/api/v1")
app.include_router(vector_router.router, prefix="/api/v1")
app.include_router(placement_compass_router.router, prefix="/api/v1")
app.include_router(placement_compass_router.router, prefix="/api")
app.include_router(coursera_router.router, prefix="/api/v1")
app.include_router(coursera_router.router, prefix="/api")

# Serve frontend HTML pages statically for direct verification / reset links
_frontend_dir = Path(__file__).parent.parent.parent / "frontend-html"
if _frontend_dir.exists():
    from fastapi.responses import FileResponse
    @app.get("/portfolio/{slug}", include_in_schema=False)
    def serve_public_portfolio_page(slug: str):
        file_path = _frontend_dir / "portfolio.html"
        if file_path.exists():
            return FileResponse(
                str(file_path),
                headers={"Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache", "Expires": "0"}
            )
        from fastapi.exceptions import HTTPException
        raise HTTPException(status_code=404, detail="Page not found")

    @app.get("/{page_name}.html", include_in_schema=False)
    def serve_frontend_page(page_name: str):
        file_path = _frontend_dir / f"{page_name}.html"
        if file_path.exists():
            return FileResponse(
                str(file_path),
                headers={"Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache", "Expires": "0"}
            )
        from fastapi.exceptions import HTTPException
        raise HTTPException(status_code=404, detail="Page not found")

    for sub in ["js", "css", "assets"]:
        sub_path = _frontend_dir / sub
        if sub_path.exists():
            app.mount(f"/{sub}", StaticFiles(directory=str(sub_path)), name=f"frontend-{sub}")

    app.mount("/static-frontend", StaticFiles(directory=str(_frontend_dir), html=True), name="frontend-html")

# Serve uploaded files (e.g. audio messages, resumes, logos)
_uploads_dir = Path(__file__).parent.parent / "uploads"
_uploads_dir.mkdir(parents=True, exist_ok=True)
(_uploads_dir / "audio_messages").mkdir(parents=True, exist_ok=True)
(_uploads_dir / "portfolios").mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(_uploads_dir)), name="uploads")

@app.get("/", tags=["Root"])
def root():
    index_file = _frontend_dir / "index.html"
    if index_file.exists():
        return FileResponse(
            str(index_file),
            headers={"Cache-Control": "no-cache, no-store, must-revalidate", "Pragma": "no-cache", "Expires": "0"}
        )
    return {
        "success": True,
        "message": f"{settings.APP_NAME} API is running live",
        "data": {
            "version": "1.0.0",
            "documentation": "/docs",
            "health_check": "/health",
            "system_status": "/api/v1/system/status"
        }
    }


@app.get("/health", tags=["Health"])
def health():
    return {"success": True, "message": "healthy", "data": {"environment": settings.ENVIRONMENT}}


@app.get("/api/v1/system/status", tags=["System Status"])
def system_status():
    from app.core.database import get_db_status
    from app.services.redis_service import get_redis_status

    db_info = get_db_status()
    redis_info = get_redis_status()

    return {
        "success": True,
        "message": "System status retrieved successfully",
        "data": {
            "app_name": settings.APP_NAME,
            "environment": settings.ENVIRONMENT,
            "databases": {
                "active_engine": "postgresql",
                "is_postgres_active": db_info.get("is_postgres", True),
                "connected": db_info.get("connected", True),
                "active_url": db_info.get("active_url"),
                "supported": ["postgresql"],
            },
            "redis_cache": {
                "enabled": redis_info.get("enabled"),
                "connected": redis_info.get("connected"),
                "backend_type": redis_info.get("backend_type"),
                "keys_cached": redis_info.get("keys_cached", 0),
                "host": redis_info.get("host"),
                "port": redis_info.get("port"),
            },
        },
    }

