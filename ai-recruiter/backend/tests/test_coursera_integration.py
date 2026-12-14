"""
test_coursera_integration.py — Unit and API tests for Coursera Catalog & OAuth2 integration.
"""
from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.deps import get_optional_user
from app.models.user import User, UserRole
from app.routers.coursera import router as coursera_router
from app.services import coursera_service


@pytest.fixture(autouse=True)
def _reset_coursera_caches(monkeypatch):
    """Clear in-memory Coursera caches and restore config attributes per test."""
    coursera_service._OAUTH_TOKEN_CACHE["token"] = None
    coursera_service._OAUTH_TOKEN_CACHE["expires_at"] = 0.0
    coursera_service._CATALOG_MEMORY_CACHE["courses"] = []
    coursera_service._CATALOG_MEMORY_CACHE["total"] = 0
    coursera_service._CATALOG_MEMORY_CACHE["fetched_at"] = 0.0
    coursera_service._SLUG_MEMORY_CACHE.clear()

    monkeypatch.setattr(settings, "COURSERA_ENABLED", True)
    monkeypatch.setattr(settings, "COURSERA_API_KEY", "")
    monkeypatch.setattr(settings, "COURSERA_CLIENT_ID", "")
    monkeypatch.setattr(settings, "COURSERA_CLIENT_SECRET", "")
    monkeypatch.setattr(settings, "COURSERA_API_BASE_URL", "https://api.coursera.org/api")
    yield


def _sample_catalog_payload():
    return {
        "elements": [
            {
                "id": "course-py-1",
                "slug": "python",
                "name": "Programming for Everybody (Getting Started with Python)",
                "description": "Learn Python basics, loops, functions, and data structures.",
                "photoUrl": "https://d3njjcbhbojbot.cloudfront.net/python.png",
                "workload": "4 weeks, 3 hours/week",
                "primaryLanguages": ["en"],
                "partnerIds": ["1"],
                "domainTypes": [{"domainId": "computer-science", "subdomainId": "software-development"}],
                "certificates": ["VerifiedCert"],
                "courseType": "v2.ondemand",
            },
            {
                "id": "course-xss-test",
                "slug": "unsafe-photo",
                "name": "Java Enterprise Microservices",
                "description": "Spring Boot and distributed Java architectures.",
                "photoUrl": "javascript:alert(1)",
                "workload": "6 hours",
                "primaryLanguages": ["en"],
                "partnerIds": ["2"],
                "domainTypes": [{"domainId": "computer-science"}],
                "certificates": [],
                "courseType": "v2.ondemand",
            },
        ],
        "linked": {
            "partners.v1": [
                {"id": "1", "name": "University of Michigan"},
                {"id": "2", "name": "Duke University"},
            ]
        },
        "paging": {"total": 26309},
    }


def test_auth_config_modes(monkeypatch):
    cfg_pub = coursera_service.get_auth_config()
    assert cfg_pub["auth_mode"] == "public_catalog"
    assert cfg_pub["key_configured"] is False

    monkeypatch.setattr(settings, "COURSERA_API_KEY", '  "test-token-123"  ')
    cfg_bearer = coursera_service.get_auth_config()
    assert cfg_bearer["auth_mode"] == "bearer_api_key"
    assert cfg_bearer["key_configured"] is True
    assert cfg_bearer["headers"]["Authorization"] == "Bearer test-token-123"

    monkeypatch.setattr(settings, "COURSERA_API_BASE_URL", "https://coursera-catalog.p.rapidapi.com")
    cfg_rapid = coursera_service.get_auth_config()
    assert cfg_rapid["auth_mode"] == "rapidapi"
    assert cfg_rapid["headers"]["X-RapidAPI-Key"] == "test-token-123"
    assert cfg_rapid["headers"]["X-RapidAPI-Host"] == "coursera-catalog.p.rapidapi.com"


def test_oauth2_client_credentials_exchange(monkeypatch):
    monkeypatch.setattr(settings, "COURSERA_CLIENT_ID", "cid_123")
    monkeypatch.setattr(settings, "COURSERA_CLIENT_SECRET", "csec_456")

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {"access_token": "oauth_tok_abc", "expires_in": 3600}

    with patch("app.services.coursera_service.httpx.post", return_value=mock_resp) as m_post:
        cfg = coursera_service.get_auth_config()
        assert cfg["auth_mode"] == "oauth2_client_credentials"
        assert cfg["client_credentials_configured"] is True
        assert cfg["headers"]["Authorization"] == "Bearer oauth_tok_abc"
        assert m_post.call_count == 1


def test_bearer_401_falls_back_to_public_catalog(monkeypatch):
    monkeypatch.setattr(settings, "COURSERA_API_KEY", "stale-key")
    payload = _sample_catalog_payload()

    r401 = MagicMock()
    r401.status_code = 401
    r200 = MagicMock()
    r200.status_code = 200
    r200.json.return_value = payload
    r200.raise_for_status = MagicMock()

    with patch("app.services.coursera_service.httpx.get", side_effect=[r401, r200]) as m_get:
        data, warning = coursera_service._request_coursera("courses.v1", {"limit": 2}, coursera_service.get_auth_config())
        assert data is not None
        assert len(data["elements"]) == 2
        assert warning is not None and "401" in warning
        assert m_get.call_count == 2


def test_search_and_normalization_with_safe_urls(monkeypatch):
    payload = _sample_catalog_payload()
    with patch("app.services.coursera_service.cache_get_json", return_value=None), \
         patch("app.services.coursera_service.cache_set_json"), \
         patch("app.services.coursera_service._request_coursera", return_value=(payload, None)):
        res = coursera_service.search_coursera_courses(query="java", limit=10)
        assert res["source"] == "coursera_live_api"
        assert res["total_matched"] >= 1
        java_course = res["courses"][0]
        assert java_course["name"] == "Java Enterprise Microservices"
        assert java_course["partner"] == "Duke University"
        assert java_course["photo_url"] == ""  # javascript: URI rejected
        assert java_course["course_url"] == "https://www.coursera.org/learn/unsafe-photo"


def test_coursera_router_endpoints():
    mini_app = FastAPI()
    mini_app.include_router(coursera_router, prefix="/api/v1")

    mini_app.dependency_overrides[get_optional_user] = lambda: None
    client = TestClient(mini_app)

    payload = _sample_catalog_payload()
    with patch("app.services.coursera_service.cache_get_json", return_value=None), \
         patch("app.services.coursera_service.cache_set_json"), \
         patch("app.services.coursera_service._request_coursera", return_value=(payload, None)):
        st = client.get("/api/v1/coursera/status")
        assert st.status_code == 200
        assert st.json()["data"]["connected"] is True

        courses_res = client.get("/api/v1/coursera/courses?query=python")
        assert courses_res.status_code == 200
        courses = courses_res.json()["data"]["courses"]
        assert len(courses) >= 1
        assert courses[0]["partner"] == "University of Michigan"

        track_res = client.get("/api/v1/coursera/tracks/python?limit=3")
        assert track_res.status_code == 200
        assert len(track_res.json()["data"]["courses"]) >= 1

        detail_res = client.get("/api/v1/coursera/course/python")
        assert detail_res.status_code == 200
        assert detail_res.json()["data"]["course"]["slug"] == "python"
