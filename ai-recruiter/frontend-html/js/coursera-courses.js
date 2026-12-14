/**
 * coursera-courses.js — Reusable Coursera Learning Courses Browser,
 * In-Platform Course Details Modal & Database-Backed Enrollment Flow.
 */
(function () {
  const COURSE_CACHE = new Map();
  const ENROLLED_MAP = new Map();

  function getAuthHeaders() {
    try {
      const tok = localStorage.getItem("token") || localStorage.getItem("access_token") || (typeof Session !== "undefined" && Session.getToken ? Session.getToken() : "");
      return tok ? { Authorization: `Bearer ${tok}` } : {};
    } catch (_) {
      return {};
    }
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function safeUrl(url) {
    if (!url) return "";
    try {
      const parsed = new URL(String(url), window.location.origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch (_) {}
    return "";
  }

  function getApiBase() {
    if (typeof API_BASE_URL !== "undefined" && API_BASE_URL) {
      return API_BASE_URL;
    }
    const loc = window.location;
    if (loc.port === "5500" || loc.port === "5501" || loc.port === "3000" || loc.port === "5173") {
      return "http://127.0.0.1:8000/api/v1";
    }
    return "/api/v1";
  }

  async function fetchCourseraJson(path) {
    const res = await fetch(`${getApiBase()}${path}`, { headers: getAuthHeaders() });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.message || payload?.detail || `HTTP ${res.status}`);
    }
    return payload;
  }

  async function postCourseraJson(path, body) {
    const res = await fetch(`${getApiBase()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(body || {}),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(payload?.message || payload?.detail || `HTTP ${res.status}`);
    }
    return payload;
  }

  async function loadEnrollments() {
    try {
      const res = await fetchCourseraJson("/coursera/enrollments");
      const map = res?.data?.enrollments || {};
      Object.entries(map).forEach(([slug, rec]) => {
        if (rec && rec.enrolled) ENROLLED_MAP.set(slug, rec);
      });
    } catch (_) {}
  }

  function ensureCourseDetailsModal() {
    let modalEl = document.getElementById("courseraCourseDetailModal");
    if (modalEl) return modalEl;

    modalEl = document.createElement("div");
    modalEl.className = "modal fade";
    modalEl.id = "courseraCourseDetailModal";
    modalEl.tabIndex = -1;
    modalEl.setAttribute("aria-hidden", "true");
    modalEl.innerHTML = `
      <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div class="modal-content border-0 shadow-lg overflow-hidden" style="border-radius: 20px;">
          <div class="position-relative" id="coursera-modal-hero" style="height: 200px; background: linear-gradient(135deg, #062126 0%, #0d9488 60%, #0284c7 100%);">
            <img id="coursera-modal-img" src="" alt="" class="w-100 h-100" style="object-fit: cover; opacity: 0.45; display: none;" />
            <div class="position-absolute inset-0 d-flex flex-column justify-content-end p-4" style="inset: 0; background: linear-gradient(180deg, rgba(6,33,38,0.25) 0%, rgba(6,33,38,0.92) 100%);">
              <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
                <span class="badge bg-info text-dark fw-bold rounded-pill px-3 py-1" id="coursera-modal-partner">Coursera Partner</span>
                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
              </div>
              <h4 class="fw-bold text-white mb-0" id="coursera-modal-title">Course Details</h4>
            </div>
          </div>
          <div class="modal-body p-4">
            <div class="d-flex flex-wrap gap-2 mb-3" id="coursera-modal-badges"></div>
            <h6 class="fw-bold text-dark mb-2">About This Course</h6>
            <p class="text-secondary mb-4" id="coursera-modal-description" style="line-height: 1.7; white-space: pre-line;"></p>
            <div id="coursera-modal-enroll-banner" class="alert alert-success py-2 px-3 rounded-3 small fw-semibold d-none mb-3">
              ✓ Enrolled in this course on AI Recruiter! Open the Course Workspace to track modules and lessons.
            </div>
            <div class="p-3 rounded-3 bg-light border d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2">
              <div class="small text-muted">
                <strong>In-Platform Learning Workspace:</strong>
                <div class="font-monospace text-primary text-truncate" style="max-width: 420px;" id="coursera-modal-url-preview"></div>
              </div>
              <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1">100% On-Platform</span>
            </div>
          </div>
          <div class="modal-footer border-top p-3 px-4 d-flex justify-content-between flex-wrap gap-2">
            <button type="button" class="btn btn-outline-secondary rounded-pill px-4 fw-semibold" data-bs-dismiss="modal">Close</button>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" id="coursera-modal-quick-enroll-btn" class="btn btn-warning text-dark rounded-pill px-4 py-2 fw-bold shadow-sm">
                🎓 Enroll Now
              </button>
              <a id="coursera-modal-enroll-btn" href="coursera-courses.html" class="btn btn-primary rounded-pill px-4 py-2 fw-bold shadow-sm d-inline-flex align-items-center gap-2">
                <span>📚 Open Course Workspace</span>
                <span>&rarr;</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function populateModal(course) {
    const modalEl = ensureCourseDetailsModal();
    const imgEl = modalEl.querySelector("#coursera-modal-img");
    const partnerEl = modalEl.querySelector("#coursera-modal-partner");
    const titleEl = modalEl.querySelector("#coursera-modal-title");
    const badgesEl = modalEl.querySelector("#coursera-modal-badges");
    const descEl = modalEl.querySelector("#coursera-modal-description");
    const urlPrevEl = modalEl.querySelector("#coursera-modal-url-preview");
    const enrollBtn = modalEl.querySelector("#coursera-modal-enroll-btn");
    const quickEnrollBtn = modalEl.querySelector("#coursera-modal-quick-enroll-btn");
    const enrollBanner = modalEl.querySelector("#coursera-modal-enroll-banner");

    const photo = safeUrl(course.photo_url);
    if (imgEl) {
      if (photo) {
        imgEl.src = photo;
        imgEl.alt = course.name || "Coursera Course";
        imgEl.style.display = "block";
      } else {
        imgEl.style.display = "none";
      }
    }
    if (partnerEl) partnerEl.textContent = course.partner || "Coursera Partner";
    if (titleEl) titleEl.textContent = course.name || "Coursera Course";
    if (descEl) descEl.textContent = course.description || course.short_description || "Explore this structured course on Coursera.";

    const badges = [];
    badges.push(`<span class="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill px-3 py-1">⏱️ ${escapeHtml(course.workload || "Self-paced")}</span>`);
    if (Array.isArray(course.languages) && course.languages.length) {
      badges.push(`<span class="badge bg-light text-dark border rounded-pill px-3 py-1">🌐 ${escapeHtml(course.languages.join(", ").toUpperCase())}</span>`);
    }
    if (Array.isArray(course.certificates) && course.certificates.length) {
      badges.push(`<span class="badge bg-warning-subtle text-dark border border-warning-subtle rounded-pill px-3 py-1">🏆 Certificate Available</span>`);
    }
    if (Array.isArray(course.domains)) {
      course.domains.slice(0, 4).forEach((d) => {
        badges.push(`<span class="badge bg-info-subtle text-info-emphasis border rounded-pill px-3 py-1">${escapeHtml(String(d).replace(/-/g, " "))}</span>`);
      });
    }
    if (badgesEl) badgesEl.innerHTML = badges.join("");

    const inAppUrl = course.slug
      ? `coursera-course-view.html?slug=${encodeURIComponent(course.slug)}`
      : (safeUrl(course.in_app_url) || "coursera-courses.html");
    if (urlPrevEl) urlPrevEl.textContent = `In-Platform Course Workspace (${course.slug || "coursera"})`;
    if (enrollBtn) {
      enrollBtn.href = inAppUrl;
      enrollBtn.removeAttribute("target");
      enrollBtn.removeAttribute("rel");
    }
    const isEnrolled = Boolean(course.slug && ENROLLED_MAP.has(course.slug));
    if (enrollBanner) enrollBanner.classList.toggle("d-none", !isEnrolled);
    if (quickEnrollBtn) {
      if (isEnrolled) {
        quickEnrollBtn.textContent = "✓ Enrolled on Platform";
        quickEnrollBtn.className = "btn btn-success rounded-pill px-4 py-2 fw-bold shadow-sm";
        quickEnrollBtn.disabled = true;
      } else {
        quickEnrollBtn.textContent = "🎓 Enroll Now";
        quickEnrollBtn.className = "btn btn-warning text-dark rounded-pill px-4 py-2 fw-bold shadow-sm";
        quickEnrollBtn.disabled = false;
        quickEnrollBtn.onclick = async () => {
          if (!course.slug) return;
          quickEnrollBtn.disabled = true;
          quickEnrollBtn.textContent = "Enrolling...";
          try {
            const res = await postCourseraJson("/coursera/enroll", {
              slug: course.slug,
              course_name: course.name,
              partner: course.partner,
            });
            const rec = res?.data?.enrollment || { slug: course.slug, enrolled: true };
            ENROLLED_MAP.set(course.slug, rec);
            try {
              const sk = `ar_coursera_progress_${course.slug}`;
              const prev = JSON.parse(localStorage.getItem(sk) || '{"completedIds":[]}');
              localStorage.setItem(sk, JSON.stringify({ ...prev, enrolled: true }));
            } catch (_) {}
            quickEnrollBtn.textContent = "✓ Enrolled on Platform";
            quickEnrollBtn.className = "btn btn-success rounded-pill px-4 py-2 fw-bold shadow-sm";
            if (enrollBanner) enrollBanner.classList.remove("d-none");
            document.querySelectorAll(`[data-coursera-slug="${CSS.escape(course.slug)}"] .coursera-enrolled-badge`).forEach((b) => b.classList.remove("d-none"));
          } catch (_) {
            quickEnrollBtn.disabled = false;
            quickEnrollBtn.textContent = "🎓 Enroll Now";
          }
        };
      }
    }
    return modalEl;
  }

  async function openCourseDetails(slugOrCourse) {
    let course = null;
    let slug = "";
    if (typeof slugOrCourse === "string") {
      slug = slugOrCourse;
      course = COURSE_CACHE.get(slug) || { slug, name: "Loading course details...", description: "Fetching course syllabus and details inside AI Recruiter..." };
    } else if (slugOrCourse && typeof slugOrCourse === "object") {
      course = slugOrCourse;
      slug = course.slug || "";
      if (slug) COURSE_CACHE.set(slug, course);
    }

    if (!course) return;
    const modalEl = populateModal(course);
    if (typeof bootstrap !== "undefined" && bootstrap.Modal) {
      bootstrap.Modal.getOrCreateInstance(modalEl).show();
    }

    if (slug) {
      try {
        const res = await fetchCourseraJson(`/coursera/course/${encodeURIComponent(slug)}`);
        const full = res?.data?.course;
        if (full) {
          COURSE_CACHE.set(slug, full);
          populateModal(full);
        }
      } catch (_) {}
    }
  }

  function renderCourseCardHtml(c) {
    if (c && c.slug) COURSE_CACHE.set(c.slug, c);
    const safePhoto = safeUrl(c.photo_url);
    const slugAttr = escapeHtml(c.slug || "");
    const inAppUrl = c.slug ? `coursera-course-view.html?slug=${encodeURIComponent(c.slug)}` : "coursera-courses.html";
    const certBadge = (Array.isArray(c.certificates) && c.certificates.length)
      ? `<span class="badge bg-warning-subtle text-dark border border-warning-subtle rounded-pill" style="font-size: 0.7rem;">🎓 Certificate</span>`
      : "";
    const langBadge = (Array.isArray(c.languages) && c.languages.length)
      ? `<span class="badge bg-light text-secondary border rounded-pill" style="font-size: 0.7rem;">${escapeHtml(String(c.languages[0]).toUpperCase())}</span>`
      : "";

    return `
      <div class="col-md-6 col-xl-4">
        <div class="card border-0 shadow-sm h-100 overflow-hidden coursera-clickable-card"
             role="button"
             tabindex="0"
             data-coursera-slug="${slugAttr}"
             style="border-radius: 18px; border: 1px solid #e2e8f0 !important; cursor: pointer; transition: transform 0.2s ease, box-shadow 0.2s ease;">
          <div class="position-relative" style="height: 165px; background: linear-gradient(135deg, #062126 0%, #0d9488 100%);">
            ${safePhoto
              ? `<img src="${escapeHtml(safePhoto)}" alt="${escapeHtml(c.name)}" class="w-100 h-100" style="object-fit: cover;" loading="lazy" onerror="this.style.display='none'" />`
              : `<div class="w-100 h-100 d-flex align-items-center justify-content-center text-white fs-1">🌐</div>`}
            <span class="badge bg-dark bg-opacity-75 text-white position-absolute top-0 start-0 m-2 px-2.5 py-1 rounded-pill" style="font-size: 0.7rem;">Coursera</span>
            <span class="coursera-enrolled-badge badge bg-success text-white position-absolute top-0 end-0 m-2 px-2.5 py-1 rounded-pill ${c.slug && ENROLLED_MAP.has(c.slug) ? "" : "d-none"}" style="font-size: 0.7rem;">✓ Enrolled</span>
          </div>
          <div class="card-body d-flex flex-column p-3.5">
            <div class="d-flex align-items-center justify-content-between gap-2 mb-2 flex-wrap">
              <span class="badge bg-primary-subtle text-primary rounded-pill fw-semibold" style="font-size: 0.72rem; max-width: 72%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(c.partner || "Coursera Partner")}</span>
              <div class="d-flex gap-1">${certBadge}${langBadge}</div>
            </div>
            <h6 class="fw-bold text-dark mb-2" style="line-height: 1.35;">${escapeHtml(c.name)}</h6>
            <p class="text-secondary small mb-3 flex-grow-1" style="font-size: 0.82rem; line-height: 1.45;">
              ${escapeHtml(c.short_description || c.description || "Structured online course from Coursera.")}
            </p>
            <div class="d-flex align-items-center justify-content-between pt-2 border-top mt-auto gap-2 flex-wrap">
              <span class="text-muted small fw-medium" style="font-size: 0.76rem;">⏱️ ${escapeHtml(c.workload || "Self-paced")}</span>
              <div class="d-flex gap-1.5">
                <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-2.5 fw-semibold coursera-details-btn" data-coursera-slug="${slugAttr}">
                  Details
                </button>
                <a href="${escapeHtml(inAppUrl)}" onclick="event.stopPropagation();" class="btn btn-sm btn-primary rounded-pill px-3 fw-semibold">
                  Open Course &rarr;
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindCardClicks(gridEl) {
    if (!gridEl || gridEl.dataset.courseraBound === "1") return;
    gridEl.dataset.courseraBound = "1";
    gridEl.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const detailsButton = e.target.closest(".coursera-details-btn");
      if (detailsButton) {
        e.preventDefault();
        e.stopPropagation();
        const detailSlug = detailsButton.getAttribute("data-coursera-slug");
        if (detailSlug) openCourseDetails(detailSlug);
        return;
      }
      const card = e.target.closest("[data-coursera-slug]");
      if (card) {
        const slug = card.getAttribute("data-coursera-slug");
        if (slug) window.location.assign(`coursera-course-view.html?slug=${encodeURIComponent(slug)}`);
      }
    });
    gridEl.addEventListener("keydown", (e) => {
      if ((e.key !== "Enter" && e.key !== " ") || e.target.closest("a, button")) return;
      const card = e.target.closest("[data-coursera-slug]");
      const slug = card?.getAttribute("data-coursera-slug");
      if (!slug) return;
      e.preventDefault();
      window.location.assign(`coursera-course-view.html?slug=${encodeURIComponent(slug)}`);
    });
  }

  function mount(containerId, options = {}) {
    const root = document.getElementById(containerId);
    if (!root) return;

    const uid = containerId.replace(/[^a-zA-Z0-9_-]/g, "");
    const state = {
      query: options.initialQuery || "",
      track: options.initialTrack || "",
      language: "en",
      offset: 0,
      limit: options.limit || 12,
      totalMatched: 0,
      courses: [],
    };

    root.innerHTML = `
      <div class="card border-0 mb-4 p-4 shadow-sm text-white position-relative overflow-hidden" style="border-radius: 20px; background: linear-gradient(135deg, #062126 0%, #0d9488 55%, #0284c7 100%);">
        <div class="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3">
          <div>
            <div class="d-flex align-items-center gap-2 mb-2 flex-wrap">
              <span class="badge bg-white text-primary fw-bold px-3 py-1 rounded-pill">🌐 Coursera Learning Courses</span>
              <span class="badge bg-success-subtle text-success border border-success-subtle px-2.5 py-1 rounded-pill small fw-semibold" id="${uid}-status">Loading Coursera Catalog...</span>
            </div>
            <h3 class="fw-bold mb-1 text-white">${escapeHtml(options.title || "Explore Available Coursera Courses")}</h3>
            <p class="mb-0 text-light opacity-90 small" style="max-width: 720px;">
              Click any course to inspect syllabus details, enroll directly inside AI Recruiter, and complete modules without leaving the platform.
            </p>
          </div>
          <div class="d-flex gap-2 flex-wrap" style="min-width: 280px;">
            <input type="text" id="${uid}-search" class="form-control rounded-pill px-3" placeholder="Search courses (Python, AWS, ML)..." />
            <button type="button" id="${uid}-search-btn" class="btn btn-warning text-dark fw-bold rounded-pill px-4 flex-shrink-0">Search</button>
          </div>
        </div>
      </div>

      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div class="d-flex flex-wrap gap-2" id="${uid}-filters">
          <button type="button" class="btn btn-sm btn-outline-primary active rounded-pill px-3 fw-semibold" data-track="">All Courses</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="python">🐍 Python</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="java">☕ Java</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="ai_ml">🤖 AI &amp; ML</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="data_science">📊 Data Science</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="aws">🚀 AWS &amp; Cloud</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="cybersecurity">🛡️ Cybersecurity</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="web_dev">🌐 Web Dev</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="devops">🔄 DevOps</button>
          <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" data-track="sql_db">🗄️ SQL &amp; DB</button>
        </div>
        <div class="d-flex align-items-center gap-2">
          <span class="small text-muted fw-semibold" id="${uid}-meta">Loading...</span>
          <select id="${uid}-lang" class="form-select form-select-sm rounded-pill" style="width: auto;">
            <option value="en" selected>English</option>
            <option value="all">All Languages</option>
          </select>
        </div>
      </div>

      <div class="row g-4" id="${uid}-grid"></div>
      <div class="text-center mt-4" id="${uid}-more-wrap" style="display: none;">
        <button type="button" class="btn btn-outline-primary rounded-pill px-4 fw-bold" id="${uid}-more-btn">Load More Coursera Courses</button>
      </div>
    `;

    const gridEl = document.getElementById(`${uid}-grid`);
    const statusEl = document.getElementById(`${uid}-status`);
    const metaEl = document.getElementById(`${uid}-meta`);
    const moreWrap = document.getElementById(`${uid}-more-wrap`);
    const moreBtn = document.getElementById(`${uid}-more-btn`);
    const searchInput = document.getElementById(`${uid}-search`);
    const searchBtn = document.getElementById(`${uid}-search-btn`);
    const langSelect = document.getElementById(`${uid}-lang`);
    const filtersEl = document.getElementById(`${uid}-filters`);

    bindCardClicks(gridEl);

    async function load(append = false) {
      if (!append) {
        gridEl.innerHTML = `<div class="col-12 text-center py-5 text-muted"><div class="spinner-border text-primary mb-2"></div><div>Fetching live Coursera courses...</div></div>`;
      } else if (moreBtn) {
        moreBtn.disabled = true;
        moreBtn.textContent = "Loading...";
      }

      try {
        const qs = new URLSearchParams({
          query: state.query,
          track: state.track,
          language: state.language,
          limit: String(state.limit),
          offset: String(state.offset),
        });
        const res = await fetchCourseraJson(`/coursera/courses?${qs.toString()}`);
        const data = res?.data || {};
        const items = Array.isArray(data.courses) ? data.courses : [];
        state.totalMatched = Number(data.total_matched || items.length || 0);
        state.courses = append ? state.courses.concat(items) : items;

        if (statusEl) {
          const total = Number(data.catalog_total || 0);
          statusEl.textContent = data.source === "coursera_live_api"
            ? `Live Coursera API • ${total.toLocaleString()} Courses Available`
            : (data.warning || "Coursera Unavailable");
        }
        if (metaEl) {
          metaEl.textContent = `Showing ${state.courses.length} of ${state.totalMatched.toLocaleString()} courses`;
        }

        if (!state.courses.length) {
          gridEl.innerHTML = `<div class="col-12 text-center py-4 text-muted">No matching Coursera courses found. Try another keyword or click All Courses.</div>`;
        } else {
          gridEl.innerHTML = state.courses.map(renderCourseCardHtml).join("");
        }

        if (moreWrap && moreBtn) {
          moreBtn.disabled = false;
          moreBtn.textContent = "Load More Coursera Courses";
          moreWrap.style.display = state.courses.length < state.totalMatched ? "block" : "none";
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = "API Connection Error";
        gridEl.innerHTML = `<div class="col-12"><div class="alert alert-warning rounded-4 mb-0">Could not load Coursera courses: ${escapeHtml(err.message)}</div></div>`;
      }
    }

    if (searchBtn) {
      searchBtn.addEventListener("click", () => {
        state.query = searchInput ? searchInput.value.trim() : "";
        state.language = langSelect ? langSelect.value : "en";
        state.offset = 0;
        load(false);
      });
    }
    if (searchInput) {
      searchInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          state.query = searchInput.value.trim();
          state.offset = 0;
          load(false);
        }
      });
    }
    if (langSelect) {
      langSelect.addEventListener("change", () => {
        state.language = langSelect.value;
        state.offset = 0;
        load(false);
      });
    }
    if (filtersEl) {
      filtersEl.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-track]");
        if (!btn) return;
        filtersEl.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.track = btn.getAttribute("data-track") || "";
        state.offset = 0;
        load(false);
      });
    }
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        state.offset += state.limit;
        load(true);
      });
    }

    loadEnrollments().then(() => load(false));
  }

  window.CourseraCatalogWidget = {
    mount,
    openCourseDetails,
    renderCourseCardHtml,
    bindCardClicks,
  };
})();
