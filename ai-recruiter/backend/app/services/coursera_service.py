"""
coursera_service.py — Coursera Catalog & OAuth2 Integration Service.

Configures and authenticates requests against Coursera's REST API:
  - Uses COURSERA_API_KEY (Bearer token or RapidAPI key) when configured.
  - Supports OAuth2 Client Credentials exchange via COURSERA_CLIENT_ID and
    COURSERA_CLIENT_SECRET against COURSERA_OAUTH_TOKEN_URL.
  - Falls back to Coursera's public Catalog REST API (courses.v1) when no
    enterprise token is set, avoiding the unsupported `q=search` finder (405)
    by indexing paginated courses.v1 pages and `q=slug` lookups with TTL caching.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
import logging
import threading
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.services.redis_service import cache_get_json, cache_set_json

logger = logging.getLogger("ai_recruiter.coursera")

_COURSE_FIELDS = (
    "name,slug,photoUrl,description,partnerIds,workload,"
    "primaryLanguages,domainTypes,certificates"
)

_LOCK = threading.Lock()
_OAUTH_TOKEN_CACHE: Dict[str, Any] = {"token": None, "expires_at": 0.0}
_CATALOG_MEMORY_CACHE: Dict[str, Any] = {"courses": [], "total": 0, "fetched_at": 0.0}
_SLUG_MEMORY_CACHE: Dict[str, Tuple[float, Optional[Dict[str, Any]]]] = {}

# Track-to-keyword & verified flagship Coursera slug mappings
TRACK_QUERY_MAP: Dict[str, Dict[str, Any]] = {
    "python": {
        "keywords": ["python", "django", "flask", "fastapi", "programming for everybody"],
        "slugs": ["python", "python-data", "python-network-data", "python-databases"],
    },
    "java": {
        "keywords": ["java", "spring", "object oriented", "oop", "android"],
        "slugs": ["java-programming", "object-oriented-java", "java-programming-arrays-lists-data"],
    },
    "dsa": {
        "keywords": ["algorithm", "data structure", "algorithms", "graph", "dynamic programming"],
        "slugs": ["algorithms-part1", "algorithms-part2", "data-structures", "algorithmic-toolbox"],
    },
    "web_dev": {
        "keywords": ["web", "html", "css", "javascript", "react", "node", "full-stack", "frontend"],
        "slugs": ["html-css-javascript-for-web-developers", "front-end-development", "react-basics"],
    },
    "ai_ml": {
        "keywords": ["machine learning", "ai", "scikit", "regression", "classification", "neural"],
        "slugs": ["machine-learning", "supervised-machine-learning-regression-and-classification"],
    },
    "data_science": {
        "keywords": ["data science", "analytics", "pandas", "statistics", "visualization", "tableau"],
        "slugs": ["stanford-statistics", "what-is-datascience", "python-for-applied-data-science-ai"],
    },
    "cloud_computing": {
        "keywords": ["cloud", "gcp", "google cloud", "azure", "kubernetes", "serverless"],
        "slugs": ["cloud-computing-basics", "gcp-fundamentals"],
    },
    "aws": {
        "keywords": ["aws", "amazon web services", "ec2", "s3", "lambda", "cloud technical"],
        "slugs": ["aws-cloud-technical-essentials", "aws-fundamentals-going-cloud-native"],
    },
    "cybersecurity": {
        "keywords": ["cybersecurity", "security", "network security", "cryptography", "iam", "vault"],
        "slugs": ["foundations-of-cybersecurity", "it-security"],
    },
    "devops": {
        "keywords": ["devops", "docker", "kubernetes", "terraform", "ci/cd", "git", "linux"],
        "slugs": ["introduction-to-devops", "continuous-delivery-devops"],
    },
    "sql_db": {
        "keywords": ["sql", "database", "postgres", "mysql", "relational", "nosql", "data modeling"],
        "slugs": ["sql-for-data-science", "database-management"],
    },
    "gen_ai": {
        "keywords": ["generative ai", "gemini", "llm", "vertex ai", "prompt", "rag", "multimodal"],
        "slugs": ["generative-ai-with-llms", "generative-ai-for-everyone"],
    },
    "deep_learning": {
        "keywords": ["deep learning", "neural network", "pytorch", "tensorflow", "cnn", "transformer"],
        "slugs": ["neural-networks-deep-learning", "deep-neural-network"],
    },
    "software_testing": {
        "keywords": ["testing", "qa", "selenium", "automation", "junit", "software testing"],
        "slugs": ["software-testing-fundamentals", "introduction-to-software-testing"],
    },
}


def _clean_secret(value: Optional[str]) -> str:
    if not value:
        return ""
    cleaned = value.strip().strip('"').strip("'")
    if cleaned.upper() in {"CHANGE_ME", "YOUR_COURSERA_API_KEY", "NONE", "NULL"}:
        return ""
    return cleaned


def _safe_http_url(url: Optional[str]) -> str:
    if not url:
        return ""
    u = str(url).strip()
    try:
        parsed = urlparse(u)
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            return u
    except Exception:
        return ""
    return ""


def _resolve_oauth_token() -> Optional[str]:
    client_id = _clean_secret(settings.COURSERA_CLIENT_ID)
    client_secret = _clean_secret(settings.COURSERA_CLIENT_SECRET)
    if not client_id or not client_secret:
        return None

    now = time.time()
    with _LOCK:
        cached = _OAUTH_TOKEN_CACHE.get("token")
        if cached and now < float(_OAUTH_TOKEN_CACHE.get("expires_at", 0.0)):
            return cached

    try:
        token_url = (
            getattr(settings, "COURSERA_OAUTH_TOKEN_URL", "")
            or "https://accounts.coursera.org/oauth2/client_credentials/token"
        ).strip()
        resp = httpx.post(
            token_url,
            auth=(client_id, client_secret),
            data={"grant_type": "client_credentials"},
            headers={"Accept": "application/json"},
            timeout=float(getattr(settings, "COURSERA_TIMEOUT_SECONDS", 15.0) or 15.0),
        )
        if resp.status_code == 200:
            payload = resp.json()
            access_token = payload.get("access_token")
            expires_in = int(payload.get("expires_in", 1800) or 1800)
            if access_token:
                with _LOCK:
                    _OAUTH_TOKEN_CACHE["token"] = access_token
                    _OAUTH_TOKEN_CACHE["expires_at"] = time.time() + max(60, expires_in - 60)
                return access_token
        logger.warning("Coursera OAuth2 client_credentials exchange failed with status %d", resp.status_code)
    except Exception as exc:
        logger.warning("Coursera OAuth2 token exchange error: %s", type(exc).__name__)
    return None


def get_auth_config() -> Dict[str, Any]:
    """Builds request headers and non-secret authentication metadata for Coursera API calls."""
    base_url = (
        getattr(settings, "COURSERA_API_BASE_URL", "") or "https://api.coursera.org/api"
    ).strip().rstrip("/")
    api_key = _clean_secret(getattr(settings, "COURSERA_API_KEY", ""))
    client_id = _clean_secret(getattr(settings, "COURSERA_CLIENT_ID", ""))
    client_secret = _clean_secret(getattr(settings, "COURSERA_CLIENT_SECRET", ""))

    headers: Dict[str, str] = {"Accept": "application/json"}
    auth_mode = "public_catalog"

    if api_key:
        if "rapidapi" in base_url.lower():
            host = urlparse(base_url).netloc
            headers["X-RapidAPI-Key"] = api_key
            if host:
                headers["X-RapidAPI-Host"] = host
            auth_mode = "rapidapi"
        else:
            headers["Authorization"] = f"Bearer {api_key}"
            auth_mode = "bearer_api_key"
    elif client_id and client_secret:
        oauth_token = _resolve_oauth_token()
        if oauth_token:
            headers["Authorization"] = f"Bearer {oauth_token}"
            auth_mode = "oauth2_client_credentials"
        else:
            auth_mode = "oauth2_fallback_public"

    return {
        "enabled": bool(getattr(settings, "COURSERA_ENABLED", True)),
        "base_url": base_url,
        "headers": headers,
        "auth_mode": auth_mode,
        "key_configured": bool(api_key),
        "client_credentials_configured": bool(client_id and client_secret),
    }


def _normalize_course(raw: Dict[str, Any], partner_map: Dict[str, str], source: str = "coursera_live_api") -> Dict[str, Any]:
    slug = (raw.get("slug") or "").strip()
    partner_ids = raw.get("partnerIds") or []
    partners = [partner_map[str(pid)] for pid in partner_ids if str(pid) in partner_map]
    partner_label = ", ".join(partners) if partners else "Coursera Partner"

    raw_domains = raw.get("domainTypes") or []
    domains: List[str] = []
    for d in raw_domains:
        if isinstance(d, dict):
            if d.get("domainId"):
                domains.append(str(d["domainId"]))
            if d.get("subdomainId"):
                domains.append(str(d["subdomainId"]))
        elif isinstance(d, str):
            domains.append(d)

    description = (raw.get("description") or "").strip()
    course_url = f"https://www.coursera.org/learn/{slug}" if slug else "https://www.coursera.org/courses"
    in_app_url = f"coursera-course-view.html?slug={slug}" if slug else "coursera-courses.html"

    return {
        "id": str(raw.get("id") or slug or raw.get("name") or ""),
        "slug": slug,
        "name": (raw.get("name") or "Untitled Course").strip(),
        "description": description,
        "short_description": (description[:220] + "...") if len(description) > 220 else description,
        "partner": partner_label,
        "partners": partners,
        "photo_url": _safe_http_url(raw.get("photoUrl")),
        "course_url": course_url,
        "in_app_url": in_app_url,
        "workload": (raw.get("workload") or "Self-paced").strip(),
        "languages": raw.get("primaryLanguages") or ["en"],
        "domains": list(dict.fromkeys(domains)),
        "certificates": raw.get("certificates") or [],
        "course_type": raw.get("courseType") or "v2.ondemand",
        "source": source,
    }


def _request_coursera(endpoint_path: str, params: Dict[str, Any], auth_cfg: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    """
    Executes a GET request to Coursera API. If a user-configured static Bearer token
    is rejected (401/403) on the public catalog endpoint, retries once without auth
    and returns a non-fatal warning so the UI still displays Coursera courses.
    """
    url = f"{auth_cfg['base_url']}/{endpoint_path.lstrip('/')}"
    timeout = float(getattr(settings, "COURSERA_TIMEOUT_SECONDS", 15.0) or 15.0)
    headers = dict(auth_cfg["headers"])
    warning: Optional[str] = None

    try:
        resp = httpx.get(url, params=params, headers=headers, timeout=timeout)
        if resp.status_code in (401, 403) and "Authorization" in headers:
            warning = (
                f"Configured Coursera credential returned HTTP {resp.status_code}; "
                "using public Coursera catalog fallback."
            )
            logger.warning(warning)
            headers.pop("Authorization", None)
            resp = httpx.get(url, params=params, headers=headers, timeout=timeout)

        if resp.status_code == 404:
            return None, warning
        resp.raise_for_status()
        return resp.json(), warning
    except httpx.HTTPStatusError as exc:
        logger.warning("Coursera API HTTP %d on %s", exc.response.status_code, endpoint_path)
        return None, f"Coursera API returned HTTP {exc.response.status_code}"
    except Exception as exc:
        logger.warning("Coursera API request failed (%s): %s", endpoint_path, type(exc).__name__)
        return None, f"Coursera API unreachable ({type(exc).__name__})"


def _extract_partner_map(payload: Dict[str, Any]) -> Dict[str, str]:
    linked = payload.get("linked") or {}
    partners = linked.get("partners.v1") or []
    return {
        str(p["id"]): str(p["name"]).strip()
        for p in partners
        if isinstance(p, dict) and p.get("id") and p.get("name")
    }


def _infer_platform_track(course: Dict[str, Any]) -> str:
    text = f"{course.get('name', '')} {course.get('description', '')} {' '.join(course.get('domains') or [])}".lower()
    for track_id, meta in TRACK_QUERY_MAP.items():
        if any(kw in text for kw in meta.get("keywords", [])):
            return track_id
    return "python"


def _build_in_app_modules(course: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Generates structured in-app learning modules from a Coursera course's live metadata."""
    name = course.get("name") or "Course"
    desc = (course.get("description") or "").strip()
    partner = course.get("partner") or "Coursera Partner"
    domains = [str(d).replace("-", " ").title() for d in (course.get("domains") or [])]

    raw_points: List[str] = []
    for line in desc.splitlines():
        cleaned = line.strip().lstrip("•-*").strip()
        if len(cleaned) >= 18:
            raw_points.append(cleaned)
    if len(raw_points) < 3 and desc:
        import re as _re
        sentences = [s.strip() for s in _re.split(r"(?<=[.!?])\s+", desc) if len(s.strip()) >= 18]
        for s in sentences:
            if s not in raw_points:
                raw_points.append(s)

    if not raw_points:
        raw_points = [
            f"Foundations & core concepts of {name}.",
            f"Hands-on implementation patterns and real-world workflows taught by {partner}.",
            "Applied problem solving, best practices, and capstone review.",
        ]

    domain_label = ", ".join(domains[:3]) if domains else "Core Concepts"
    modules: List[Dict[str, Any]] = [
        {
            "module_num": 1,
            "title": f"Module 1: Foundations & Overview ({domain_label})",
            "summary": raw_points[0],
            "lessons": [
                {
                    "id": "m1-l1",
                    "title": f"Introduction to {name}",
                    "duration": "20 min",
                    "content": raw_points[0],
                    "takeaways": [
                        f"Understand the core scope and objectives of {name}.",
                        f"Review industry context from {partner}.",
                    ],
                },
                {
                    "id": "m1-l2",
                    "title": "Core Architecture & Mental Models",
                    "duration": "30 min",
                    "content": raw_points[1] if len(raw_points) > 1 else f"Explore key terminology, workflows, and foundational building blocks in {domain_label}.",
                    "takeaways": [
                        f"Identify essential concepts across {domain_label}.",
                        "Map course concepts to real-world engineering tasks.",
                    ],
                },
            ],
        },
        {
            "module_num": 2,
            "title": "Module 2: Applied Practice & Core Techniques",
            "summary": raw_points[2] if len(raw_points) > 2 else f"Apply {name} concepts through structured exercises.",
            "lessons": [
                {
                    "id": "m2-l1",
                    "title": "Hands-On Implementation Walkthrough",
                    "duration": "40 min",
                    "content": raw_points[2] if len(raw_points) > 2 else f"Step through practical examples and common pitfalls in {name}.",
                    "takeaways": [
                        "Apply core techniques step-by-step.",
                        "Verify understanding with guided platform exercises.",
                    ],
                },
                {
                    "id": "m2-l2",
                    "title": "Real-World Scenarios & Problem Solving",
                    "duration": "35 min",
                    "content": raw_points[3] if len(raw_points) > 3 else f"Analyze production scenarios and design trade-offs in {domain_label}.",
                    "takeaways": [
                        "Evaluate trade-offs and edge cases.",
                        "Connect theory to interview and workplace problems.",
                    ],
                },
            ],
        },
        {
            "module_num": 3,
            "title": "Module 3: Mastery, Review & Placement Readiness",
            "summary": f"Synthesize {name} concepts and validate readiness inside AI Recruiter.",
            "lessons": [
                {
                    "id": "m3-l1",
                    "title": "Capstone Synthesis & Key Takeaways",
                    "duration": "25 min",
                    "content": raw_points[4] if len(raw_points) > 4 else f"Review the end-to-end concepts covered in {name} and prepare for technical interviews.",
                    "takeaways": [
                        f"Summarize key outcomes from {name}.",
                        "Reinforce skills using the platform's Coding Lab & Mock Interviews.",
                    ],
                },
            ],
        },
    ]
    return modules


