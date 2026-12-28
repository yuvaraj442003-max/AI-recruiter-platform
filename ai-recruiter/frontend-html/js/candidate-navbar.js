/**
 * candidate-navbar.js — Converts the Candidate Sidebar into a modern,
 * cleanly separated Top Navigation Bar with 4 organized sections:
 *   1. Career Guidance
 *   2. Interview Process
 *   3. Placement Compass
 *   4. Learning
 */
(function () {
  function initCandidateTopNavbar() {
    const sidebar = document.querySelector("nav.candidate-sidebar");
    if (!sidebar) return;

    // On messages.html, keep recruiter sidebar as-is if logged-in user is recruiter
    const path = (window.location.pathname.split("/").pop() || "candidate-portal.html").toLowerCase();
    if (path === "messages.html" && typeof Session !== "undefined") {
      const user = Session.getUser();
      if (user && (user.role === "recruiter" || user.role === "company_admin" || user.role === "admin")) {
        return;
      }
    }

    const wrapper = sidebar.parentElement;
    if (wrapper && wrapper.classList.contains("d-flex")) {
      wrapper.classList.add("ar-topnav-shell");
    }

    const SECTIONS = [
      {
        id: "career-guidance",
        label: "Career Guidance",
        icon: "🧭",
        items: [
          { href: "jobs.html", icon: "🔍", label: "Find Jobs & Drives" },
          { href: "my-applications.html", icon: "📑", label: "My Applications" },
          { href: "upload-resume.html", icon: "📄", label: "Resume & ATS Score" },
          { href: "portfolio-builder.html", icon: "✨", label: "Portfolio Builder" },
          { href: "messages.html", icon: "💬", label: "Messages & Chat" },
        ],
      },
      {
        id: "interview-process",
        label: "Interview Process",
        icon: "🎙️",
        items: [
          { href: "interview.html", icon: "🎙️", label: "Mock Interviews" },
          { href: "coding-assessment.html", icon: "💻", label: "Coding Lab (DSA)" },
          { href: "aptitude-test.html", icon: "🧠", label: "Aptitude & Tests" },
        ],
      },
      {
        id: "placement-compass",
        label: "Placement Compass",
        icon: "🎯",
        badge: "NEW",
        items: [
          { href: "placement-compass.html", icon: "🧭", label: "Placement Compass Hub" },
          { href: "placement-compass.html#school", icon: "🏫", label: "School Career Guide (10th & 12th)" },
          { href: "placement-compass.html#college", icon: "🎓", label: "Campus Placement & Predictor" },
        ],
      },
      {
        id: "learning",
        label: "Learning",
        icon: "📚",
        items: [
          { href: "course-learning.html", icon: "📚", label: "Course Learning Studio" },
          { href: "course-learning.html#tab-ai-course-assistant-pane", icon: "🤖", label: "AI Course Generator" },
          { href: "python-course-learning.html", icon: "🐍", label: "Python Mastery Track" },
          { href: "study-materials.html", icon: "🎓", label: "Campus Hub & Textbooks" },
        ],
      },
    ];

    const isHomeActive = path === "candidate-portal.html";
    const isDashActive = path === "candidate-dashboard.html";

    const sectionHtml = SECTIONS.map((sec, idx) => {
      if (sec.id === "learning") {
        const isLearnActive = path === "course-learning.html" || path === "python-course-learning.html" || path === "study-materials.html";
        return `
          <li class="nav-item ar-topnav-group">
            <a class="nav-link ar-topnav-section-btn ${isLearnActive ? "active" : ""}"
               href="course-learning.html" id="topnav-learning">
              <span>${sec.icon}</span>
              <span>${sec.label}</span>
            </a>
          </li>
        `;
      }
      const hasActive = sec.items.some((item) => item.href.split("#")[0].toLowerCase() === path);
      const badgeHtml = sec.badge
        ? `<span class="badge bg-warning text-dark rounded-pill ms-1" style="font-size: 0.62rem; font-weight: 700;">${sec.badge}</span>`
        : "";

      const dropdownItems = sec.items
        .map((item) => {
          const itemFile = item.href.split("#")[0].toLowerCase();
          const isExact = itemFile === path && !item.href.includes("#");
          return `
            <li>
              <a class="dropdown-item ar-topnav-dropdown-item ${isExact ? "active" : ""}" href="${item.href}">
                <span class="ar-topnav-item-icon">${item.icon}</span>
                <span>${item.label}</span>
              </a>
            </li>
          `;
        })
        .join("");

      const dividerHtml = idx < SECTIONS.length - 1 ? `<li class="d-none d-lg-flex align-items-center"><span class="ar-nav-divider"></span></li>` : "";

      return `
        <li class="nav-item dropdown ar-topnav-group">
          <a class="nav-link dropdown-toggle ar-topnav-section-btn ${hasActive ? "active" : ""}"
             href="#" id="topnav-${sec.id}" role="button" data-bs-toggle="dropdown" aria-expanded="false">
            <span>${sec.icon}</span>
            <span>${sec.label}</span>
            ${badgeHtml}
          </a>
          <ul class="dropdown-menu ar-topnav-dropdown shadow-lg" aria-labelledby="topnav-${sec.id}">
            <li class="px-3 py-1.5 small fw-bold text-uppercase ar-topnav-dropdown-header">${sec.label}</li>
            ${dropdownItems}
          </ul>
        </li>
        ${dividerHtml}
      `;
    }).join("");

    // Preserve ID if present (e.g. coding-assessment.html uses #candidate-portal-nav)
    const existingId = sidebar.id || "candidate-top-navbar";
    sidebar.id = existingId;
    sidebar.className = "navbar navbar-expand-lg sticky-top ar-candidate-topnav";
    sidebar.removeAttribute("style");

    sidebar.innerHTML = `
      <div class="container-fluid px-3 px-lg-4">
        <a href="candidate-portal.html" class="navbar-brand d-flex align-items-center gap-2 fw-bold me-3">
          <span class="ar-topnav-brand-icon">👨‍💻</span>
          <span class="ar-topnav-brand-text">Candidate Portal</span>
        </a>

        <button class="navbar-toggler border-0 shadow-none" type="button" data-bs-toggle="collapse" data-bs-target="#arCandidateTopNavCollapse" aria-controls="arCandidateTopNavCollapse" aria-expanded="false" aria-label="Toggle navigation">
          <span class="navbar-toggler-icon"></span>
        </button>

        <div class="collapse navbar-collapse" id="arCandidateTopNavCollapse">
          <ul class="navbar-nav me-auto align-items-lg-center gap-1 my-2 my-lg-0">
            <li class="nav-item">
              <a href="candidate-portal.html" class="nav-link ar-topnav-link ${isHomeActive ? "active" : ""}">
                <span>🏠</span><span>Home</span>
              </a>
            </li>
            <li class="nav-item">
              <a href="candidate-dashboard.html" class="nav-link ar-topnav-link ${isDashActive ? "active" : ""}">
                <span>📊</span><span>Dashboard</span>
              </a>
            </li>
            <li class="d-none d-lg-flex align-items-center"><span class="ar-nav-divider"></span></li>
            ${sectionHtml}
          </ul>

          <div class="d-flex align-items-center gap-2 pt-2 pt-lg-0 border-top border-lg-0">
            <button id="logout-btn" type="button" class="btn btn-sm btn-outline-secondary rounded-pill px-3 fw-semibold ar-topnav-logout">
              Log out
            </button>
          </div>
        </div>
      </div>
    `;

    // Wire logout button cleanly to redirect to landing page (index.html)
    const logoutBtn = sidebar.querySelector("#logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", (e) => {
        e.preventDefault();
        if (typeof authAPI !== "undefined" && authAPI.logout) authAPI.logout();
        else if (typeof Session !== "undefined" && Session.clear) Session.clear();
        window.location.href = "index.html";
      });
    }
    window.addEventListener("ar:learning-onboarded", () => {
      try { localStorage.setItem("ar_learning_onboarded", "1"); } catch (_) {}
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCandidateTopNavbar);
  } else {
    initCandidateTopNavbar();
  }
})();
