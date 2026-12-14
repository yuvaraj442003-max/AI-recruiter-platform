"""
coursera.py — REST API router exposing Coursera course catalog search,
track recommendations, course detail lookup, in-platform enrollment, and status.
"""
from datetime import datetime, timezone
import json
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_optional_user
from app.core.exceptions import NotFoundError
from app.models.student import StudentLearningPreference
from app.models.user import User
from app.schemas.common import APIResponse
from app.services.coursera_service import (
    fetch_course_by_slug,
    get_coursera_status,
    search_coursera_courses,
)

router = APIRouter(prefix="/coursera", tags=["Coursera Courses"])

_GUEST_COURSERA_ENROLLMENTS: Dict[str, Dict[str, Any]] = {}


class CourseraEnrollRequest(BaseModel):
    slug: str = Field(..., min_length=1, max_length=200)
    course_name: Optional[str] = Field(None, max_length=300)
    partner: Optional[str] = Field(None, max_length=200)


class CourseraProgressRequest(BaseModel):
    slug: str = Field(..., min_length=1, max_length=200)
    completed_ids: List[str] = Field(default_factory=list)
    enrolled: bool = True


def _load_user_enrollments(db: Session, current_user: Optional[User]) -> Dict[str, Dict[str, Any]]:
    if not current_user or not getattr(current_user, "id", None):
        return dict(_GUEST_COURSERA_ENROLLMENTS)
    pref = db.query(StudentLearningPreference).filter(
        StudentLearningPreference.user_id == current_user.id
    ).first()
    if pref and pref.journey_state_json:
        try:
            state = json.loads(pref.journey_state_json)
            if isinstance(state, dict) and isinstance(state.get("coursera_enrollments"), dict):
                return state["coursera_enrollments"]
        except Exception:
            pass
    return {}


def _save_user_enrollments(db: Session, current_user: Optional[User], enrollments: Dict[str, Dict[str, Any]]) -> None:
    if not current_user or not getattr(current_user, "id", None):
        _GUEST_COURSERA_ENROLLMENTS.clear()
        _GUEST_COURSERA_ENROLLMENTS.update(enrollments)
        return
    pref = db.query(StudentLearningPreference).filter(
        StudentLearningPreference.user_id == current_user.id
    ).first()
    state: Dict[str, Any] = {}
    if pref and pref.journey_state_json:
        try:
            loaded = json.loads(pref.journey_state_json)
            if isinstance(loaded, dict):
                state = loaded
        except Exception:
            state = {}
    state["coursera_enrollments"] = enrollments
    if not pref:
        pref = StudentLearningPreference(
            user_id=current_user.id,
            journey_state_json=json.dumps(state),
        )
        db.add(pref)
    else:
        pref.journey_state_json = json.dumps(state)
    db.commit()


@router.get("/status", response_model=APIResponse[Dict[str, Any]])
def coursera_status(current_user: Optional[User] = Depends(get_optional_user)):
    """Returns Coursera API configuration and connectivity status (never exposes secrets)."""
    status_data = get_coursera_status()
    return APIResponse(success=True, message=status_data.get("message", "Coursera status"), data=status_data)


@router.get("/courses", response_model=APIResponse[Dict[str, Any]])
def list_coursera_courses(
    query: str = Query("", max_length=120, description="Keyword search (e.g. python, aws, machine learning)"),
    track: str = Query("", max_length=60, description="Platform course track key (e.g. python, java, ai_ml)"),
    domain: str = Query("", max_length=60, description="Coursera domain filter (e.g. computer-science, data-science)"),
    language: str = Query("en", max_length=12, description="Primary language code or 'all'"),
    limit: int = Query(12, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """Fetches and filters Coursera courses for display in Learning Studio and Candidate Dashboard."""
    result = search_coursera_courses(
        query=query,
        track=track,
        domain=domain,
        language=language,
        limit=limit,
        offset=offset,
    )
    return APIResponse(success=True, message="Coursera courses loaded", data=result)


@router.get("/tracks/{track_id}", response_model=APIResponse[Dict[str, Any]])
def get_coursera_courses_for_track(
    track_id: str,
    limit: int = Query(6, ge=1, le=24),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """Returns live Coursera courses tailored to the candidate's active learning track."""
    result = search_coursera_courses(track=track_id, language="en", limit=limit, offset=0)
    return APIResponse(success=True, message=f"Coursera courses for track {track_id}", data=result)


@router.get("/course/{slug}", response_model=APIResponse[Dict[str, Any]])
def get_coursera_course_detail(
    slug: str,
    current_user: Optional[User] = Depends(get_optional_user),
):
    """Looks up a specific Coursera course by slug."""
    result = fetch_course_by_slug(slug)
    if not result.get("course"):
        raise NotFoundError(f"Coursera course '{slug}' was not found")
    return APIResponse(success=True, message="Coursera course detail", data=result)


@router.get("/enrollments", response_model=APIResponse[Dict[str, Any]])
def list_coursera_enrollments(
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Returns all in-platform Coursera enrollments and lesson progress for the user."""
    enrollments = _load_user_enrollments(db, current_user)
    return APIResponse(
        success=True,
        message="Coursera enrollments loaded",
        data={"enrollments": enrollments, "total": len(enrollments)},
    )


@router.post("/enroll", response_model=APIResponse[Dict[str, Any]])
def enroll_in_coursera_course(
    payload: CourseraEnrollRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Enrolls the student in a Coursera course directly inside AI Recruiter."""
    slug = payload.slug.strip()
    enrollments = _load_user_enrollments(db, current_user)
    existing = enrollments.get(slug) if isinstance(enrollments.get(slug), dict) else {}
    record = {
        "slug": slug,
        "course_name": payload.course_name or existing.get("course_name") or slug,
        "partner": payload.partner or existing.get("partner") or "Coursera Partner",
        "enrolled": True,
        "enrolled_at": existing.get("enrolled_at") or datetime.now(timezone.utc).isoformat(),
        "completed_ids": existing.get("completed_ids") or [],
    }
    enrollments[slug] = record
    _save_user_enrollments(db, current_user, enrollments)
    return APIResponse(
        success=True,
        message="Enrolled in course inside AI Recruiter",
        data={"enrollment": record},
    )


@router.post("/progress", response_model=APIResponse[Dict[str, Any]])
def update_coursera_course_progress(
    payload: CourseraProgressRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Persists in-platform Coursera lesson completion progress."""
    slug = payload.slug.strip()
    enrollments = _load_user_enrollments(db, current_user)
    existing = enrollments.get(slug) if isinstance(enrollments.get(slug), dict) else {}
    record = {
        "slug": slug,
        "course_name": existing.get("course_name") or slug,
        "partner": existing.get("partner") or "Coursera Partner",
        "enrolled": bool(payload.enrolled),
        "enrolled_at": existing.get("enrolled_at") or datetime.now(timezone.utc).isoformat(),
        "completed_ids": list(dict.fromkeys(payload.completed_ids)),
    }
    enrollments[slug] = record
    _save_user_enrollments(db, current_user, enrollments)
    return APIResponse(
        success=True,
        message="Coursera course progress saved",
        data={"enrollment": record},
    )