def fetch_course_by_slug(slug: str) -> Dict[str, Any]:
    """Fetches a single Coursera course by slug via `courses.v1?q=slug`."""
    clean_slug = (slug or "").strip().lower()
    if not clean_slug:
        return {"course": None, "warning": "Course slug is required"}

    auth_cfg = get_auth_config()
    if not auth_cfg["enabled"]:
        return {"course": None, "warning": "Coursera integration is disabled"}

    ttl = int(getattr(settings, "COURSERA_CACHE_TTL_SECONDS", 900) or 900)
    now = time.time()
    cached_entry = _SLUG_MEMORY_CACHE.get(clean_slug)
    if cached_entry and (now - cached_entry[0]) < ttl:
        c = cached_entry[1]
        if c and "modules" not in c:
            c["modules"] = _build_in_app_modules(c)
            c["recommended_track"] = _infer_platform_track(c)
        return {"course": c, "cached": True, "auth_mode": auth_cfg["auth_mode"]}

    redis_key = f"coursera:slug:{clean_slug}"
    redis_cached = cache_get_json(redis_key)
    if isinstance(redis_cached, dict) and redis_cached.get("slug"):
        if "modules" not in redis_cached:
            redis_cached["modules"] = _build_in_app_modules(redis_cached)
            redis_cached["recommended_track"] = _infer_platform_track(redis_cached)
        _SLUG_MEMORY_CACHE[clean_slug] = (now, redis_cached)
        return {"course": redis_cached, "cached": True, "auth_mode": auth_cfg["auth_mode"]}

    payload, warning = _request_coursera(
        "courses.v1",
        {
            "q": "slug",
            "slug": clean_slug,
            "fields": _COURSE_FIELDS,
            "includes": "partnerIds",
        },
        auth_cfg,
    )
    if not payload or not payload.get("elements"):
        _SLUG_MEMORY_CACHE[clean_slug] = (now, None)
        return {"course": None, "warning": warning, "auth_mode": auth_cfg["auth_mode"]}

    partner_map = _extract_partner_map(payload)
    course = _normalize_course(payload["elements"][0], partner_map)
    course["modules"] = _build_in_app_modules(course)
    course["recommended_track"] = _infer_platform_track(course)
    _SLUG_MEMORY_CACHE[clean_slug] = (now, course)
    cache_set_json(redis_key, course, ttl_seconds=ttl)
    return {"course": course, "warning": warning, "cached": False, "auth_mode": auth_cfg["auth_mode"]}


