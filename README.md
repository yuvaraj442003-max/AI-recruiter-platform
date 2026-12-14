# AI Recruiter Platform

An all-in-one **Career Preparation, Campus Placement, and AI-Powered Hiring Platform** built with **FastAPI**, **PostgreSQL**, **Redis**, **Qdrant**, and a modular **HTML5 / Bootstrap 5 / JavaScript** frontend.

- **Repository:** https://github.com/yuvaraj442003-max/AI-recruiter-platform.git
- **Active Branch:** `feature/ui-theme-and-bugfixes`
- **Last Feature Push:** `2026-12-14 19:41:58 +0530` (commit `9f78307`)

---

## Core Features

### Candidate & Student Workspace
- **Resume Analyzer & ATS Scoring:** Upload resumes (`.pdf`, `.docx`, `.txt`), extract skills/experience, check ATS compatibility, and match against jobs using **Qdrant** vector embeddings (`sentence-transformers/all-MiniLM-L6-v2`).
- **AI Portfolio Builder (`portfolio-builder.html` & `portfolio.html`):** Auto-generates and customizes shareable public portfolios (`/portfolio.html?slug=...`) with **Signature Pro** themes (*Aurora Spotlight Bento*, *Product Case-Study Studio*, *Command Center IDE*, *Nordic Swiss Executive*), color palettes, Google Fonts, section reordering, availability badges, endorsements, HTML export, PDF/Print CV, and QR codes.
- **Learning Studio & Coursera Integration (`course-learning.html`, `coursera-course-view.html`):** Sequential roadmap unlocking, prescribed CS textbooks, timed milestone quizzes, and an embedded Coursera catalog with on-platform enrollment and progress persistence.
- **Placement Compass (`placement-compass.html`):**
  - *College Hub:* Placement probability predictor, company comparisons, Reddit/Glassdoor review summaries, hiring drives with Google Calendar & `.ics` download, mock test trajectory tracker, and document readiness checklist (persisted in PostgreSQL).
  - *School & Career Hub:* 10th/12th stream explorer, AI pathway recommender, entrance exam calendar, career positions, top colleges, and degree course comparisons.
- **Coding Assessments, Aptitude & Proctoring:** Role-specific coding problems, weekly aptitude sprints, consent tracking, and integrity/similarity checks.
- **AI Interviews:** Real-time WebSocket interview room, speech support, AI-generated questions (Gemini / template fallback), and calendar sync.

### Recruiter & Admin Workspace
- **Job & Application Management:** Post openings, manage applicants, and trigger status/interview emails via Brevo / SMTP.
- **Bulk Resume Upload & Smart Search:** Deduplicated bulk resume ingestion, multi-skill AND/OR search, and semantic vector matching.
- **Candidate Comparison & Talent Rediscovery:** Side-by-side candidate comparison and automatic rediscovery of strong past applicants.
- **Automated Screening, Scorecards & Analytics:** Screening Q&A sessions, structured interviewer scorecards, direct messaging, hiring analytics, and admin audit logs.

---

## Tech Stack
- **Frontend:** HTML5, CSS3, Bootstrap 5, Vanilla JavaScript (`ai-recruiter/frontend-html/`)
- **Backend:** Python, FastAPI, SQLAlchemy, Pydantic (`ai-recruiter/backend/`)
- **Databases & Caching:** PostgreSQL, Redis, Qdrant
- **AI & Auth:** Google Gemini, HuggingFace, Sentence-Transformers, JWT + Google OAuth

---

## Quick Start (Local Development)

### 1. Backend
```bash
cd ai-recruiter/backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
Serve `ai-recruiter/frontend-html` using any static server (e.g. VS Code Live Server on port `5500`/`5501` or `python -m http.server 5500` inside `ai-recruiter/frontend-html`), then open `index.html`.
