/**
 * recruiter-navbar.js — Converts the Recruiter Sidebar into a modern,
 * cleanly separated Top Navigation Bar matching the Candidate Dashboard navbar.
 */
(function () {
  function initRecruiterTopNavbar() {
    const path = (window.location.pathname.split("/").pop() || "recruiter-portal.html").toLowerCase();

    let sidebar = document.querySelector("nav.recruiter-sidebar");
    // On messages.html, convert #unified-messages-sidebar if user is recruiter/company_admin
    if (!sidebar && path === "messages.html" && typeof Session !== "undefined") {
      const user = Session.getUser();
      if (user && (user.role === "recruiter" || user.role === "company_admin")) {
        sidebar = document.querySelector("nav#unified-messages-sidebar");
      }
    }
    if (!sidebar) return;

    const wrapper = sidebar.parentElement;
    if (wrapper && wrapper.classList.contains("d-flex")) {
      wrapper.classList.add("ar-topnav-shell");
    }

    const SECTIONS = [
      {
        id: "jobs-hiring",
        label: "Jobs & Hiring",
        icon: "💼",
        items: [
          { href: "post-job.html", icon: "➕", label: "Post a Job" },
          { href: "my-jobs.html", icon: "💼", label: "Manage Jobs" },
          { href: "upload.html", icon: "📤", label: "Bulk Upload Resumes" },
        ],
      },
      {
        id: "talent-discovery",
        label: "Talent Discovery",
        icon: "🔍",
        items: [
          { href: "smart-search.html", icon: "🔍", label: "Smart Search" },
          { href: "talent-rediscovery.html", icon: "✨", label: "Talent Rediscovery" },
          { href: "messages.html", icon: "💬", label: "Messages & Chat" },
        ],
      },
      {
        id: "student-insights",
        label: "Candidate & Student Hub",
        icon: "🎯",
        items: [
          { href: "recruiter-dashboard.html#candidate-dashboard-guide-section", icon: "🎯", label: "Candidate Dashboard Guide" },
          { href: "recruiter-dashboard.html#candidate-learning-section", icon: "🎓", label: "Student Learning Monitor" },
        ],
      },
      {
        id: "assessments-account",
        label: "Assessments & Account",
        icon: "⚙️",
        items: [
          { href: "coding-question-management.html", icon: "💻", label: "Coding Question Bank" },
          { href: "recruiter-calendar.html", icon: "📅", label: "Recruiter Calendar" },
          { href: "recruiter-profile.html", icon: "👤", label: "Recruiter Profile" },
        ],
      },
    ];

    const isHomeActive = path === "recruiter-portal.html";
    const isDashActive = path === "recruiter-dashboard.html";

    const sectionHtml = SECTIONS.map((sec, idx) => {
      const hasActive = sec.items.some((item) => item.href.split("#")[0].toLowerCase() === path && !isDashActive);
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
          </a>
          <ul class="dropdown-menu ar-topnav-dropdown shadow-lg" aria-labelledby="topnav-${sec.id}">
            <li class="px-3 py-1.5 small fw-bold text-uppercase ar-topnav-dropdown-header">${sec.label}</li>
            ${dropdownItems}
          </ul>
        </li>
        ${dividerHtml}
      `;
    }).join("");

    const existingId = sidebar.id || "recruiter-top-navbar";
    sidebar.id = existingId;
    sidebar.className = "navbar navbar-expand-lg sticky-top ar-candidate-topnav ar-recruiter-topnav";
    sidebar.removeAttribute("style");

    sidebar.innerHTML = `
      <div class="container-fluid px-3 px-lg-4">
        <a href="recruiter-portal.html" class="navbar-brand d-flex align-items-center gap-2 fw-bold me-3">
          <span class="ar-topnav-brand-icon ar-topnav-brand-icon-recruiter">💼</span>
          <span class="ar-topnav-brand-text">Recruiter Portal</span>
        </a>

        <button class="navbar-toggler border-0 shadow-none" type="button" data-bs-toggle="collapse" data-bs-target="#arRecruiterTopNavCollapse" aria-controls="arRecruiterTopNavCollapse" aria-expanded="false" aria-label="Toggle navigation">
          <span class="navbar-toggler-icon"></span>
        </button>

        <div class="collapse navbar-collapse" id="arRecruiterTopNavCollapse">
          <ul class="navbar-nav me-auto align-items-lg-center gap-1 my-2 my-lg-0">
            <li class="nav-item">
              <a href="recruiter-portal.html" class="nav-link ar-topnav-link ${isHomeActive ? "active" : ""}">
                <span>🏠</span><span>Home</span>
              </a>
            </li>
            <li class="nav-item">
              <a href="recruiter-dashboard.html" class="nav-link ar-topnav-link ${isDashActive ? "active" : ""}">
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

    const logoutBtn = sidebar.querySelector("#logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", (e) => {
        e.preventDefault();
        if (typeof authAPI !== "undefined" && authAPI.logout) authAPI.logout();
        else if (typeof Session !== "undefined" && Session.clear) Session.clear();
        window.location.href = "index.html";
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRecruiterTopNavbar);
  } else {
    initRecruiterTopNavbar();
  }
})();