def _load_live_catalog_pages(max_pages: int = 4, page_size: int = 100) -> Tuple[List[Dict[str, Any]], int, Optional[str]]:
    """
    Loads up to `max_pages * page_size` courses from `courses.v1` with concurrent
    requests and TTL caching (in-memory + Redis).
    """
    auth_cfg = get_auth_config()
    ttl = int(getattr(settings, "COURSERA_CACHE_TTL_SECONDS", 900) or 900)
    now = time.time()

    with _LOCK:
        if _CATALOG_MEMORY_CACHE["courses"] and (now - _CATALOG_MEMORY_CACHE["fetched_at"]) < ttl:
            return list(_CATALOG_MEMORY_CACHE["courses"]), int(_CATALOG_MEMORY_CACHE["total"]), None

    redis_cached = cache_get_json("coursera:catalog:v1:pages4")
    if isinstance(redis_cached, dict) and redis_cached.get("courses"):
        with _LOCK:
            _CATALOG_MEMORY_CACHE["courses"] = redis_cached["courses"]
            _CATALOG_MEMORY_CACHE["total"] = redis_cached.get("total", len(redis_cached["courses"]))
            _CATALOG_MEMORY_CACHE["fetched_at"] = now
        return list(redis_cached["courses"]), int(redis_cached.get("total", len(redis_cached["courses"]))), None

    offsets = [i * page_size for i in range(max_pages)]
    results_by_offset: Dict[int, Dict[str, Any]] = {}
    warnings: List[str] = []

    def _fetch_page(start_offset: int) -> Tuple[int, Optional[Dict[str, Any]], Optional[str]]:
        payload, warn = _request_coursera(
            "courses.v1",
            {
                "fields": _COURSE_FIELDS,
                "includes": "partnerIds",
                "start": start_offset,
                "limit": page_size,
            },
            auth_cfg,
        )
        return start_offset, payload, warn

    with ThreadPoolExecutor(max_workers=min(4, max_pages)) as pool:
        futures = [pool.submit(_fetch_page, off) for off in offsets]
        for fut in as_completed(futures):
            off, payload, warn = fut.result()
            if warn:
                warnings.append(warn)
            if payload:
                results_by_offset[off] = payload

    courses: List[Dict[str, Any]] = []
    seen_ids = set()
    catalog_total = 0
    for off in sorted(results_by_offset.keys()):
        payload = results_by_offset[off]
        paging = payload.get("paging") or {}
        if paging.get("total"):
            catalog_total = max(catalog_total, int(paging["total"]))
        partner_map = _extract_partner_map(payload)
        for el in payload.get("elements") or []:
            norm = _normalize_course(el, partner_map)
            if norm["id"] and norm["id"] not in seen_ids:
                seen_ids.add(norm["id"])
                courses.append(norm)

    if courses:
        with _LOCK:
            _CATALOG_MEMORY_CACHE["courses"] = courses
            _CATALOG_MEMORY_CACHE["total"] = catalog_total or len(courses)
            _CATALOG_MEMORY_CACHE["fetched_at"] = now
        cache_set_json(
            "coursera:catalog:v1:pages4",
            {"courses": courses, "total": catalog_total or len(courses)},
            ttl_seconds=ttl,
        )

    warning_msg = warnings[0] if (warnings and not courses) else (warnings[0] if warnings else None)
    return courses, (catalog_total or len(courses)), warning_msg


def _fetch_track_slugs(slugs: List[str]) -> List[Dict[str, Any]]:
    if not slugs:
        return []
    found: List[Dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=min(4, len(slugs))) as pool:
        futures = {pool.submit(fetch_course_by_slug, slug): slug for slug in slugs}
        for fut in as_completed(futures):
            res = fut.result()
            course = res.get("course")
            if course:
                found.append(course)
    return found


def search_coursera_courses(
    query: str = "",
    track: str = "",
    domain: str = "",
    language: str = "en",
    limit: int = 12,
    offset: int = 0,
) -> Dict[str, Any]:
    """
    Searches live Coursera courses with track enrichment, keyword/domain scoring,
    language preference, and graceful caching/error metadata.
    """
    auth_cfg = get_auth_config()
    if not auth_cfg["enabled"]:
        return {
            "courses": [],
            "total_matched": 0,
            "catalog_total": 0,
            "source": "disabled",
            "auth_mode": auth_cfg["auth_mode"],
            "key_configured": auth_cfg["key_configured"],
            "warning": "Coursera integration is currently disabled (COURSERA_ENABLED=false).",
        }

    limit = max(1, min(int(limit or 12), 50))
    offset = max(0, int(offset or 0))
    clean_query = (query or "").strip().lower()
    clean_track = (track or "").strip().lower()
    clean_domain = (domain or "").strip().lower()
    clean_lang = (language or "en").strip().lower()

    # Direct full-catalog pagination when browsing all courses beyond the initial cached window
    if not clean_query and not clean_track and not clean_domain and offset >= 300:
        page_payload, page_warn = _request_coursera(
            "courses.v1",
            {
                "fields": _COURSE_FIELDS,
                "includes": "partnerIds",
                "start": offset,
                "limit": max(limit, 24),
            },
            auth_cfg,
        )
        if page_payload and page_payload.get("elements"):
            partner_map = _extract_partner_map(page_payload)
            raw_courses = [_normalize_course(el, partner_map) for el in page_payload["elements"]]
            if clean_lang and clean_lang != "all":
                filtered = [
                    c for c in raw_courses
                    if not c.get("languages") or clean_lang in [str(l).lower() for l in c["languages"]]
                ]
            else:
                filtered = raw_courses
            catalog_total = int((page_payload.get("paging") or {}).get("total") or len(filtered))
            return {
                "courses": filtered[:limit],
                "total_matched": catalog_total,
                "catalog_total": catalog_total,
                "source": "coursera_live_api",
                "auth_mode": auth_cfg["auth_mode"],
                "key_configured": auth_cfg["key_configured"],
                "client_credentials_configured": auth_cfg["client_credentials_configured"],
                "warning": page_warn,
            }

    catalog_courses, catalog_total, warning = _load_live_catalog_pages()

    # Determine keywords and flagship slugs for track or query
    track_meta = TRACK_QUERY_MAP.get(clean_track, {})
    slugs_to_fetch: List[str] = list(track_meta.get("slugs") or [])
    search_terms: List[str] = []

    if clean_query:
        search_terms.append(clean_query)
        search_terms.extend([t for t in clean_query.split() if len(t) >= 2])
        # Also pull matching track slugs if query directly mentions a track name
        for tk, meta in TRACK_QUERY_MAP.items():
            if tk in clean_query or any(kw in clean_query for kw in meta.get("keywords", [])[:2]):
                slugs_to_fetch.extend(meta.get("slugs", [])[:2])
    elif clean_track and track_meta:
        search_terms.extend(track_meta.get("keywords") or [])

    slug_courses = _fetch_track_slugs(list(dict.fromkeys(slugs_to_fetch))[:4]) if slugs_to_fetch else []

    # Merge flagship slug courses first, followed by catalog courses
    merged: List[Dict[str, Any]] = []
    seen = set()
    for c in slug_courses + catalog_courses:
        cid = c.get("id") or c.get("slug")
        if cid and cid not in seen:
            seen.add(cid)
            merged.append(c)

    scored: List[Tuple[int, Dict[str, Any]]] = []
    for c in merged:
        langs = [str(l).lower() for l in (c.get("languages") or [])]
        if clean_lang and clean_lang != "all" and langs and clean_lang not in langs:
            continue

        domains = [str(d).lower() for d in (c.get("domains") or [])]
        if clean_domain and clean_domain != "all":
            if not any(clean_domain in d for d in domains):
                continue

        name_l = (c.get("name") or "").lower()
        desc_l = (c.get("description") or "").lower()
        partner_l = (c.get("partner") or "").lower()
        domain_str = " ".join(domains)

        score = 0
        if c in slug_courses:
            score += 50

        if search_terms:
            if clean_query and clean_query in name_l:
                score += 40
            for term in search_terms:
                if term in name_l:
                    score += 15
                elif term in domain_str or term in partner_l:
                    score += 8
                elif term in desc_l:
                    score += 4
            if score == 0:
                continue
        else:
            score = 1

        scored.append((score, c))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    matched = [item[1] for item in scored]

    # If a specific search was too narrow on the sampled catalog, return flagship/English courses as fallback suggestions
    fallback_note = None
    if not matched and not clean_query and catalog_courses:
        matched = [
            c for c in catalog_courses
            if not clean_lang or clean_lang == "all" or clean_lang in [str(l).lower() for l in (c.get("languages") or [])]
        ]

    paginated = matched[offset:offset + limit]
    return {
        "courses": paginated,
        "total_matched": len(matched),
        "catalog_total": catalog_total,
        "source": "coursera_live_api" if (catalog_courses or slug_courses) else "unavailable",
        "auth_mode": auth_cfg["auth_mode"],
        "key_configured": auth_cfg["key_configured"],
        "client_credentials_configured": auth_cfg["client_credentials_configured"],
        "warning": warning or fallback_note,
    }


def get_coursera_status() -> Dict[str, Any]:
    """Returns non-secret Coursera integration configuration and live reachability status."""
    auth_cfg = get_auth_config()
    if not auth_cfg["enabled"]:
        return {
            "enabled": False,
            "connected": False,
            "auth_mode": auth_cfg["auth_mode"],
            "key_configured": auth_cfg["key_configured"],
            "client_credentials_configured": auth_cfg["client_credentials_configured"],
            "base_url": auth_cfg["base_url"],
            "catalog_total": 0,
            "message": "Coursera integration disabled.",
        }

    payload, warning = _request_coursera("courses.v1", {"limit": 1, "fields": "name,slug"}, auth_cfg)
    connected = bool(payload and "elements" in payload)
    total = int(((payload or {}).get("paging") or {}).get("total") or 0)
    return {
        "enabled": True,
        "connected": connected,
        "auth_mode": auth_cfg["auth_mode"],
        "key_configured": auth_cfg["key_configured"],
        "client_credentials_configured": auth_cfg["client_credentials_configured"],
        "base_url": auth_cfg["base_url"],
        "catalog_total": total,
        "warning": warning,
        "message": (
            f"Connected to Coursera API ({total:,} catalog courses available)"
            if connected
            else f"Coursera API connection issue: {warning or 'unknown error'}"
        ),
    }
