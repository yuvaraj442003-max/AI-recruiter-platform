/**
 * course-learning.js — Course Learning Studio & All Topics Directory
 * Systematically displays all topics of the selected course, from fundamentals to advanced concepts,
 * with real-world practical project applications, working code walkthroughs, and knowledge checks.
 */

if (typeof window.escapeHtml !== "function") {
  window.escapeHtml = function (str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };
}
var escapeHtml = window.escapeHtml;

(function () {
  let activeCourseId = "python";
  let curriculumData = null;
  let allTopicsList = [];
  let currentModuleIdx = 0;
  let currentTopicIdx = 0;
  let completedTopics = [];
  let activeFilterStage = "all";

  const ALL_TRACKS = [
    { id: "python", name: "Python Full-Stack", icon: "🐍", badge: "Core & Fast-Track" },
    { id: "java", name: "Java Programming", icon: "☕", badge: "Most Popular for Placements" },
    { id: "dsa", name: "DSA Placement Mastery", icon: "⚡", badge: "Placement Essential" },
    { id: "web_dev", name: "Full-Stack Web Dev", icon: "🌐", badge: "High Demand" },
    { id: "ai_ml", name: "Machine Learning & Data Science", icon: "📊", badge: "Future-Ready Tech" },
    { id: "data_science", name: "Data Science", icon: "📊", badge: "High Salary Roles" },
    { id: "cloud_computing", name: "Cloud Computing", icon: "☁️", badge: "Cloud Architect Track" },
    { id: "aws", name: "AWS (Amazon Web Services)", icon: "🚀", badge: "Top Cloud Certification" },
    { id: "cybersecurity", name: "Cybersecurity", icon: "🛡️", badge: "High Demand Security" },
    { id: "devops", name: "DevOps", icon: "🔄", badge: "CI/CD & Kubernetes Mastery" },
    { id: "sql_db", name: "SQL & Database Management", icon: "🗄️", badge: "Core Placement Skill" },
    { id: "gen_ai", name: "Generative Systems & Neural Networks", icon: "✨", badge: "Cutting-Edge & High Salary" },
    { id: "deep_learning", name: "Deep Learning", icon: "🧠", badge: "Advanced Neural Research" },
    { id: "software_testing", name: "Software Testing & QA", icon: "🧪", badge: "QA Automation & SDET" },
  ];

  function activateAiAssistantTabIfRequested() {
    const urlParams = new URLSearchParams(window.location.search);
    if (window.location.hash !== "#tab-ai-course-assistant-pane" && urlParams.get("assistant") !== "true") {
      return;
    }
    const aiTabBtn = document.getElementById("tab-ai-course-assistant-btn");
    const aiPane = document.getElementById("tab-ai-course-assistant-pane");
    if (aiTabBtn && typeof bootstrap !== "undefined" && bootstrap.Tab) {
      bootstrap.Tab.getOrCreateInstance(aiTabBtn).show();
    } else if (aiTabBtn && aiPane) {
      document.querySelectorAll("#courseModeTabs .nav-link").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll("#courseModeTabsContent .tab-pane").forEach((p) => p.classList.remove("show", "active"));
      aiTabBtn.classList.add("active");
      aiPane.classList.add("show", "active");
    }
    initAiCourseAssistant();
  }

  async function initLearningOnboardingGate() {
    const gateEl = document.getElementById("learning-onboarding-gate");
    const tabsWrap = document.querySelector(".course-mode-tabs-wrapper");
    const tabsContent = document.getElementById("courseModeTabsContent");
    const analysisBox = document.getElementById("onboarding-resume-analysis-box");
    const gapMatrix = document.getElementById("onboarding-gap-matrix");
    const topicBadge = document.getElementById("onboarding-topic-badge");
    const chatBox = document.getElementById("onboarding-chat-box");
    const inputEl = document.getElementById("onboarding-chat-input");
    const sendBtn = document.getElementById("btn-onboarding-send");
    const genBtn = document.getElementById("btn-onboarding-generate");
    const reanalyzeBtn = document.getElementById("btn-onboarding-reanalyze");
    const stepBadge = document.getElementById("onboarding-step-badge");
    if (!gateEl || !api?.student?.getLearningOnboardingStatus) return false;

    let statusData = null;
    try {
      const res = await api.student.getLearningOnboardingStatus();
      statusData = res?.data || null;
    } catch (_) {
      return false;
    }
    if (!statusData) return false;

    const urlParams = new URLSearchParams(window.location.search);
    const forceOnboarding = urlParams.get("onboarding") === "1";

    if (statusData.onboarding_completed && !forceOnboarding) {
      try { localStorage.setItem("ar_learning_onboarded", "1"); } catch (_) {}
      window.dispatchEvent(new Event("ar:learning-onboarded"));
      gateEl.classList.add("d-none");
      if (tabsWrap) tabsWrap.classList.remove("d-none");
      if (tabsContent) tabsContent.classList.remove("d-none");
      if (!urlParams.get("course") && !urlParams.get("subject") && statusData.active_custom_course_id) {
        activeCourseId = statusData.active_custom_course_id;
      }
      return false;
    }

    // First-time, newly updated resume, or explicit ?onboarding=1: show onboarding gate and hide full Learning tabs
    try { localStorage.removeItem("ar_learning_onboarded"); } catch (_) {}
    gateEl.classList.remove("d-none");
    if (tabsWrap) tabsWrap.classList.add("d-none");
    if (tabsContent) tabsContent.classList.add("d-none");

    if (forceOnboarding && (statusData.onboarding_completed || statusData.assessment?.completed || statusData.assessment?.current_question?.id !== "q1")) {
      try {
        const freshRes = await api.student.analyzeResumeForLearning({ reset_onboarding: true });
        if (freshRes?.data) {
          statusData.resume_analysis = freshRes.data;
          if (freshRes.data.assessment) statusData.assessment = freshRes.data.assessment;
          statusData.onboarding_completed = false;
        }
      } catch (_) {}
    }

    function renderAnalysis(a) {
      if (!analysisBox) return;
      if (!a) {
        analysisBox.innerHTML = `<div class="small text-muted">Loading profile details...</div>`;
        return;
      }
      const skillsHtml = (a.skills || []).map((s) => `<span class="badge bg-primary-subtle text-primary rounded-pill me-1 mb-1">${escapeHtml(s)}</span>`).join("");
      const langsHtml = (a.programming_languages || []).map((l) => `<span class="badge bg-info-subtle text-info-emphasis rounded-pill me-1 mb-1">${escapeHtml(l)}</span>`).join("");
      const areasHtml = (a.knowledge_areas || []).map((k) => `<span class="badge bg-secondary-subtle text-dark rounded-pill me-1 mb-1">${escapeHtml(k)}</span>`).join("");
      const projectsHtml = (a.projects || []).map((p) => `<li>${escapeHtml(p)}</li>`).join("");
      const strengthsHtml = (a.strengths || []).map((s) => `<li>${escapeHtml(s)}</li>`).join("");
      const gapsHtml = (a.knowledge_gaps || []).map((g) => `<li>${escapeHtml(g)}</li>`).join("");
      analysisBox.innerHTML = `
        ${a.candidate_name ? `<div class="mb-1"><strong>Name:</strong> ${escapeHtml(a.candidate_name)}</div>` : ""}
        ${a.email ? `<div class="mb-1"><strong>Email:</strong> ${escapeHtml(a.email)}</div>` : ""}
        ${a.phone || a.location ? `<div class="mb-2"><strong>Contact:</strong> ${escapeHtml([a.phone, a.location].filter(Boolean).join(" · "))}</div>` : ""}
        <div class="mb-2"><strong>Education:</strong> ${escapeHtml(a.education || "N/A")}</div>
        <div class="mb-2"><strong>Experience:</strong> ${escapeHtml(a.experience || "N/A")}</div>
        ${a.certifications ? `<div class="mb-2"><strong>Certifications:</strong> ${escapeHtml(String(a.certifications))}</div>` : ""}
        ${langsHtml ? `<div class="mb-2"><strong>Programming Languages:</strong><div class="mt-1">${langsHtml}</div></div>` : ""}
        ${areasHtml ? `<div class="mb-2"><strong>Knowledge Areas:</strong><div class="mt-1">${areasHtml}</div></div>` : ""}
        <div class="mb-2"><strong>Technical Skills:</strong><div class="mt-1">${skillsHtml || "General Engineering"}</div></div>
        ${projectsHtml ? `<div class="mb-2"><strong>Completed Projects:</strong><ul class="ps-3 mb-0">${projectsHtml}</ul></div>` : ""}
        <div class="mb-2"><strong class="text-success">Strengths:</strong><ul class="ps-3 mb-0">${strengthsHtml}</ul></div>
        ${gapsHtml ? `<div><strong class="text-danger">Knowledge Gaps:</strong><ul class="ps-3 mb-0">${gapsHtml}</ul></div>` : ""}
      `;
    }

    function renderGapMatrix(assess) {
      if (!gapMatrix || !assess) return;
      const m = assess.mastered_topics || [];
      const p = assess.partial_topics || [];
      const w = assess.weak_topics || [];
      if (!m.length && !p.length && !w.length) {
        gapMatrix.innerHTML = `<div class="text-muted fst-italic">Answer each question to classify mastered topics vs. areas needing guidance.</div>`;
        return;
      }
      gapMatrix.innerHTML = `
        <div class="mb-2"><strong class="text-success">✅ Mastered (Skipped):</strong> ${m.length ? m.map((t) => `<span class="badge bg-success-subtle text-success rounded-pill me-1">${escapeHtml(t)}</span>`).join("") : '<span class="text-muted">None yet</span>'}</div>
        <div class="mb-2"><strong class="text-warning-emphasis">🟡 Partial (Reinforced):</strong> ${p.length ? p.map((t) => `<span class="badge bg-warning-subtle text-dark rounded-pill me-1">${escapeHtml(t)}</span>`).join("") : '<span class="text-muted">None yet</span>'}</div>
        <div><strong class="text-danger">🔴 Needs Guidance (Priority):</strong> ${w.length ? w.map((t) => `<span class="badge bg-danger-subtle text-danger rounded-pill me-1">${escapeHtml(t)}</span>`).join("") : '<span class="text-muted">None yet</span>'}</div>
      `;
    }

    function renderAssessmentUI(assess) {
      if (!assess) return;
      renderGapMatrix(assess);
      const results = Array.isArray(assess.results) ? assess.results : [];
      const curQ = assess.current_question;
      const total = assess.total_questions || 4;
      const idx = Math.min((assess.current_index || 0) + 1, total);

      if (stepBadge) stepBadge.textContent = assess.completed ? "Assessment Complete ✓" : `Adaptive Question ${idx}`;
      if (topicBadge) topicBadge.textContent = curQ ? `Topic: ${curQ.topic}` : "Assessment Complete";

      if (chatBox) {
        let html = results.map((r) => {
          const badgeCls = r.status === "goal_set"
            ? "bg-info-subtle text-info-emphasis"
            : r.status === "mastered"
              ? "bg-success-subtle text-success"
              : r.status === "partial"
                ? "bg-warning-subtle text-dark"
                : "bg-danger-subtle text-danger";
          const statusLbl = r.status === "goal_set"
            ? "🎯 Career Goal"
            : r.status === "mastered"
              ? "Mastered (Skipped)"
              : r.status === "partial"
                ? "Partial"
                : `Needs Guidance (${r.score}%)`;
          return `
            <div class="p-2.5 rounded-3 bg-white border mb-2 small">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <strong>${escapeHtml(r.topic)}</strong>
                <span class="badge ${badgeCls} rounded-pill">${statusLbl}</span>
              </div>
              <div class="text-muted mb-1"><em>Your answer:</em> ${escapeHtml(r.answer)}</div>
              <div class="text-dark">${escapeHtml(r.feedback)}</div>
            </div>
          `;
        }).join("");

        if (curQ) {
          const quickChoices = curQ.id === "q1"
            ? ["Python", "Data Science", "AI & Machine Learning", "Full-Stack Web", "Cloud & DevOps", "System Design"]
            : [];
          const chipsHtml = quickChoices.length
            ? `<div class="mt-2 d-flex flex-wrap gap-1.5">${quickChoices.map((c) => `<button type="button" class="btn btn-xs btn-outline-primary rounded-pill px-2.5 py-1 onboarding-goal-chip" data-goal="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("")}</div>`
            : "";
          html += `
            <div class="p-3 rounded-3 bg-primary-subtle border border-primary-subtle text-dark small">
              <div class="fw-bold text-primary mb-1">Question ${idx} · ${escapeHtml(curQ.topic)}</div>
              <div>${escapeHtml(curQ.question)}</div>
              ${chipsHtml}
            </div>
          `;
        } else if (assess.completed) {
          html += `
            <div class="alert alert-success small mb-0 fw-semibold">
              ✓ Skill assessment complete! Generating your personalized gap-focused course now...
            </div>
          `;
        }
        chatBox.innerHTML = html;
        chatBox.querySelectorAll(".onboarding-goal-chip").forEach((chip) => {
          chip.addEventListener("click", () => {
            if (inputEl) {
              inputEl.value = chip.getAttribute("data-goal") || chip.textContent.trim();
              if (sendBtn) sendBtn.click();
            }
          });
        });
        chatBox.scrollTop = chatBox.scrollHeight;
      }

      if (genBtn && assess.completed) {
        genBtn.classList.remove("d-none");
        genBtn.disabled = false;
      }
      if (sendBtn && assess.completed) {
        sendBtn.classList.add("d-none");
      }
    }

    async function completeOnboardingWithCourse() {
      if (genBtn) {
        genBtn.classList.remove("d-none");
        genBtn.disabled = true;
        genBtn.textContent = "⏳ Building Your Gap-Focused Course...";
      }
      try {
        const schedEl = document.getElementById("onboarding-schedule-profile");
        const minsEl = document.getElementById("onboarding-daily-minutes");
        const scheduleProfile = schedEl ? schedEl.value : "College Student";
        const dailyMinutes = minsEl ? Number(minsEl.value || 30) : 30;
        const res = await api.student.generateAiCustomCourse({
          requirements: {
            schedule_profile: scheduleProfile,
            daily_minutes: dailyMinutes,
          },
        });
        const created = res?.data;
        if (created) {
          try { localStorage.setItem("ar_learning_onboarded", "1"); } catch (_) {}
          window.dispatchEvent(new Event("ar:learning-onboarded"));
          gateEl.classList.add("d-none");
          if (tabsWrap) tabsWrap.classList.remove("d-none");
          if (tabsContent) tabsContent.classList.remove("d-none");
          curriculumData = created;
          activeCourseId = created.course_id || created.id;
          buildTopicsList(curriculumData);
          updateHeaderMetadata();
          renderAllTopicsDirectory();
          renderCurriculumOutline();
          openTopicLesson(0, 0);
          const funHub = document.getElementById("fun-zone-hub-container");
          if (funHub) {
            funHub.dataset.ready = "1";
            renderPostQuizFunZone(funHub, curriculumData?.title || curriculumData?.name || "Your Course", 100, true);
          }
        }
      } catch (err) {
        alert(err?.message || "Failed to generate personalized course.");
        if (genBtn) {
          genBtn.disabled = false;
          genBtn.textContent = "✨ Generate My Personalized Course";
        }
      }
    }

    renderAnalysis(statusData.resume_analysis);
    renderAssessmentUI(statusData.assessment);

    if (!gateEl.dataset.bound) {
      gateEl.dataset.bound = "1";
      if (sendBtn && inputEl) {
        sendBtn.addEventListener("click", async () => {
          const msg = inputEl.value.trim();
          if (!msg) return;
          inputEl.value = "";
          sendBtn.disabled = true;
          sendBtn.textContent = "⏳ Thinking...";
          if (chatBox) {
            const pendingEl = document.createElement("div");
            pendingEl.id = "onboarding-pending-msg";
            pendingEl.className = "p-2.5 rounded-3 bg-white border border-primary-subtle mt-2 small text-primary";
            pendingEl.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status"></span>Evaluating your answer and preparing the next question...`;
            chatBox.appendChild(pendingEl);
            chatBox.scrollTop = chatBox.scrollHeight;
          }
          try {
            const evRes = await api.student.submitOnboardingAnswer({ answer: msg });
            if (evRes?.data) {
              renderAssessmentUI(evRes.data);
              if (evRes.data.completed) {
                await completeOnboardingWithCourse();
              }
            }
          } catch (err) {
            const pendingEl = document.getElementById("onboarding-pending-msg");
            if (pendingEl) pendingEl.remove();
            alert(err?.message || "Could not evaluate answer.");
          } finally {
            sendBtn.disabled = false;
            sendBtn.textContent = "Evaluate & Next Question →";
          }
        });
        inputEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendBtn.click(); }
        });
      }
      if (genBtn) genBtn.addEventListener("click", completeOnboardingWithCourse);
      if (reanalyzeBtn) {
        reanalyzeBtn.addEventListener("click", async () => {
          reanalyzeBtn.disabled = true;
          reanalyzeBtn.textContent = "Analyzing...";
          try {
            const rRes = await api.student.analyzeResumeForLearning({ reset_onboarding: true });
            const aData = rRes?.data;
            if (aData) {
              renderAnalysis(aData);
              if (aData.assessment) renderAssessmentUI(aData.assessment);
              if (sendBtn) sendBtn.classList.remove("d-none");
              if (genBtn) genBtn.classList.add("d-none");
            }
          } catch (err) {
            alert(err?.message || "Could not re-analyze resume.");
          } finally {
            reanalyzeBtn.disabled = false;
            reanalyzeBtn.textContent = "🔄 Re-analyze Resume";
          }
        });
      }
    }
    return true;
  }

  let _initCourseLearningPromise = null;
  let _courseLearningInitialized = false;

  async function initCourseLearning(forceReinit = false) {
    if (_initCourseLearningPromise) return _initCourseLearningPromise;
    if (_courseLearningInitialized && !forceReinit) return;
    _initCourseLearningPromise = (async () => {
      try {
        const retakeBtn = document.getElementById("btn-retake-learning-assessment");
        if (retakeBtn && !retakeBtn.dataset.bound) {
          retakeBtn.dataset.bound = "1";
          retakeBtn.addEventListener("click", async () => {
            retakeBtn.disabled = true;
            retakeBtn.textContent = "Analyzing Resume...";
            try {
              await api.student.analyzeResumeForLearning({ reset_onboarding: true });
              try { localStorage.removeItem("ar_learning_onboarded"); } catch (_) {}
              await initLearningOnboardingGate();
            } catch (err) {
              alert(err?.message || "Could not restart resume assessment.");
            } finally {
              retakeBtn.disabled = false;
              retakeBtn.textContent = "🔄 Re-analyze Resume & Assessment";
            }
          });
        }

        const isOnboarding = await initLearningOnboardingGate();
        if (isOnboarding) {
          _courseLearningInitialized = true;
          return;
        }
        initAiCourseAssistant();
        activateAiAssistantTabIfRequested();
        const urlParams = new URLSearchParams(window.location.search);
        const courseParam = urlParams.get("course") || urlParams.get("subject");
        if (courseParam) {
          activeCourseId = courseParam.toLowerCase().trim();
        }

        renderCourseDropdown();

        // 1. Fetch Student Journey State (for completed topics)
        try {
          if (typeof api !== "undefined" && api.studyMaterials && typeof api.studyMaterials.getLearningJourney === "function") {
            const journeyRes = await api.studyMaterials.getLearningJourney();
            if (journeyRes && journeyRes.data) {
              completedTopics = journeyRes.data.completed_topics || [];
              if (!courseParam && journeyRes.data.selected_course) {
                activeCourseId = journeyRes.data.selected_course.toLowerCase().trim();
              }
            }
          }
        } catch (err) {
          console.warn("Could not load journey state:", err);
        }

        // 2. Fetch Course Curriculum
        try {
          if (typeof api !== "undefined" && api.studyMaterials && typeof api.studyMaterials.getCourseCurriculum === "function") {
            const res = await api.studyMaterials.getCourseCurriculum(activeCourseId);
            if (res && res.data) {
              curriculumData = res.data;
            }
          }
        } catch (err) {
          console.error("Failed to load curriculum from API:", err);
        }

    if (!curriculumData) {
      renderErrorState("Could not load curriculum data for " + activeCourseId);
      return;
    }

    // 3. Flatten Topic List
    buildTopicsList(curriculumData);

    // 4. Determine initial topic
    const qModule = urlParams.get("module");
    const qTopic = urlParams.get("topic");
    const autoStart = urlParams.get("start") === "true";

    if (qModule !== null && qTopic !== null) {
      currentModuleIdx = Math.max(0, parseInt(qModule, 10));
      currentTopicIdx = Math.max(0, parseInt(qTopic, 10));
    } else {
      const firstUncompleted = allTopicsList.find(t => !completedTopics.includes(t.topicId));
      if (firstUncompleted) {
        currentModuleIdx = firstUncompleted.moduleIdx;
        currentTopicIdx = firstUncompleted.topicIdx;
      } else {
        currentModuleIdx = 0;
        currentTopicIdx = 0;
      }
    }

    // Update Top & Directory Metadata
    updateHeaderMetadata();
    renderAllTopicsDirectory();
    renderCurrentTopic();
    renderCurriculumOutline();
    activateAiAssistantTabIfRequested();
    updateProgressBars();

        // If start=true or module specified, switch directly to lesson studio tab
        if (autoStart || qModule !== null) {
          openTopicLesson(currentModuleIdx, currentTopicIdx);
        }
        const funHub = document.getElementById("fun-zone-hub-container");
        if (funHub && !funHub.dataset.ready) {
          funHub.dataset.ready = "1";
          renderPostQuizFunZone(funHub, curriculumData?.title || curriculumData?.course_title || "Your Course", 100, true);
        }
        _courseLearningInitialized = true;
      } finally {
        _initCourseLearningPromise = null;
      }
    })();
    return _initCourseLearningPromise;
  }

  function buildTopicsList(data) {
    allTopicsList = [];
    if (!data || !data.chapters) return;

    data.chapters.forEach((ch, mIdx) => {
      const chNum = ch.chapter_num || (mIdx + 1);
      const stageNum = ch.progression_stage || (chNum <= 2 ? 1 : chNum <= 5 ? 2 : chNum <= 7 ? 3 : 4);
      const stageBadge = ch.stage_badge || (stageNum === 1 ? 'Stage 1: Fundamentals' : stageNum === 2 ? 'Stage 2: Core Engineering' : stageNum === 3 ? 'Stage 3: Advanced Concepts' : 'Stage 4: Real-World Projects');
      const topics = (ch.topics && ch.topics.length) ? ch.topics : [ch.title];

      topics.forEach((t, tIdx) => {
        allTopicsList.push({
          moduleIdx: mIdx,
          topicIdx: tIdx,
          chapter: ch,
          chapterNum: chNum,
          topicTitle: t,
          topicId: `topic-${chNum}-${tIdx + 1}`,
          stageNum: stageNum,
          stageBadge: stageBadge,
        });
      });
    });
  }

  function updateHeaderMetadata() {
    const trackObj = ALL_TRACKS.find(t => t.id === activeCourseId) || { icon: "📚", name: "Course" };
    const courseTitle = curriculumData.course_title || curriculumData.title || `${trackObj.name}: Beginner to Placement Ready`;

    const elIcon = document.getElementById("page-course-icon");
    const elTitle = document.getElementById("page-course-title");
    const elModule = document.getElementById("page-module-badge");
    const countBadge = document.getElementById("all-topics-count-badge");
    const dirTitle = document.getElementById("dir-course-title");
    const dirDesc = document.getElementById("dir-course-desc");
    const dirStat = document.getElementById("dir-total-topics-stat");

    if (elIcon) elIcon.textContent = trackObj.icon;
    if (elTitle) elTitle.textContent = courseTitle;
    if (elModule) elModule.textContent = curriculumData.generated_by === "ai"
      ? `${curriculumData.chapters.length} Modules · ✨ ${curriculumData.ai_model || "Gemini 3.5 Flash"}`
      : `${curriculumData.chapters.length} Modules`;
    if (countBadge) countBadge.textContent = `${allTopicsList.length} Topics`;
    if (dirTitle) dirTitle.textContent = courseTitle;
    if (dirDesc) {
      const levelText = curriculumData.skill_level ? `Level: ${curriculumData.skill_level} • ` : "";
      const schedText = curriculumData.flexible_schedule_plan ? `🕒 ${curriculumData.flexible_schedule_plan} • ` : "";
      const baseDesc = curriculumData.subtitle || (curriculumData.target_role ? `${curriculumData.target_role} • Step-by-step complete syllabus from fundamental syntax and mechanics to real-world deployment.` : "");
      const resList = Array.isArray(curriculumData.learning_resources) ? curriculumData.learning_resources : [];
      const resHtml = resList.length
        ? `<div class="mt-2 d-flex flex-wrap gap-2">${resList.map(r => `<span class="badge bg-white bg-opacity-10 text-white border border-white border-opacity-25 px-2.5 py-1.5 rounded-3 fw-normal">📖 ${escapeHtml(r.title)} (${escapeHtml(r.type || "Resource")})</span>`).join("")}</div>`
        : "";
      if (levelText || schedText || baseDesc || resHtml) {
        dirDesc.innerHTML = `${escapeHtml(levelText + schedText + baseDesc)}${resHtml}`;
      }
    }
    if (dirStat) dirStat.textContent = `${curriculumData.chapters.length} Modules • ${allTopicsList.length} Topics`;

    const textbookLink = document.getElementById("link-course-textbook");
    if (textbookLink) {
      textbookLink.href = `study-materials.html?subject=${encodeURIComponent(activeCourseId)}`;
    }
  }

  function renderCourseDropdown() {
    const list = document.getElementById("courseTrackDropdownList");
    if (!list) return;

    list.innerHTML = `
      <li class="px-2 pb-2 pt-1 border-bottom mb-2">
        <span class="dropdown-header text-uppercase fw-bold text-muted p-0" style="font-size: 0.72rem; letter-spacing: 0.8px;">TARGET COURSE TRACKS</span>
      </li>
      ${ALL_TRACKS.map(t => {
      const isSel = (t.id === activeCourseId);
      return `
          <li>
            <a class="dropdown-item d-flex align-items-center gap-2 py-2 rounded-2 ${isSel ? 'active fw-bold' : ''}" 
               href="course-learning.html?course=${encodeURIComponent(t.id)}">
              <span class="fs-5">${escapeHtml(t.icon)}</span>
              <div class="flex-grow-1">
                <div class="small mb-0">${escapeHtml(t.name)}</div>
                <small class="${isSel ? 'text-white-50' : 'text-muted'}" style="font-size: 0.7rem;">${escapeHtml(t.badge)}</small>
              </div>
              ${isSel ? '<span class="ms-1 text-white"><i class="bi bi-check2"></i></span>' : ''}
            </a>
          </li>
        `;
    }).join('')}
    `;
  }

  // =========================================================================
  // VIEW 1: ALL TOPICS DIRECTORY
  // =========================================================================

  function renderAllTopicsDirectory() {
    const container = document.getElementById("all-modules-directory-list");
    if (!container || !curriculumData?.chapters) return;

    container.innerHTML = curriculumData.chapters.map((ch, mIdx) => {
      const chNum = ch.chapter_num || (mIdx + 1);
      const stageNum = ch.progression_stage || (chNum <= 2 ? 1 : chNum <= 5 ? 2 : chNum <= 7 ? 3 : 4);
      const stageBadge = ch.stage_badge || (stageNum === 1 ? 'Stage 1: Fundamentals' : stageNum === 2 ? 'Stage 2: Core Engineering' : stageNum === 3 ? 'Stage 3: Advanced Concepts' : 'Stage 4: Real-World Projects');
      const stageColor = stageNum === 1 ? 'success' : stageNum === 2 ? 'primary' : stageNum === 3 ? 'warning' : 'danger';
      const topics = (ch.topics && ch.topics.length) ? ch.topics : [ch.title];
      const realWorld = ch.real_world_application || {};

      const chCompletedCount = topics.filter((_, tIdx) => completedTopics.includes(`topic-${chNum}-${tIdx + 1}`)).length;
      const isModuleDone = (chCompletedCount === topics.length && topics.length > 0);

      return `
        <div class="card border-0 shadow-sm rounded-4 bg-white overflow-hidden dir-module-card" data-stage="${stageNum}">
          <!-- Module Header Bar -->
          <div class="p-3.5 px-4 border-bottom bg-light d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div class="d-flex align-items-center gap-2.5 flex-wrap">
              <span class="badge bg-${stageColor} ${stageNum === 3 ? 'text-dark' : 'text-white'} stage-badge-pill">
                ${escapeHtml(stageBadge)}
              </span>
              <h5 class="fw-bold text-dark mb-0">Module ${chNum}: ${escapeHtml(ch.title)}</h5>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge ${isModuleDone ? 'bg-success' : 'bg-white text-muted border'} rounded-pill px-3 py-1 small">
                ${chCompletedCount}/${topics.length} Topics Solved
              </span>
              ${realWorld.domain ? `
                <span class="badge bg-secondary-subtle text-secondary border rounded-pill px-2.5 py-1 small">
                  🏢 ${escapeHtml(realWorld.domain)}
                </span>
              ` : ''}
            </div>
          </div>

          <div class="card-body p-4">
            <!-- Real-World Application Snippet -->
            ${realWorld.where_applied ? `
              <div class="p-3 mb-3.5 rounded-3 bg-light border small">
                <div class="d-flex align-items-center gap-2 mb-1">
                  <span class="text-primary fw-bold">📍 Real-World Project Application:</span>
                  <span class="text-muted" style="font-size: 0.78rem;">(${escapeHtml(realWorld.companies || 'Industry Enterprise')})</span>
                </div>
                <div class="text-secondary" style="font-size: 0.82rem; line-height: 1.5;">${escapeHtml(realWorld.where_applied)}</div>
              </div>
            ` : ''}

            <!-- Topics List for this Module -->
            <div class="d-flex flex-column gap-2 mb-2">
              ${topics.map((t, tIdx) => {
        const topicId = `topic-${chNum}-${tIdx + 1}`;
        const isDone = completedTopics.includes(topicId);
        const isCurrent = (mIdx === currentModuleIdx && tIdx === currentTopicIdx);
        const isUnlocked = isTopicUnlocked(mIdx, tIdx);

        return `
                  <div class="topic-list-item ${isDone ? 'is-completed' : ''} dir-topic-row" data-topic-search="${escapeHtml(t.toLowerCase())}" ${!isUnlocked ? 'style="opacity: 0.72; background: #f8fafc;"' : ''}>
                    <div class="d-flex align-items-center gap-3 flex-grow-1">
                      <span class="badge ${isDone ? 'bg-success text-white' : isUnlocked ? 'bg-light text-secondary border' : 'bg-secondary-subtle text-secondary border'} rounded-circle d-flex align-items-center justify-content-center" style="width: 28px; height: 28px; font-size: 0.75rem;">
                        ${isDone ? '✓' : isUnlocked ? `${tIdx + 1}` : '🔒'}
                      </span>
                      <div>
                        <div class="fw-semibold ${isUnlocked ? 'text-dark' : 'text-secondary'} small mb-0">${escapeHtml(t)}</div>
                        <small class="text-muted" style="font-size: 0.72rem;">Module ${chNum} &bull; ${escapeHtml(stageBadge)}</small>
                      </div>
                    </div>

                    <div class="d-flex align-items-center gap-2 flex-shrink-0">
                      ${isDone ? `
                        <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-2.5 py-1 small">Completed</span>
                      ` : !isUnlocked ? `
                        <span class="badge bg-secondary-subtle text-secondary border rounded-pill px-2.5 py-1 small">🔒 Locked</span>
                      ` : ''}
                      ${isUnlocked ? `
                        <button type="button" class="btn btn-sm ${isCurrent ? 'btn-primary' : 'btn-outline-primary'} rounded-pill px-3 py-1 fw-bold" onclick="openTopicLesson(${mIdx}, ${tIdx})">
                          <span>${isDone ? 'Review Topic' : 'Learn Topic'}</span>
                          <span>➔</span>
                        </button>
                      ` : `
                        <button type="button" class="btn btn-sm btn-outline-secondary rounded-pill px-3 py-1 fw-semibold" disabled title="Complete the previous topic to unlock">
                          <span>🔒 Locked</span>
                        </button>
                      `}
                    </div>
                  </div>
                `;
      }).join('')}
            </div>
          </div>
        </div>
      `;
    }).join('');
    applyDirectoryFilters();
  }

  let activeDirectorySearch = "";

  function applyDirectoryFilters() {
    const cards = document.querySelectorAll(".dir-module-card");
    let visibleCount = 0;

    cards.forEach(c => {
      const cStage = String(c.getAttribute("data-stage") || "");
      const stageMatch = (activeFilterStage === "all" || cStage === activeFilterStage);
      if (!stageMatch) {
        c.style.display = "none";
        return;
      }

      const rows = c.querySelectorAll(".dir-topic-row");
      let matchingRows = 0;
      rows.forEach(r => {
        const text = r.getAttribute("data-topic-search") || "";
        if (!activeDirectorySearch || text.includes(activeDirectorySearch)) {
          r.style.display = "flex";
          matchingRows++;
        } else {
          r.style.display = "none";
        }
      });

      if (!activeDirectorySearch || matchingRows > 0 || rows.length === 0) {
        c.style.display = "block";
        visibleCount++;
      } else {
        c.style.display = "none";
      }
    });

    const container = document.getElementById("all-modules-directory-list");
    if (container) {
      let emptyNotice = document.getElementById("dir-empty-filter-notice");
      if (visibleCount === 0 && cards.length > 0) {
        if (!emptyNotice) {
          emptyNotice = document.createElement("div");
          emptyNotice.id = "dir-empty-filter-notice";
          emptyNotice.className = "card border-0 shadow-sm rounded-4 p-5 text-center bg-white";
          emptyNotice.innerHTML = `<div class="fs-2 mb-2">🔍</div><h5 class="fw-bold text-dark mb-1">No matching topics found</h5><p class="text-muted small mb-0">Try selecting "All Stages" or clearing your search query.</p>`;
          container.appendChild(emptyNotice);
        }
        emptyNotice.style.display = "block";
      } else if (emptyNotice) {
        emptyNotice.style.display = "none";
      }
    }
  }

  window.filterDirectoryStage = function (stage, btn) {
    activeFilterStage = String(stage);
    document.querySelectorAll(".filter-stage-btn").forEach(b => {
      b.classList.remove("active", "btn-primary", "btn-success", "btn-warning", "btn-danger", "text-white");
      if (!btn && b.getAttribute("data-stage") === activeFilterStage) {
        b.classList.add("active");
      }
    });
    if (btn) {
      btn.classList.add("active");
    }

    applyDirectoryFilters();
  };

  window.searchDirectoryTopics = function (q) {
    activeDirectorySearch = (q || "").trim().toLowerCase();
    applyDirectoryFilters();
  };

  // =========================================================================
  // VIEW 2: STEP-BY-STEP LESSON STUDIO (Interactive Player)
  // =========================================================================

  function renderCurrentTopic() {
    if (!curriculumData || !allTopicsList.length) return;

    const curItem = allTopicsList.find(x => x.moduleIdx === currentModuleIdx && x.topicIdx === currentTopicIdx) || allTopicsList[0];
    if (!curItem) return;

    const currentIndex = allTopicsList.indexOf(curItem);
    const totalTopics = allTopicsList.length;
    const isCompleted = completedTopics.includes(curItem.topicId);

    // Update Stage Badge & Tab Label
    const elStage = document.getElementById("page-stage-badge");
    const elStatus = document.getElementById("page-topic-status-badge");
    const activeTabLabel = document.getElementById("active-lesson-tab-label");

    if (elStage) {
      elStage.textContent = curItem.stageBadge;
      elStage.className = `badge ${curItem.stageNum === 1 ? 'bg-success' : curItem.stageNum === 2 ? 'bg-primary' : curItem.stageNum === 3 ? 'bg-warning text-dark' : 'bg-danger'} text-white px-2.5 py-0.5 rounded-pill small fw-bold`;
    }
    if (elStatus) {
      if (isCompleted) {
        elStatus.className = "badge bg-success text-white rounded-pill px-2.5 py-0.5 small";
        elStatus.innerHTML = "✓ Completed";
      } else {
        elStatus.className = "badge bg-info text-dark rounded-pill px-2.5 py-0.5 small";
        elStatus.innerHTML = "In Progress";
      }
    }
    if (activeTabLabel) {
      activeTabLabel.textContent = `Lesson Studio: Topic ${currentIndex + 1}`;
    }

    // Active Stage Ladder Highlight
    for (let s = 1; s <= 4; s++) {
      const ladderItem = document.getElementById(`stage-ladder-${s}`);
      if (ladderItem) {
        if (s === curItem.stageNum) {
          ladderItem.style.background = "rgba(59, 130, 246, 0.25)";
          ladderItem.style.borderColor = "#3b82f6";
        } else if (s < curItem.stageNum) {
          ladderItem.style.background = "rgba(16, 185, 129, 0.15)";
          ladderItem.style.borderColor = "#10b981";
        } else {
          ladderItem.style.background = "rgba(255, 255, 255, 0.06)";
          ladderItem.style.borderColor = "rgba(255, 255, 255, 0.15)";
        }
      }
    }

    // Render Lesson Container
    const container = document.getElementById("lesson-content-container");
    if (container) {
      const ch = curItem.chapter;
      const realWorld = ch.real_world_application || {};
      const sections = ch.sections || {};
      const concept = sections.concept || ch.key_takeaways || "";
      const examples = sections.solved_examples || [];
      const example = examples.length > 0 ? examples[currentTopicIdx % examples.length] : null;
      const practiceQuestions = sections.practice_questions || [];
      const question = practiceQuestions.length > 0 ? practiceQuestions[currentTopicIdx % practiceQuestions.length] : null;

      container.innerHTML = `
        <!-- BREADCRUMBS & TOPIC HEADING -->
        <div class="mb-4">
          <div class="d-flex align-items-center gap-2 text-muted small mb-2 flex-wrap">
            <span class="badge ${curItem.stageNum === 1 ? 'bg-success' : curItem.stageNum === 2 ? 'bg-primary' : curItem.stageNum === 3 ? 'bg-warning text-dark' : 'bg-danger'} text-white rounded-pill px-2.5 py-0.5" style="font-size: 0.72rem;">
              ${escapeHtml(curItem.stageBadge)}
            </span>
            <span>•</span>
            <span class="fw-semibold text-dark">Module ${curItem.chapterNum}: ${escapeHtml(ch.title)}</span>
            <span>•</span>
            <span class="badge bg-light text-secondary border">Topic ${curItem.topicIdx + 1} of ${(ch.topics || []).length}</span>
          </div>
          <h2 class="fw-bold text-dark mb-2" style="letter-spacing: -0.4px;">${escapeHtml(curItem.topicTitle)}</h2>
          <p class="text-secondary small mb-0" style="line-height: 1.65; max-width: 900px;">
            Step-by-step topic mastery: begin with core syntax and engineering fundamentals, examine how top tech companies deploy it in production, walk through working implementation code, and test your retention.
          </p>
        </div>

        <!-- SECTION 1: CORE FUNDAMENTALS & CONCEPTUAL FOUNDATION -->
        <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #ffffff; border-left: 5px solid #3b82f6 !important;">
          <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
            <div class="d-flex align-items-center gap-2">
              <span class="fs-4">💡</span>
              <h5 class="fw-bold text-dark mb-0">1. Core Fundamentals &amp; Mechanics</h5>
            </div>
            <span class="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill px-2.5 py-1 small fw-semibold">Step 1: Theory &amp; Foundations</span>
          </div>
          <div class="text-dark small" style="line-height: 1.85; white-space: pre-line; font-size: 0.94rem;">
            ${escapeHtml(concept)}
          </div>
        </div>

        <!-- SECTION 2: REAL-WORLD PROJECT APPLICATION (HOW & WHERE USED IN INDUSTRY) -->
        <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #ffffff; border-left: 5px solid #10b981 !important;">
          <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
            <div class="d-flex align-items-center gap-2">
              <span class="fs-4">🚀</span>
              <h5 class="fw-bold text-dark mb-0">2. Real-World Project Application (How &amp; Where Used in Real-Time Systems)</h5>
            </div>
            <span class="badge bg-success-subtle text-success border border-success-subtle rounded-pill px-3 py-1 fw-bold small">
              🏢 ${escapeHtml(realWorld.domain || 'Enterprise Software & Microservices')}
            </span>
          </div>
          <p class="text-secondary small mb-3">
            Practical engineering insights: how senior software engineers architect and leverage this concept in live customer-facing systems.
          </p>

          <div class="row g-3 mb-3">
            <div class="col-md-6">
              <div class="p-3 bg-light rounded-3 border h-100">
                <div class="d-flex align-items-center gap-1.5 text-primary fw-bold small mb-1.5">
                  <span>📍</span>
                  <span>Where Applied in Production:</span>
                </div>
                <div class="text-secondary small mb-2" style="line-height: 1.6;">
                  ${escapeHtml(realWorld.where_applied || 'Used throughout service layers, request pipelines, and high-throughput data processors.')}
                </div>
                <div class="text-muted small" style="font-size: 0.78rem;">
                  <strong>Leading Companies:</strong> ${escapeHtml(realWorld.companies || 'Amazon, Google, Netflix, Microsoft, TCS, Infosys')}
                </div>
              </div>
            </div>

            <div class="col-md-6">
              <div class="p-3 bg-light rounded-3 border h-100">
                <div class="d-flex align-items-center gap-1.5 text-success fw-bold small mb-1.5">
                  <span>⚙️</span>
                  <span>How Senior Engineers Implement It:</span>
                </div>
                <div class="text-secondary small mb-2" style="line-height: 1.6;">
                  ${escapeHtml(realWorld.how_applied || 'Implemented using modular patterns, immutable data structures, and defensive boundary validation.')}
                </div>
                <div class="text-muted small" style="font-size: 0.78rem;">
                  <strong>Placement &amp; Interview Focus:</strong> ${escapeHtml(realWorld.interview_relevance || 'Core technical interview staple in software design and coding assessments.')}
                </div>
              </div>
            </div>
          </div>

          <!-- Production Incident Safeguard -->
          <div class="p-3 rounded-3 border bg-warning bg-opacity-10 border-warning border-opacity-25 d-flex align-items-start gap-2.5">
            <span class="fs-5 text-warning">⚠️</span>
            <div>
              <div class="fw-bold text-dark small mb-0.5">Production Incident Safeguard:</div>
              <div class="text-secondary small" style="font-size: 0.82rem; line-height: 1.5;">
                ${escapeHtml(realWorld.production_safeguards || 'Enforce bounds checks, clean memory disposal, and defensive fallback handlers to avoid system outages.')}
              </div>
            </div>
          </div>
        </div>

        <!-- SECTION 3: WORKING CODE DEMONSTRATION & IMPLEMENTATION -->
        ${example ? `
          <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #ffffff; border-left: 5px solid #8b5cf6 !important;">
            <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
              <div class="d-flex align-items-center gap-2">
                <span class="fs-4">💻</span>
                <div>
                  <h5 class="fw-bold text-dark mb-0">3. Working Code Demonstration &amp; Implementation</h5>
                  <small class="text-muted">${escapeHtml(example.title || 'Step-by-Step Code Walkthrough')}</small>
                </div>
              </div>
              <span class="badge bg-secondary-subtle text-secondary border rounded-pill px-2.5 py-1 small">${escapeHtml(example.difficulty || 'Industry Standard')}</span>
            </div>

            ${example.problem ? `
              <div class="p-3 bg-light rounded-3 border mb-3 small text-secondary">
                <strong>Problem Scenario:</strong> ${escapeHtml(example.problem)}
              </div>
            ` : ''}

            <div class="position-relative mb-3">
              <pre class="p-3.5 bg-dark text-light rounded-3 font-monospace small mb-0 overflow-auto" style="max-height: 320px; font-size: 0.85rem; line-height: 1.6;"><code>${escapeHtml(example.code_or_math || '')}</code></pre>
            </div>

            ${example.explanation ? `
              <div class="alert alert-light border small mb-0 text-secondary">
                <strong>💡 Code Walkthrough:</strong> ${escapeHtml(example.explanation)}
              </div>
            ` : ''}
          </div>
        ` : ''}

        <!-- SECTION 4: INTERACTIVE KNOWLEDGE CHECK & PRACTICE CHALLENGE -->
        ${curItem.topicData?.practical_exercise ? `
          <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #f0fdf4; border-left: 5px solid #16a34a !important;">
            <h5 class="fw-bold text-dark mb-2">🛠️ Practical Exercise</h5>
            <p class="small text-secondary mb-0">${escapeHtml(curItem.topicData.practical_exercise)}</p>
          </div>
        ` : ''}

        ${curItem.topicData?.coding_task ? `
          <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #faf5ff; border-left: 5px solid #7c3aed !important;">
            <h5 class="fw-bold text-dark mb-2">💻 Coding Task</h5>
            <p class="small text-secondary mb-0">${escapeHtml(curItem.topicData.coding_task)}</p>
          </div>
        ` : ''}

        ${curriculumData?.project_title ? `
          <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #eff6ff; border-left: 5px solid #2563eb !important;">
            <h5 class="fw-bold text-dark mb-1">🚀 Course Capstone Project: ${escapeHtml(curriculumData.project_title)}</h5>
            <p class="small text-secondary mb-0">${escapeHtml(curriculumData.project_brief || "")}</p>
          </div>
        ` : ''}

        ${question ? `
          <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" style="background: #ffffff; border-left: 5px solid #f59e0b !important;">
            <div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
              <div class="d-flex align-items-center gap-2">
                <span class="fs-4">📝</span>
                <h5 class="fw-bold text-dark mb-0">4. Interactive Knowledge Check &amp; Practice Challenge</h5>
              </div>
              <span class="badge bg-warning-subtle text-dark border border-warning-subtle rounded-pill px-2.5 py-1 small fw-bold">Test Understanding</span>
            </div>

            <p class="text-dark fw-semibold small mb-3" style="font-size: 0.93rem;">
              ${escapeHtml(question.question || question.title || 'Review the conceptual challenge below:')}
            </p>

            ${question.options && question.options.length ? `
              <div class="d-flex flex-column gap-2 mb-3">
                ${question.options.map((opt, oIdx) => `
                  <div class="quiz-option-btn" 
                       onclick="selectQuizOption(this, ${oIdx === question.answer ? 'true' : 'false'})">
                    <span class="badge bg-white border text-dark rounded-circle px-2 py-1">${String.fromCharCode(65 + oIdx)}</span>
                    <span class="small text-secondary flex-grow-1">${escapeHtml(opt)}</span>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="d-flex align-items-center gap-2">
              <button type="button" class="btn btn-sm btn-outline-warning rounded-pill px-3 py-1.5 fw-semibold" onclick="toggleSolutionBox(${curItem.chapterNum}, ${curItem.topicIdx})">
                👁️ Reveal Solution &amp; Architectural Explanation
              </button>
            </div>

            <div id="solution-box-${curItem.chapterNum}-${curItem.topicIdx}" class="mt-3 p-3 bg-light rounded-3 border small" style="display: none;">
              <div class="fw-bold text-success mb-1">✓ Solution &amp; Architectural Explanation:</div>
              <div class="text-secondary" style="line-height: 1.6;">${escapeHtml(question.explanation || question.answer || 'Review key fundamentals and practical safeguards above to solidify this topic.')}</div>
            </div>
          </div>
        ` : ''}

        <!-- SECTION 5: AI INTERACTIVE TOPIC Q&A & ANSWER EVALUATOR -->
        <div class="card border-0 shadow-sm p-4 mb-4 rounded-4" id="ai-topic-qa-studio" style="background: #ffffff; border-left: 5px solid #4f46e5 !important;">
          <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
            <div class="d-flex align-items-center gap-2">
              <span class="fs-4">🤖</span>
              <div>
                <h5 class="fw-bold text-dark mb-0">AI Interactive Topic Q&amp;A Studio</h5>
                <small class="text-muted">Auto-generated questions for <strong>${escapeHtml(curItem.topicTitle)}</strong> with instant evaluation &amp; explanations</small>
              </div>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-1 fw-bold" id="ai-qa-mastery-badge">Mastery: 0%</span>
              <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3 fw-semibold" id="btn-regenerate-topic-qa">
                🔄 New Questions
              </button>
            </div>
          </div>
          <div class="progress mb-3" style="height: 8px; border-radius: 999px;">
            <div id="ai-qa-mastery-bar" class="progress-bar bg-primary" style="width: 0%; transition: width 0.3s ease;"></div>
          </div>
          <div id="ai-topic-qa-list" class="d-flex flex-column gap-3">
            <div class="text-center py-4 text-muted small">
              <div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
              Generating AI learning questions for this topic...
            </div>
          </div>
        </div>

        <!-- SECTION 6: END-OF-LESSON AI QUIZ & ADAPTIVE PATH ADJUSTMENT -->
        <div class="card border-0 shadow-sm p-4 mb-4 rounded-4 d-none" id="ai-topic-quiz-card" style="background: #ffffff; border-left: 5px solid #0ea5e9 !important;"></div>
      `;

      loadAiTopicQA(curItem, false);
    }

    // Bottom Navigation Bar
    const btnPrev = document.getElementById("btn-bottom-prev");
    if (btnPrev) {
      btnPrev.disabled = (currentIndex <= 0);
    }

    const counter = document.getElementById("bottom-topic-counter");
    if (counter) {
      counter.textContent = `Topic ${currentIndex + 1} of ${totalTopics} • ${Math.round((completedTopics.length / totalTopics) * 100)}% Completed`;
    }

    const btnMarkToggle = document.getElementById("btn-bottom-mark-toggle");
    if (btnMarkToggle) {
      if (isCompleted) {
        btnMarkToggle.className = "btn btn-success rounded-pill px-3 py-2 fw-semibold";
        btnMarkToggle.innerHTML = "<span>✓ Completed</span>";
      } else {
        btnMarkToggle.className = "btn btn-outline-primary rounded-pill px-3 py-2 fw-semibold";
        btnMarkToggle.innerHTML = "<span>Mark Complete</span>";
      }
    }

    const btnNext = document.getElementById("btn-bottom-next");
    const btnNextText = document.getElementById("btn-bottom-next-text");
    if (btnNext && btnNextText) {
      if (currentIndex >= totalTopics - 1) {
        btnNextText.textContent = isCompleted ? "🎓 Completed Course" : "✓ Complete & Finish Course";
        btnNext.className = "btn btn-warning text-dark rounded-pill px-4 py-2 fw-bold shadow-sm d-flex align-items-center gap-2";
      } else if (isCompleted) {
        btnNextText.textContent = "Next Topic";
        btnNext.className = "btn btn-primary rounded-pill px-4 py-2 fw-bold shadow-sm d-flex align-items-center gap-2";
      } else {
        btnNextText.textContent = "✓ Complete & Next Topic";
        btnNext.className = "btn btn-success rounded-pill px-4 py-2 fw-bold shadow-sm d-flex align-items-center gap-2";
      }
    }
  }

  function renderCurriculumOutline() {
    const container = document.getElementById("outline-modules-list");
    if (!container || !curriculumData?.chapters) return;

    const stats = document.getElementById("outline-summary-stats");
    if (stats) {
      stats.textContent = `${curriculumData.chapters.length} Modules • ${allTopicsList.length} Topics`;
    }

    container.innerHTML = curriculumData.chapters.map((ch, mIdx) => {
      const chNum = ch.chapter_num || (mIdx + 1);
      const topics = (ch.topics && ch.topics.length) ? ch.topics : [ch.title];
      const isCurrentModule = (mIdx === currentModuleIdx);
      const chCompletedCount = topics.filter((_, tIdx) => completedTopics.includes(`topic-${chNum}-${tIdx + 1}`)).length;
      const isModuleDone = (chCompletedCount === topics.length && topics.length > 0);

      return `
        <div class="card border rounded-3 mb-2 outline-module-card ${isCurrentModule ? 'border-primary shadow-sm bg-white' : 'bg-light'}">
          <div class="p-2.5 d-flex align-items-center justify-content-between cursor-pointer" onclick="toggleOutlineModule(${mIdx})" style="cursor: pointer;">
            <div>
              <span class="badge ${ch.progression_stage === 1 ? 'bg-success' : ch.progression_stage === 2 ? 'bg-primary' : ch.progression_stage === 3 ? 'bg-warning text-dark' : 'bg-danger'} rounded-pill px-2 py-0.5 me-1" style="font-size: 0.65rem;">
                Stage ${ch.progression_stage || (chNum <= 2 ? 1 : chNum <= 5 ? 2 : chNum <= 7 ? 3 : 4)}
              </span>
              <strong class="small text-dark" style="font-size: 0.8rem;">Module ${chNum}</strong>
              <div class="text-truncate text-secondary" style="max-width: 200px; font-size: 0.74rem;">${escapeHtml(ch.title)}</div>
            </div>
            <span class="badge ${isModuleDone ? 'bg-success' : 'bg-white text-muted border'} rounded-pill" style="font-size: 0.68rem;">
              ${chCompletedCount}/${topics.length}
            </span>
          </div>

          <div class="p-1.5 border-top ${isCurrentModule ? 'd-block' : 'd-none'}" id="outline-sublist-${mIdx}">
            ${topics.map((t, tIdx) => {
        const tId = `topic-${chNum}-${tIdx + 1}`;
        const isDone = completedTopics.includes(tId);
        const isActive = (mIdx === currentModuleIdx && tIdx === currentTopicIdx);
        const isUnlocked = isTopicUnlocked(mIdx, tIdx);

        return `
                <div class="topic-nav-sidebar-item ${isActive ? 'active' : isDone ? 'completed' : ''} ${!isUnlocked ? 'opacity-50' : ''}" 
                     data-search="${escapeHtml(t.toLowerCase())}"
                     style="${!isUnlocked ? 'cursor: not-allowed;' : ''}"
                     title="${!isUnlocked ? 'Complete the previous topic to unlock' : ''}"
                     onclick="openTopicLesson(${mIdx}, ${tIdx})">
                  <div class="d-flex align-items-center gap-1.5 text-truncate me-2">
                    <span>${isDone ? '✓' : !isUnlocked ? '🔒' : isActive ? '▶' : `${tIdx + 1}.`}</span>
                    <span class="text-truncate">${escapeHtml(t)}</span>
                  </div>
                  ${isActive ? '<span class="badge bg-white text-primary rounded-pill small" style="font-size: 0.62rem;">Active</span>' : ''}
                </div>
              `;
      }).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  function updateProgressBars() {
    const total = allTopicsList.length || 1;
    const completedCount = completedTopics.filter(id => allTopicsList.some(t => t.topicId === id)).length;
    const pct = Math.min(100, Math.round((completedCount / total) * 100));

    const topBar = document.getElementById("top-progress-bar");
    const topPct = document.getElementById("top-progress-percent");
    if (topBar) topBar.style.width = `${pct}%`;
    if (topPct) topPct.textContent = `${pct}%`;
  }

  function renderErrorState(msg) {
    const container = document.getElementById("all-modules-directory-list");
    if (container) {
      container.innerHTML = `
        <div class="text-center py-5">
          <div class="fs-1 text-danger mb-2">⚠️</div>
          <h5 class="fw-bold text-dark">Course Curriculum Unavailable</h5>
          <p class="text-muted small">${escapeHtml(msg)}</p>
          <a href="candidate-dashboard.html" class="btn btn-primary rounded-pill px-4 mt-2">Return to Dashboard</a>
        </div>
      `;
    }
  }

  // =========================================================================
  // ACTIONS & NAVIGATION
  // =========================================================================

  function isTopicUnlocked(mIdx, tIdx) {
    if (!allTopicsList.length) return true;
    const idx = allTopicsList.findIndex(x => x.moduleIdx === mIdx && x.topicIdx === tIdx);
    if (idx <= 0) return true;
    const prev = allTopicsList[idx - 1];
    const cur = allTopicsList[idx];
    return (prev && completedTopics.includes(prev.topicId)) || (cur && completedTopics.includes(cur.topicId));
  }

  window.openTopicLesson = function (mIdx, tIdx) {
    if (!isTopicUnlocked(mIdx, tIdx)) {
      alert("🔒 This topic is locked. Please complete the previous topic first to unlock it.");
      return;
    }
    currentModuleIdx = mIdx;
    currentTopicIdx = tIdx;

    renderCurrentTopic();
    renderCurriculumOutline();
    updateProgressBars();

    // Switch to Lesson Studio Tab
    const lessonTabBtn = document.getElementById("tab-lesson-studio-btn");
    if (lessonTabBtn && typeof bootstrap !== "undefined") {
      const tab = bootstrap.Tab.getOrCreateInstance(lessonTabBtn);
      tab.show();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.switchToAllTopicsTab = function () {
    const allTabBtn = document.getElementById("tab-all-topics-btn");
    if (allTabBtn && typeof bootstrap !== "undefined") {
      const tab = bootstrap.Tab.getOrCreateInstance(allTabBtn);
      tab.show();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.startLearningFromBeginning = function () {
    const firstUncompleted = allTopicsList.find(t => !completedTopics.includes(t.topicId));
    if (firstUncompleted) {
      openTopicLesson(firstUncompleted.moduleIdx, firstUncompleted.topicIdx);
    } else {
      openTopicLesson(0, 0);
    }
  };

  const completedTopicQuizzes = new Set();

  function proceedToNextTopicAfterQuiz(curItem) {
    if (curItem && !completedTopics.includes(curItem.topicId)) {
      completedTopics.push(curItem.topicId);
      try {
        if (typeof api !== "undefined" && api.studyMaterials && typeof api.studyMaterials.completeTopic === "function") {
          api.studyMaterials.completeTopic({ topic_id: curItem.topicId, phase_num: curItem.stageNum });
        }
      } catch (e) {
        console.warn("Failed to mark topic complete via API:", e);
      }
      const funHub = document.getElementById("fun-zone-hub-container");
      if (funHub) renderPostQuizFunZone(funHub, curriculumData?.title || curriculumData?.course_title || "Your Course", 100, true);
    }
    const currentIndex = allTopicsList.indexOf(curItem);
    renderAllTopicsDirectory();
    if (currentIndex < allTopicsList.length - 1) {
      const nextItem = allTopicsList[currentIndex + 1];
      openTopicLesson(nextItem.moduleIdx, nextItem.topicIdx);
    } else {
      alert("🎉 Fantastic achievement! You have mastered all topics in this course from core foundations to enterprise-scale deployment!");
      renderCurrentTopic();
      renderAllTopicsDirectory();
      renderCurriculumOutline();
      updateProgressBars();
    }
  }

  window.completeAndGoToNextTopic = async function () {
    if (!allTopicsList.length) return;
    const curItem = allTopicsList.find(x => x.moduleIdx === currentModuleIdx && x.topicIdx === currentTopicIdx);
    if (!curItem) return;

    const quizCard = document.getElementById("ai-topic-quiz-card");
    if (
      quizCard &&
      !completedTopicQuizzes.has(curItem.topicId) &&
      typeof api !== "undefined" &&
      api.student &&
      typeof api.student.generateTopicQuiz === "function"
    ) {
      quizCard.classList.remove("d-none");
      quizCard.scrollIntoView({ behavior: "smooth", block: "center" });
      quizCard.innerHTML = `
        <div class="text-center py-4 small text-muted">
          <div class="spinner-border spinner-border-sm text-info me-2" role="status"></div>
          Generating AI evaluation quiz for <strong>${escapeHtml(curItem.topicTitle)}</strong>...
        </div>
      `;
      try {
        const qRes = await api.student.generateTopicQuiz({
          course_id: activeCourseId,
          topic_id: curItem.topicId,
          topic_title: curItem.topicTitle,
          module_title: curItem.chapter?.title || "",
        });
        const questions = qRes?.data?.questions || [];
        if (questions.length) {
          quizCard.innerHTML = `
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
              <div>
                <h5 class="fw-bold text-dark mb-0">📝 End-of-Lesson AI Evaluation Quiz</h5>
                <small class="text-muted">Complete this quick check on <strong>${escapeHtml(curItem.topicTitle)}</strong> so AI can adapt your next lesson.</small>
              </div>
              <span class="badge bg-info-subtle text-info-emphasis rounded-pill px-3 py-1 fw-bold">${questions.length} Questions</span>
            </div>
            <div id="ai-topic-quiz-questions" class="d-flex flex-column gap-3 mb-3">
              ${questions.map((q, qi) => `
                <div class="p-3 rounded-3 bg-light border">
                  <div class="fw-semibold small text-dark mb-2">Q${qi + 1}. ${escapeHtml(q.question)}</div>
                  <div class="d-flex flex-column gap-1.5">
                    ${(q.options || []).map((opt, oi) => `
                      <label class="d-flex align-items-center gap-2 small p-2 rounded-2 bg-white border cursor-pointer">
                        <input type="radio" name="topic-quiz-q-${qi}" value="${oi}" class="form-check-input mt-0" />
                        <span>${escapeHtml(opt)}</span>
                      </label>
                    `).join("")}
                  </div>
                </div>
              `).join("")}
            </div>
            <div id="ai-topic-quiz-feedback" class="mb-3 d-none"></div>
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-primary rounded-pill px-4 fw-bold" id="btn-submit-topic-quiz">
                Submit Quiz &amp; Adapt Next Lesson →
              </button>
            </div>
          `;
          const submitQuizBtn = document.getElementById("btn-submit-topic-quiz");
          if (submitQuizBtn) {
            submitQuizBtn.addEventListener("click", async () => {
              const answers = questions.map((_, qi) => {
                const checked = quizCard.querySelector(`input[name="topic-quiz-q-${qi}"]:checked`);
                return checked ? Number(checked.value) : -1;
              });
              if (answers.some((a) => a < 0)) {
                alert("Please select an answer for all quiz questions.");
                return;
              }
              submitQuizBtn.disabled = true;
              submitQuizBtn.textContent = "Grading & Adapting Path...";
              try {
                const subRes = await api.student.submitTopicQuiz({
                  course_id: activeCourseId,
                  topic_id: curItem.topicId,
                  topic_title: curItem.topicTitle,
                  answers,
                  module_idx: curItem.moduleIdx,
                  topic_idx: curItem.topicIdx,
                });
                const resData = subRes?.data || {};
                const adj = resData.path_adjustment || {};
                completedTopicQuizzes.add(curItem.topicId);

                // Apply adaptive note to the next topic in memory
                if (adj.adjusted_lesson) {
                  const curIdx = allTopicsList.indexOf(curItem);
                  if (curIdx >= 0 && curIdx + 1 < allTopicsList.length) {
                    const nxt = allTopicsList[curIdx + 1];
                    const nxtCh = curriculumData?.chapters?.[nxt.moduleIdx];
                    const nxtDet = nxtCh?.topic_details?.[nxt.topicIdx];
                    if (nxtDet && typeof nxtDet === "object") {
                      const prefix = `[${adj.badge}] ${adj.adjusted_lesson.summary} `;
                      if (!(nxtDet.explanation || "").includes(adj.badge)) {
                        nxtDet.explanation = prefix + (nxtDet.explanation || "");
                      }
                    }
                  }
                }

                const fbBox = document.getElementById("ai-topic-quiz-feedback");
                if (fbBox) {
                  fbBox.classList.remove("d-none");
                  const alertTone = adj.action === "reinforce" ? "alert-warning" : (adj.action === "accelerate" ? "alert-success" : "alert-info");
                  const revHtml = (resData.review || []).map((rv, rIdx) => `
                    <div class="small p-2 rounded-2 mb-1 ${rv.is_correct ? "bg-success-subtle text-success-emphasis" : "bg-danger-subtle text-danger-emphasis"}">
                      <strong>Q${rIdx + 1}: ${rv.is_correct ? "✓ Correct" : "✗ Needs Review"}</strong> — ${escapeHtml(rv.explanation || "")}
                    </div>
                  `).join("");
                  fbBox.innerHTML = `
                    <div class="alert ${alertTone} rounded-3 mb-2">
                      <div class="fw-bold mb-1">${escapeHtml(adj.badge || "Quiz Evaluated")} · Score: ${resData.score_pct ?? 0}% (${resData.correct_count ?? 0}/${resData.total ?? questions.length})</div>
                      <div class="small">${escapeHtml(adj.message || "")}</div>
                      ${adj.adjusted_lesson ? `<div class="small mt-1 fw-semibold">Next Step: ${escapeHtml(adj.adjusted_lesson.title)} — ${escapeHtml(adj.adjusted_lesson.practice_task)}</div>` : ""}
                    </div>
                    ${revHtml}
                    <div id="post-quiz-fun-zone" class="mt-3"></div>
                  `;
                  renderPostQuizFunZone(
                    document.getElementById("post-quiz-fun-zone"),
                    curItem.topicTitle,
                    Number(resData.score_pct ?? 0)
                  );
                }
                submitQuizBtn.disabled = false;
                submitQuizBtn.className = "btn btn-success rounded-pill px-4 fw-bold";
                submitQuizBtn.textContent = "Continue to Adapted Next Lesson →";
                submitQuizBtn.onclick = () => proceedToNextTopicAfterQuiz(curItem);
              } catch (err) {
                alert(err?.message || "Failed to submit quiz.");
                submitQuizBtn.disabled = false;
                submitQuizBtn.textContent = "Submit Quiz & Adapt Next Lesson →";
              }
            });
          }
          return;
        }
      } catch (err) {
        console.warn("Could not generate topic quiz, proceeding directly:", err);
      }
    }

    proceedToNextTopicAfterQuiz(curItem);
  };

  function launchConfettiBurst() {
    const colors = ["#4f46e5", "#06b6d4", "#10b981", "#f59e0b", "#ec4899"];
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;";
    for (let i = 0; i < 36; i++) {
      const p = document.createElement("span");
      const left = Math.random() * 100;
      const delay = Math.random() * 0.4;
      const dur = 1.4 + Math.random() * 1.1;
      const size = 7 + Math.random() * 6;
      p.style.cssText = `position:absolute;top:-12px;left:${left}%;width:${size}px;height:${size}px;background:${colors[i % colors.length]};border-radius:${i % 2 ? "50%" : "2px"};opacity:0.95;transition:transform ${dur}s ease-out ${delay}s,opacity ${dur}s ease-in ${delay}s;`;
      wrap.appendChild(p);
      requestAnimationFrame(() => {
        p.style.transform = `translate(${(Math.random() - 0.5) * 180}px, ${window.innerHeight * 0.85}px) rotate(${360 + Math.random() * 360}deg)`;
        p.style.opacity = "0";
      });
    }
    document.body.appendChild(wrap);
    setTimeout(() => wrap.remove(), 2800);
  }

  function renderPostQuizFunZone(container, topicTitle, scorePct, isStandaloneHub = false) {
    if (!container) return;
    const earnedXp = isStandaloneHub ? 0 : (scorePct >= 85 ? 50 : (scorePct >= 60 ? 30 : 15));
    let totalXp = earnedXp;
    let streak = 1;
    try {
      totalXp = (parseInt(localStorage.getItem("ar_learning_xp") || "0", 10) || 0) + earnedXp;
      const prevStreak = parseInt(localStorage.getItem("ar_learning_streak") || "0", 10) || 0;
      streak = isStandaloneHub ? Math.max(1, prevStreak) : (prevStreak + 1);
      if (!isStandaloneHub) {
        localStorage.setItem("ar_learning_xp", String(totalXp));
        localStorage.setItem("ar_learning_streak", String(streak));
      }
    } catch (_) {}

    if (!isStandaloneHub && scorePct >= 60) launchConfettiBurst();
    const badgeName = isStandaloneHub
      ? "🎮 Learning Arcade"
      : (scorePct >= 85 ? "🏆 Topic Champion" : (scorePct >= 60 ? "🎯 Sharp Thinker" : "💪 Growth Explorer"));

    container.innerHTML = `
      <div class="p-4 rounded-4 border shadow-sm" style="background: linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%);">
        <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
          <div>
            <h5 class="fw-bold text-dark mb-0">🎮 ${isStandaloneHub ? "Learning Fun Zone &amp; Brain Puzzles" : "Post-Quiz Reward &amp; Fun Zone"}</h5>
            <small class="text-muted">Spin the Role Wheel, solve tech puzzles, and collect bonus XP!</small>
          </div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <span class="badge bg-warning-subtle text-dark rounded-pill px-3 py-1.5 fw-bold" id="fun-xp-pill">⭐ Total XP: ${totalXp}</span>
            <span class="badge bg-danger-subtle text-danger rounded-pill px-3 py-1.5 fw-bold">🔥 ${streak} Quiz Streak</span>
            <span class="badge bg-primary-subtle text-primary rounded-pill px-3 py-1.5 fw-bold">${badgeName}</span>
          </div>
        </div>

        <div class="btn-group btn-group-sm mb-3 flex-wrap" role="group">
          <button type="button" class="btn btn-primary active" data-fun-tab="wheel">🎡 Spin the Role Wheel</button>
          <button type="button" class="btn btn-outline-primary" data-fun-tab="flash">🃏 Topic Flash-Flip</button>
          <button type="button" class="btn btn-outline-primary" data-fun-tab="match">🧩 Concept Match</button>
          <button type="button" class="btn btn-outline-primary" data-fun-tab="word">🔤 Word Puzzle</button>
          <button type="button" class="btn btn-outline-primary" data-fun-tab="blitz">⚡ 20s Speed Blitz</button>
          <button type="button" class="btn btn-outline-primary" data-fun-tab="logic">🧠 Logic Puzzle</button>
          <button type="button" class="btn btn-outline-primary" data-fun-tab="bug">🐛 Bug Buster</button>
        </div>

        <div id="fun-activity-stage" class="p-3 rounded-3 bg-white border"></div>
      </div>
    `;

    const xpPill = container.querySelector("#fun-xp-pill");
    const stage = container.querySelector("#fun-activity-stage");
    let sessionBonusXp = 0;
    let activeBlitzTimer = null;
    const addBonusXp = (pts) => {
      sessionBonusXp += pts;
      totalXp += pts;
      try { localStorage.setItem("ar_learning_xp", String(totalXp)); } catch (_) {}
      if (xpPill) xpPill.textContent = `⭐ Total XP: ${totalXp} (+${earnedXp + sessionBonusXp})`;
    };

    function getLearnedRevisionItems() {
      const learned = allTopicsList.filter((item) => completedTopics.includes(item.topicId));
      const pool = learned.length ? learned : allTopicsList.slice(0, 4);
      return pool.map((item) => {
        const det = curriculumData?.chapters?.[item.moduleIdx]?.topic_details?.[item.topicIdx] || {};
        const takeaway = Array.isArray(det.key_takeaways) && det.key_takeaways.length
          ? String(det.key_takeaways[0])
          : (det.explanation ? String(det.explanation).split(".")[0] : `Core workflow of ${item.topicTitle}`);
        return {
          title: item.topicTitle,
          takeaway: takeaway.length > 78 ? takeaway.slice(0, 75) + "..." : takeaway,
          isLearned: completedTopics.includes(item.topicId),
        };
      });
    }

    function showWheel() {
      let currentDeg = 0;
      let spinning = false;
      const slices = [
        { label: "🤖 AI Engineer", pts: 30, tip: "Mini Challenge: Think of 1 real problem you could solve with an LLM prompt!" },
        { label: "🐍 Backend Dev", pts: 25, tip: "Mini Challenge: Name 2 HTTP status codes you use in REST APIs." },
        { label: "📊 Data Scientist", pts: 40, tip: "Mini Challenge: Always split train/test data before scaling features!" },
        { label: "☁️ Cloud Architect", pts: 35, tip: "Mini Challenge: Health checks + auto-scaling keep apps resilient." },
        { label: "🏆 Jackpot +50 XP", pts: 50, tip: "Bonus Jackpot! Build 1 mini project for every 3 topics you master!" },
        { label: "⚡ Fast Learner", pts: 20, tip: "Explain a concept in 2 simple sentences to lock it into memory." },
      ];
      stage.innerHTML = `
        <div class="d-flex align-items-center justify-content-around flex-wrap gap-4 py-2">
          <div class="position-relative d-flex flex-column align-items-center">
            <div style="font-size:1.3rem;line-height:1;margin-bottom:-6px;z-index:2;">🔻</div>
            <div id="spin-wheel-disc" style="width:170px;height:170px;border-radius:50%;border:5px solid #0f172a;background:conic-gradient(#4f46e5 0deg 60deg,#06b6d4 60deg 120deg,#10b981 120deg 180deg,#f59e0b 180deg 240deg,#ec4899 240deg 300deg,#6366f1 300deg 360deg);transition:transform 2.2s cubic-bezier(0.17,0.67,0.12,0.99);display:flex;align-items:center;justify-content:center;box-shadow:0 8px 24px rgba(15,23,42,0.15);">
              <div style="width:54px;height:54px;border-radius:50%;background:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:0.78rem;color:#0f172a;box-shadow:0 2px 8px rgba(0,0,0,0.15);">SPIN</div>
            </div>
          </div>
          <div style="max-width:340px;">
            <h6 class="fw-bold text-dark mb-1">🎡 Spin the Role &amp; Reward Wheel</h6>
            <p class="small text-muted mb-2" id="wheel-result-text">Spin to land on a tech role challenge &amp; win bonus XP for ${escapeHtml(topicTitle)}!</p>
            <button type="button" class="btn btn-warning fw-bold rounded-pill px-4 shadow-sm" id="btn-spin-wheel">🎡 Spin the Wheel!</button>
          </div>
        </div>
      `;
      const disc = stage.querySelector("#spin-wheel-disc");
      const spinBtn = stage.querySelector("#btn-spin-wheel");
      const resTxt = stage.querySelector("#wheel-result-text");
      if (spinBtn) {
        spinBtn.addEventListener("click", () => {
          if (spinning) return;
          spinning = true;
          spinBtn.disabled = true;
          spinBtn.textContent = "Spinning...";
          const idx = Math.floor(Math.random() * slices.length);
          const extra = 1080 + idx * 60 + 20;
          currentDeg += extra;
          if (disc) disc.style.transform = `rotate(${currentDeg}deg)`;
          setTimeout(() => {
            const pick = slices[idx];
            addBonusXp(pick.pts);
            launchConfettiBurst();
            if (resTxt) resTxt.innerHTML = `<strong class="text-success">${escapeHtml(pick.label)} (+${pick.pts} XP)!</strong><br>${escapeHtml(pick.tip)}`;
            spinBtn.disabled = false;
            spinBtn.textContent = "🎡 Spin Again";
            spinning = false;
          }, 2250);
        });
      }
    }

    function maskAnswerInHint(hintText, answerWord) {
      if (!hintText || !answerWord) return hintText || "";
      const escaped = answerWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return String(hintText).replace(new RegExp(`\\b${escaped}[a-z]*`, "gi"), "_____");
    }

    function showWordPuzzle() {
      const learnedItems = getLearnedRevisionItems();
      const dynamicWords = [];
      learnedItems.forEach((it) => {
        const tokens = String(it.title || "").toUpperCase().replace(/[^A-Z\s]/g, " ").split(/\s+/);
        tokens.forEach((tok) => {
          if (tok.length >= 6 && tok.length <= 14 && !["MODULE", "BASICS", "SYSTEM", "SYSTEMS", "COURSE", "PROJECT", "LEARNING", "CONCEPTS"].includes(tok)) {
            if (!dynamicWords.some((d) => d.word === tok)) {
              const rawHint = `Concept from "${maskAnswerInHint(it.title, tok)}": ${maskAnswerInHint(it.takeaway, tok)}`;
              dynamicWords.push({
                word: tok,
                hint: maskAnswerInHint(rawHint, tok),
                len: tok.length,
              });
            }
          }
        });
      });
      const challengeWords = [
        { word: "DECORATOR", hint: "A structural pattern or wrapper function that extends behavior without modifying original source code." },
        { word: "MIDDLEWARE", hint: "Software layer sitting between incoming requests and route handlers to handle auth, logging, or validation." },
        { word: "POLYMORPHISM", hint: "OOP principle allowing different classes to share the same interface with distinct implementations." },
        { word: "CONCURRENCY", hint: "Managing multiple overlapping tasks or I/O operations efficiently without blocking execution." },
        { word: "NORMALIZATION", hint: "Relational database design process that reduces redundancy and improves data integrity." },
        { word: "SERIALIZATION", hint: "Converting in-memory objects or data structures into JSON or byte streams for storage or transfer." },
      ];
      const words = dynamicWords.length >= 2 ? [...dynamicWords.slice(0, 4), ...challengeWords.slice(0, 3)] : challengeWords;
      let wIdx = Math.floor(Math.random() * words.length);
      function renderWord() {
        const item = words[wIdx];
        const safeHint = maskAnswerInHint(item.hint, item.word);
        let scrambled = item.word.split("").sort(() => Math.random() - 0.5).join(" ");
        if (scrambled.replace(/\s+/g, "") === item.word) {
          scrambled = item.word.split("").reverse().join(" ");
        }
        stage.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small fw-bold text-dark">🔤 Technical Term Scramble (+25 XP)</span>
            <span class="badge bg-secondary-subtle text-dark rounded-pill">${item.word.length} letters</span>
          </div>
          <div class="p-3 rounded-3 bg-light border text-center fw-bold fs-5 mb-2" style="letter-spacing:4px;">${escapeHtml(scrambled)}</div>
          <div id="word-hint-box" class="small text-muted fst-italic mb-2 d-none">💡 Clue: ${escapeHtml(safeHint)}</div>
          <div class="input-group input-group-sm mb-2">
            <input type="text" id="word-puzzle-input" class="form-control" placeholder="Type the unscrambled technical term..." />
            <button type="button" class="btn btn-primary fw-semibold" id="btn-check-word">Check</button>
            <button type="button" class="btn btn-outline-warning" id="btn-show-word-hint">💡 Clue</button>
            <button type="button" class="btn btn-outline-secondary" id="btn-next-word">Next</button>
          </div>
          <div id="word-puzzle-status" class="small text-muted">Unscramble the term above (click 💡 Clue only if stuck).</div>
        `;
        const inp = stage.querySelector("#word-puzzle-input");
        const st = stage.querySelector("#word-puzzle-status");
        const chk = stage.querySelector("#btn-check-word");
        const nxt = stage.querySelector("#btn-next-word");
        const hintBtn = stage.querySelector("#btn-show-word-hint");
        const hintBox = stage.querySelector("#word-hint-box");
        let usedHint = false;
        if (hintBtn && hintBox) {
          hintBtn.addEventListener("click", () => {
            usedHint = true;
            hintBox.classList.remove("d-none");
            hintBtn.disabled = true;
          });
        }
        if (chk && inp) {
          inp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); chk.click(); }
          });
          chk.addEventListener("click", () => {
            if (inp.value.trim().toUpperCase() === item.word) {
              const pts = usedHint ? 15 : 25;
              addBonusXp(pts);
              launchConfettiBurst();
              if (st) st.innerHTML = `<strong class="text-success">🎉 Correct! "${item.word}" (+${pts} Bonus XP)!</strong>`;
              chk.disabled = true;
              inp.disabled = true;
            } else if (st) {
              st.textContent = "Not quite — check the letter count and try again!";
            }
          });
        }
        if (nxt) {
          nxt.addEventListener("click", () => { wIdx = (wIdx + 1) % words.length; renderWord(); });
        }
      }
      renderWord();
    }

    function showLogicPuzzle() {
      const puzzles = [
        {
          q: "What does this Python code output?\n\ndef add_item(x, box=[]):\n  box.append(x)\n  return box\nprint(add_item(1), add_item(2))",
          opts: ["[1] [2]", "[1, 2] [1, 2]", "[1] [1, 2]", "TypeError"],
          ans: 1,
          exp: "Mutable default arguments are evaluated once at function definition, so both calls mutate and return the same list [1, 2].",
        },
        {
          q: "In SQL, if table T has 5 rows and column `score` has values [10, 20, NULL, 30, NULL], what does COUNT(score) vs COUNT(*) return?",
          opts: ["3 and 5", "5 and 5", "3 and 3", "NULL and 5"],
          ans: 0,
          exp: "COUNT(col) ignores NULL values (3), whereas COUNT(*) counts all rows (5).",
        },
        {
          q: "What is the time complexity of finding a pair in a sorted array of size N that sums to a target using two pointers?",
          opts: ["O(N log N)", "O(N^2)", "O(N)", "O(log N)"],
          ans: 2,
          exp: "Two pointers traverse from both ends inward at most N steps total -> O(N) time and O(1) space.",
        },
        {
          q: "In JavaScript, what is logged?\n\nconsole.log('A');\nsetTimeout(() => console.log('B'), 0);\nPromise.resolve().then(() => console.log('C'));\nconsole.log('D');",
          opts: ["A, B, C, D", "A, D, B, C", "A, D, C, B", "A, C, D, B"],
          ans: 2,
          exp: "Synchronous logs run first (A, D), then the microtask queue (Promise -> C), then the macrotask queue (setTimeout -> B).",
        },
      ];
      let pIdx = Math.floor(Math.random() * puzzles.length);
      function renderLogic() {
        const pz = puzzles[pIdx];
        stage.innerHTML = `
          <div class="small fw-bold text-dark mb-2">🧠 Engineering &amp; Output Puzzle (+30 XP)</div>
          <pre class="p-2.5 rounded-2 bg-light border small text-dark mb-2" style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(pz.q)}</pre>
          <div class="d-flex flex-column gap-1.5 mb-2">
            ${pz.opts.map((o, oi) => `<button type="button" class="btn btn-sm btn-outline-secondary text-start logic-opt" data-oi="${oi}">${escapeHtml(o)}</button>`).join("")}
          </div>
          <div class="d-flex justify-content-between align-items-center">
            <span id="logic-status" class="small text-muted">Analyze carefully and pick your answer!</span>
            <button type="button" class="btn btn-xs btn-outline-primary rounded-pill" id="btn-next-logic">Next Puzzle →</button>
          </div>
        `;
        const st = stage.querySelector("#logic-status");
        let logicSolved = false;
        stage.querySelectorAll(".logic-opt").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (logicSolved) return;
            if (Number(btn.getAttribute("data-oi")) === pz.ans) {
              logicSolved = true;
              btn.className = "btn btn-sm btn-success text-start";
              stage.querySelectorAll(".logic-opt").forEach((b) => { b.disabled = true; });
              addBonusXp(30);
              launchConfettiBurst();
              if (st) st.innerHTML = `<strong class="text-success">✓ Correct (+30 XP)!</strong> ${escapeHtml(pz.exp)}`;
            } else {
              btn.className = "btn btn-sm btn-outline-danger text-start";
              if (st) st.textContent = "Not quite — trace the execution step by step!";
            }
          });
        });
        const nxt = stage.querySelector("#btn-next-logic");
        if (nxt) nxt.addEventListener("click", () => { pIdx = (pIdx + 1) % puzzles.length; renderLogic(); });
      }
      renderLogic();
    }

    function showBlitz() {
      const items = [
        { q: "True or False: Using an index on a frequently filtered SQL column speeds up reads but slightly slows down writes.", a: true },
        { q: "True or False: HTTP 401 Unauthorized and 403 Forbidden mean the exact same thing.", a: false },
        { q: "True or False: Hashing passwords with bcrypt is safer than encrypting them with a reversible key.", a: true },
      ];
      let idx = 0;
      let blitzScore = 0;
      let secs = 20;

      function renderBlitzQ() {
        if (idx >= items.length || secs <= 0) {
          if (activeBlitzTimer) { clearInterval(activeBlitzTimer); activeBlitzTimer = null; }
          const bonus = blitzScore * 10;
          if (bonus > 0) addBonusXp(bonus);
          stage.innerHTML = `<div class="small fw-semibold text-success">⚡ Speed Blitz Complete! You got ${blitzScore}/${items.length} right and earned +${bonus} Bonus XP!</div>`;
          return;
        }
        const cur = items[idx];
        stage.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2 small">
            <span class="fw-bold text-primary">Round ${idx + 1}/${items.length}</span>
            <span class="badge bg-dark rounded-pill" id="blitz-timer">⏱ ${secs}s</span>
          </div>
          <div class="small fw-semibold text-dark mb-2">${escapeHtml(cur.q)}</div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-sm btn-outline-success rounded-pill px-3" data-ans="true">✓ True</button>
            <button type="button" class="btn btn-sm btn-outline-danger rounded-pill px-3" data-ans="false">✗ False</button>
          </div>
        `;
        stage.querySelectorAll("[data-ans]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if ((btn.getAttribute("data-ans") === "true") === cur.a) blitzScore++;
            idx++;
            renderBlitzQ();
          });
        });
      }

      if (activeBlitzTimer) { clearInterval(activeBlitzTimer); activeBlitzTimer = null; }
      activeBlitzTimer = setInterval(() => {
        secs--;
        const tEl = stage.querySelector("#blitz-timer");
        if (tEl) tEl.textContent = `⏱ ${secs}s`;
        if (secs <= 0) renderBlitzQ();
      }, 1000);
      renderBlitzQ();
    }

    function showMatch() {
      const learned = getLearnedRevisionItems();
      const pairs = learned.length >= 2
        ? learned.slice(0, 3).map((it) => ({ term: it.title, def: it.takeaway }))
        : [
            { term: "Modular Code", def: "Small reusable functions" },
            { term: "Edge Case", def: "Unusual or boundary input" },
            { term: "Refactor", def: "Improve structure without changing behavior" },
          ];
      let selectedTerm = null;
      let matched = 0;
      const shuffledDefs = [...pairs].sort(() => Math.random() - 0.5);
      stage.innerHTML = `
        <div class="small fw-bold text-dark mb-2">🧩 Match each concept on the left with its meaning on the right (+20 XP):</div>
        <div class="row g-2 small">
          <div class="col-6 d-flex flex-column gap-1.5" id="match-terms">
            ${pairs.map((p) => `<button type="button" class="btn btn-sm btn-outline-primary text-start match-term" data-term="${escapeHtml(p.term)}">${escapeHtml(p.term)}</button>`).join("")}
          </div>
          <div class="col-6 d-flex flex-column gap-1.5" id="match-defs">
            ${shuffledDefs.map((p) => `<button type="button" class="btn btn-sm btn-outline-secondary text-start match-def" data-term="${escapeHtml(p.term)}">${escapeHtml(p.def)}</button>`).join("")}
          </div>
        </div>
        <div id="match-status" class="small mt-2 text-muted">Pick a concept first.</div>
      `;
      const stEl = stage.querySelector("#match-status");
      stage.querySelectorAll(".match-term").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedTerm = btn.getAttribute("data-term");
          stage.querySelectorAll(".match-term").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          if (stEl) stEl.textContent = `Selected "${selectedTerm}" — now click its matching meaning.`;
        });
      });
      stage.querySelectorAll(".match-def").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!selectedTerm) return;
          if (btn.getAttribute("data-term") === selectedTerm) {
            btn.disabled = true;
            btn.className = "btn btn-sm btn-success text-start";
            const tBtn = stage.querySelector(`.match-term[data-term="${CSS.escape(selectedTerm)}"]`);
            if (tBtn) { tBtn.disabled = true; tBtn.className = "btn btn-sm btn-success text-start"; }
            matched++;
            selectedTerm = null;
            if (matched === pairs.length) {
              addBonusXp(20);
              launchConfettiBurst();
              if (stEl) stEl.innerHTML = `<strong class="text-success">🎉 All matched! +20 Bonus XP earned!</strong>`;
            } else if (stEl) {
              stEl.textContent = `Nice match! (${matched}/${pairs.length})`;
            }
          } else if (stEl) {
            stEl.textContent = "Not quite — try another meaning!";
          }
        });
      });
    }

    function showBugBuster() {
      const challenges = [
        {
          code: "funcs = [lambda: i for i in range(3)]\nprint([f() for f in funcs])",
          prompt: "Why does this print [2, 2, 2] instead of [0, 1, 2]?",
          options: [
            "Closures capture `i` by reference (late binding); fix with `lambda i=i: i`",
            "List comprehensions always reverse loop indices",
            "Python range(3) yields [2, 2, 2] inside lambdas",
          ],
          answer: 0,
        },
        {
          code: "async def fetch_all(urls):\n  results = []\n  for u in urls:\n    results.append(await fetch(u))\n  return results",
          prompt: "What performance bug is in fetch_all?",
          options: [
            "Awaiting inside the loop runs requests sequentially instead of concurrently with asyncio.gather",
            "async def cannot return a list",
            "for loops cannot contain await in Python",
          ],
          answer: 0,
        },
      ];
      const ch = challenges[Math.floor(Math.random() * challenges.length)];
      let solved = false;
      stage.innerHTML = `
        <div class="small fw-bold text-dark mb-2">🐛 Bug Buster (+25 XP): ${escapeHtml(ch.prompt)}</div>
        <pre class="p-2 rounded-2 bg-dark text-light small mb-2" style="font-size:0.78rem;">${escapeHtml(ch.code)}</pre>
        <div class="d-flex flex-column gap-1.5">
          ${ch.options.map((o, oi) => `<button type="button" class="btn btn-sm btn-outline-secondary text-start bug-opt" data-oi="${oi}">${escapeHtml(o)}</button>`).join("")}
        </div>
        <div id="bug-status" class="small mt-2 text-muted">Pick the fix to squash the bug!</div>
      `;
      const bSt = stage.querySelector("#bug-status");
      stage.querySelectorAll(".bug-opt").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (solved) return;
          if (Number(btn.getAttribute("data-oi")) === ch.answer) {
            solved = true;
            btn.className = "btn btn-sm btn-success text-start";
            stage.querySelectorAll(".bug-opt").forEach((b) => { b.disabled = true; });
            addBonusXp(25);
            launchConfettiBurst();
            if (bSt) bSt.innerHTML = `<strong class="text-success">🎉 Bug squashed! +25 Bonus XP earned!</strong>`;
          } else {
            btn.className = "btn btn-sm btn-outline-danger text-start";
            if (bSt) bSt.textContent = "Not that one — check the code line again!";
          }
        });
      });
    }

    function showFlashFlip() {
      const cards = getLearnedRevisionItems();
      if (!cards.length) {
        stage.innerHTML = `<div class="small text-muted">Complete your first topic to unlock Topic Flash-Flip revision cards!</div>`;
        return;
      }
      let cIdx = 0;
      let flipped = false;
      function renderCard() {
        const c = cards[cIdx];
        stage.innerHTML = `
          <div class="d-flex justify-content-between align-items-center mb-2 small">
            <span class="fw-bold text-dark">🃏 Topic Revision Flash-Flip (${cIdx + 1}/${cards.length})</span>
            <span class="badge ${c.isLearned ? "bg-success-subtle text-success" : "bg-info-subtle text-info-emphasis"} rounded-pill">${c.isLearned ? "Learned Topic" : "Active Topic"}</span>
          </div>
          <div class="p-4 rounded-3 border text-center mb-3" id="flash-card-box" style="background:#f8fafc; cursor:pointer; min-height:110px; display:flex; flex-direction:column; justify-content:center;">
            <div class="small text-uppercase text-muted fw-bold mb-1">${flipped ? "Key Takeaway" : "Topic (Click to Flip)"}</div>
            <div class="fw-bold ${flipped ? "text-success" : "text-primary"}">${escapeHtml(flipped ? c.takeaway : c.title)}</div>
          </div>
          <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <button type="button" class="btn btn-sm btn-outline-primary rounded-pill px-3" id="btn-flip-card">🔄 Flip Card</button>
            <div class="d-flex gap-2">
              <button type="button" class="btn btn-sm btn-success rounded-pill px-3" id="btn-got-it">✓ Got It! (+10 XP)</button>
              <button type="button" class="btn btn-sm btn-outline-secondary rounded-pill px-3" id="btn-next-flash">Next →</button>
            </div>
          </div>
        `;
        const box = stage.querySelector("#flash-card-box");
        const flipBtn = stage.querySelector("#btn-flip-card");
        const gotBtn = stage.querySelector("#btn-got-it");
        const nxtBtn = stage.querySelector("#btn-next-flash");
        const doFlip = () => { flipped = !flipped; renderCard(); };
        if (box) box.addEventListener("click", doFlip);
        if (flipBtn) flipBtn.addEventListener("click", doFlip);
        if (gotBtn) {
          gotBtn.addEventListener("click", () => {
            addBonusXp(10);
            cIdx = (cIdx + 1) % cards.length;
            flipped = false;
            renderCard();
          });
        }
        if (nxtBtn) {
          nxtBtn.addEventListener("click", () => {
            cIdx = (cIdx + 1) % cards.length;
            flipped = false;
            renderCard();
          });
        }
      }
      renderCard();
    }

    container.querySelectorAll("[data-fun-tab]").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        if (activeBlitzTimer) { clearInterval(activeBlitzTimer); activeBlitzTimer = null; }
        container.querySelectorAll("[data-fun-tab]").forEach((b) => {
          b.classList.remove("btn-primary", "active");
          b.classList.add("btn-outline-primary");
        });
        tabBtn.classList.remove("btn-outline-primary");
        tabBtn.classList.add("btn-primary", "active");
        const mode = tabBtn.getAttribute("data-fun-tab");
        if (mode === "wheel") showWheel();
        else if (mode === "flash") showFlashFlip();
        else if (mode === "word") showWordPuzzle();
        else if (mode === "logic") showLogicPuzzle();
        else if (mode === "blitz") showBlitz();
        else if (mode === "bug") showBugBuster();
        else showMatch();
      });
    });

    showWheel();
  }

  window.goToPreviousTopic = function () {
    if (!allTopicsList.length) return;
    const curItem = allTopicsList.find(x => x.moduleIdx === currentModuleIdx && x.topicIdx === currentTopicIdx);
    const currentIndex = allTopicsList.indexOf(curItem);
    if (currentIndex > 0) {
      const prevItem = allTopicsList[currentIndex - 1];
      openTopicLesson(prevItem.moduleIdx, prevItem.topicIdx);
    }
  };

  window.toggleCurrentTopicComplete = async function () {
    if (!allTopicsList.length) return;
    const curItem = allTopicsList.find(x => x.moduleIdx === currentModuleIdx && x.topicIdx === currentTopicIdx);
    if (!curItem) return;

    const idx = completedTopics.indexOf(curItem.topicId);
    if (idx >= 0) {
      completedTopics.splice(idx, 1);
    } else {
      completedTopics.push(curItem.topicId);
    }

    try {
      if (typeof api !== "undefined" && api.studyMaterials && typeof api.studyMaterials.completeTopic === "function") {
        api.studyMaterials.completeTopic({ topic_id: curItem.topicId, phase_num: curItem.stageNum });
      }
    } catch (e) {
      console.warn("API toggle error:", e);
    }

    renderCurrentTopic();
    renderAllTopicsDirectory();
    renderCurriculumOutline();
    updateProgressBars();
  };

  window.toggleOutlineModule = function (mIdx) {
    const el = document.getElementById(`outline-sublist-${mIdx}`);
    if (el) {
      if (el.classList.contains("d-none")) {
        el.classList.remove("d-none");
        el.classList.add("d-block");
      } else {
        el.classList.remove("d-block");
        el.classList.add("d-none");
      }
    }
  };

  window.toggleSolutionBox = function (chNum, tIdx) {
    const el = document.getElementById(`solution-box-${chNum}-${tIdx}`);
    if (el) {
      el.style.display = (el.style.display === "none" || !el.style.display) ? "block" : "none";
    }
  };

  window.selectQuizOption = function (el, isCorrect) {
    const parent = el.closest(".d-flex.flex-column");
    if (parent) {
      parent.querySelectorAll(".quiz-option-btn").forEach(item => {
        item.classList.remove("selected-correct", "selected-incorrect");
      });
    }
    if (isCorrect) {
      el.classList.add("selected-correct");
      const quizCard = document.getElementById("ai-topic-quiz-card");
      const curItem = allTopicsList.find(x => x.moduleIdx === currentModuleIdx && x.topicIdx === currentTopicIdx);
      if (quizCard && quizCard.classList.contains("d-none")) {
        quizCard.classList.remove("d-none");
        renderPostQuizFunZone(quizCard, curItem ? curItem.topicTitle : "Current Topic", 100);
      }
    } else {
      el.classList.add("selected-incorrect");
    }
  };

  window.filterOutlineTopics = function (query) {
    const q = (query || "").trim().toLowerCase();
    const items = document.querySelectorAll(".topic-nav-sidebar-item");
    items.forEach(item => {
      const text = item.getAttribute("data-search") || "";
      if (!q || text.includes(q)) {
        item.style.display = "flex";
      } else {
        item.style.display = "none";
      }
    });
  };

  async function loadAiTopicQA(curItem, regenerate = false) {
    const listEl = document.getElementById("ai-topic-qa-list");
    const regenBtn = document.getElementById("btn-regenerate-topic-qa");
    if (!listEl || !curItem) return;

    if (regenBtn) {
      regenBtn.onclick = () => loadAiTopicQA(curItem, true);
      regenBtn.disabled = true;
    }
    listEl.innerHTML = `<div class="text-center py-4 text-muted small"><div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>Generating tailored questions for ${escapeHtml(curItem.topicTitle)}...</div>`;

    try {
      if (typeof api === "undefined" || !api.student || typeof api.student.generateTopicQA !== "function") {
        listEl.innerHTML = `<div class="alert alert-warning small mb-0">Sign in to access AI-generated topic Q&amp;A practice.</div>`;
        return;
      }
      const res = await api.student.generateTopicQA({
        course_id: activeCourseId,
        topic_id: curItem.id,
        topic_title: curItem.topicTitle,
        module_title: curItem.chapterTitle || "",
        regenerate: Boolean(regenerate),
      });
      const payload = res?.data || {};
      updateTopicMasteryUI(payload.mastery_percent || 0, payload.passed || false);
      renderAiTopicQAQuestions(curItem, payload.questions || []);
    } catch (err) {
      listEl.innerHTML = `<div class="alert alert-light border small text-muted mb-0">Could not load AI Topic Q&amp;A right now (${escapeHtml(err?.message || "sign in required")}).</div>`;
    } finally {
      if (regenBtn) regenBtn.disabled = false;
    }
  }

  function updateTopicMasteryUI(masteryPct, passed) {
    const badge = document.getElementById("ai-qa-mastery-badge");
    const bar = document.getElementById("ai-qa-mastery-bar");
    const pct = Math.max(0, Math.min(100, Number(masteryPct || 0)));
    if (badge) {
      badge.textContent = passed ? `Mastery: ${pct}% ✓ Passed` : `Mastery: ${pct}%`;
      badge.className = passed
        ? "badge bg-success-subtle text-success rounded-pill px-3 py-1 fw-bold"
        : "badge bg-primary-subtle text-primary rounded-pill px-3 py-1 fw-bold";
    }
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.className = passed ? "progress-bar bg-success" : "progress-bar bg-primary";
    }
  }

  function renderAiQaFeedbackHtml(result) {
    if (!result) return "";
    const ok = Boolean(result.is_correct);
    return `
      <div class="mt-2 p-3 rounded-3 border ${ok ? "bg-success-subtle border-success-subtle" : "bg-warning-subtle border-warning-subtle"} small">
        <div class="d-flex justify-content-between align-items-center mb-1">
          <strong class="${ok ? "text-success" : "text-dark"}">${ok ? "✓ Correct / Strong Answer" : "⚠️ Needs Review"} (${Number(result.score_percent || 0)}%)</strong>
        </div>
        <div class="text-dark mb-1">${escapeHtml(result.feedback || "")}</div>
        ${result.correct_answer ? `<div class="text-secondary mb-1"><strong>Correct Answer:</strong> ${escapeHtml(result.correct_answer)}</div>` : ""}
        ${result.explanation ? `<div class="text-secondary"><strong>Explanation:</strong> ${escapeHtml(result.explanation)}</div>` : ""}
      </div>
    `;
  }

  function renderAiTopicQAQuestions(curItem, questions) {
    const listEl = document.getElementById("ai-topic-qa-list");
    if (!listEl) return;
    if (!questions.length) {
      listEl.innerHTML = `<div class="text-muted small">No questions generated yet. Click "New Questions" to retry.</div>`;
      return;
    }

    listEl.innerHTML = questions.map((q, idx) => {
      const prevHtml = q.previous_result ? renderAiQaFeedbackHtml(q.previous_result) : "";
      if (q.type === "open_ended") {
        return `
          <div class="p-3 rounded-3 bg-light border" data-ai-qid="${escapeHtml(q.id)}">
            <div class="fw-bold small text-dark mb-2">Q${idx + 1} (Conceptual Q&amp;A): ${escapeHtml(q.question)}</div>
            <textarea class="form-control form-control-sm mb-2 ai-open-answer-input" rows="2" placeholder="Write your explanation here..."></textarea>
            <button type="button" class="btn btn-sm btn-primary rounded-pill px-3 fw-semibold ai-open-eval-btn">🤖 Evaluate My Answer</button>
            <div class="ai-qa-feedback-slot">${prevHtml}</div>
          </div>
        `;
      }
      return `
        <div class="p-3 rounded-3 bg-light border" data-ai-qid="${escapeHtml(q.id)}">
          <div class="fw-bold small text-dark mb-2">Q${idx + 1}: ${escapeHtml(q.question)}</div>
          <div class="d-flex flex-column gap-1.5">
            ${(q.options || []).map((opt, oIdx) => `
              <button type="button" class="btn btn-sm btn-white border text-start d-flex align-items-center gap-2 py-2 px-3 rounded-3 ai-mcq-opt-btn" data-opt-idx="${oIdx}">
                <span class="badge bg-light text-dark border rounded-circle">${String.fromCharCode(65 + oIdx)}</span>
                <span class="small flex-grow-1">${escapeHtml(opt)}</span>
              </button>
            `).join("")}
          </div>
          <div class="ai-qa-feedback-slot">${prevHtml}</div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".ai-mcq-opt-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const card = btn.closest("[data-ai-qid]");
        const qid = card.getAttribute("data-ai-qid");
        const optIdx = parseInt(btn.getAttribute("data-opt-idx"), 10);
        const slot = card.querySelector(".ai-qa-feedback-slot");
        slot.innerHTML = `<div class="small text-muted mt-2">Evaluating answer...</div>`;
        try {
          const res = await api.student.evaluateTopicQA({
            course_id: activeCourseId,
            topic_id: curItem.id,
            question_id: qid,
            selected_option_index: optIdx,
          });
          const data = res?.data || {};
          slot.innerHTML = renderAiQaFeedbackHtml(data);
          updateTopicMasteryUI(data.topic_mastery_percent, data.topic_passed);
          if (data.topic_passed && !completedTopics.includes(curItem.id)) {
            completedTopics.push(curItem.id);
            updateHeaderMetadata();
            renderAllTopicsDirectory();
            renderCurriculumOutline();
          }
        } catch (err) {
          slot.innerHTML = `<div class="small text-danger mt-2">${escapeHtml(err?.message || "Evaluation failed")}</div>`;
        }
      });
    });

    listEl.querySelectorAll(".ai-open-eval-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const card = btn.closest("[data-ai-qid]");
        const qid = card.getAttribute("data-ai-qid");
        const input = card.querySelector(".ai-open-answer-input");
        const slot = card.querySelector(".ai-qa-feedback-slot");
        const ans = input ? input.value.trim() : "";
        btn.disabled = true;
        slot.innerHTML = `<div class="small text-muted mt-2">Evaluating your explanation with AI...</div>`;
        try {
          const res = await api.student.evaluateTopicQA({
            course_id: activeCourseId,
            topic_id: curItem.id,
            question_id: qid,
            user_answer: ans,
          });
          const data = res?.data || {};
          slot.innerHTML = renderAiQaFeedbackHtml(data);
          updateTopicMasteryUI(data.topic_mastery_percent, data.topic_passed);
          if (data.topic_passed && !completedTopics.includes(curItem.id)) {
            completedTopics.push(curItem.id);
            updateHeaderMetadata();
            renderAllTopicsDirectory();
            renderCurriculumOutline();
          }
        } catch (err) {
          slot.innerHTML = `<div class="small text-danger mt-2">${escapeHtml(err?.message || "Evaluation failed")}</div>`;
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function initAiCourseAssistant() {
    const chatBox = document.getElementById("ai-assistant-chat-box");
    const inputEl = document.getElementById("ai-assistant-input");
    const sendBtn = document.getElementById("btn-ai-assistant-send");
    const resetBtn = document.getElementById("btn-ai-assistant-reset");
    const genBtn = document.getElementById("btn-ai-generate-custom-course");
    const progLabel = document.getElementById("ai-assistant-progress-label");
    const savedListEl = document.getElementById("ai-saved-courses-list");
    if (!chatBox || chatBox.dataset.bound === "1") return;
    chatBox.dataset.bound = "1";

    function renderChatHistory(data) {
      const history = Array.isArray(data?.history) ? data.history : [];
      chatBox.innerHTML = history.map((msg) => {
        const isUser = msg.role === "user";
        return `
          <div class="d-flex mb-2 ${isUser ? "justify-content-end" : "justify-content-start"}">
            <div class="p-3 rounded-4 small ${isUser ? "bg-primary text-white" : "bg-white border text-dark shadow-sm"}"
                 style="max-width: 82%; white-space: pre-line; line-height: 1.55;">
              ${escapeHtml(msg.content || "")}
            </div>
          </div>
        `;
      }).join("");
      chatBox.scrollTop = chatBox.scrollHeight;
      if (progLabel) {
        progLabel.textContent = `Step ${Math.min(data?.step || 0, data?.total_steps || 4)} of ${data?.total_steps || 4}`;
      }
      if (genBtn) {
        genBtn.disabled = !Boolean(data?.ready_to_generate);
      }
    }

    async function loadSavedCourses() {
      if (!savedListEl || !api?.student?.listAiCustomCourses) return;
      try {
        const res = await api.student.listAiCustomCourses();
        const list = Array.isArray(res?.data) ? res.data : [];
        if (!list.length) {
          savedListEl.innerHTML = `<div class="small text-muted fst-italic">No personalized courses created yet.</div>`;
          return;
        }
        savedListEl.innerHTML = list.map((c) => `
          <div class="p-3 rounded-3 bg-light border">
            <div class="fw-bold small text-dark mb-1">${escapeHtml(c.title || "Custom Course")}</div>
            <div class="text-muted mb-2" style="font-size: 0.74rem;">${escapeHtml(c.subtitle || "")}</div>
            <button type="button" class="btn btn-sm btn-primary rounded-pill px-3 fw-semibold open-custom-ai-course-btn" data-cid="${escapeHtml(c.course_id || c.id)}">
              🚀 Open in Lesson Studio
            </button>
          </div>
        `).join("");
        savedListEl.querySelectorAll(".open-custom-ai-course-btn").forEach((b) => {
          b.addEventListener("click", () => {
            const cid = b.getAttribute("data-cid");
            if (cid) {
              window.location.href = `course-learning.html?course=${encodeURIComponent(cid)}&start=true`;
            }
          });
        });
      } catch (_) { }
    }

    async function generateAndOpenCourse() {
      if (!api?.student?.generateAiCustomCourse) return;
      if (genBtn) {
        genBtn.disabled = true;
        genBtn.textContent = "⏳ Creating Your Course...";
      }
      try {
        const schedEl = document.getElementById("onboarding-schedule-profile");
        const minsEl = document.getElementById("onboarding-daily-minutes");
        const scheduleProfile = schedEl ? schedEl.value : "College Student";
        const dailyMinutes = minsEl ? Number(minsEl.value || 30) : 30;
        const res = await api.student.generateAiCustomCourse({
          requirements: {
            schedule_profile: scheduleProfile,
            daily_minutes: dailyMinutes,
          },
        });
        const created = res?.data;
        if (created) {
          curriculumData = created;
          activeCourseId = created.course_id || created.id;
          buildTopicsList(curriculumData);
          renderAllTopicsDirectory();
          renderCurriculumOutline();
          await loadSavedCourses();
          openTopicLesson(0, 0);
        }
      } catch (err) {
        alert(err?.message || "Could not generate personalized course.");
      } finally {
        if (genBtn) {
          genBtn.disabled = false;
          genBtn.textContent = "✨ Generate My Personalized Course";
        }
      }
    }

    async function sendAssistantMessage(text, reset = false) {
      if (!api?.student?.aiCourseChat) {
        renderChatHistory({
          step: 0,
          total_steps: 4,
          ready_to_generate: false,
          history: [{ role: "assistant", content: "Hi! I'm your AI Learning Architect. What topics or technology areas interest you most? (Please sign in if prompted so I can save your personalized course.)" }],
        });
        return;
      }
      if (sendBtn) sendBtn.disabled = true;
      try {
        const res = await api.student.aiCourseChat({ message: text || "", reset });
        if (res?.data) {
          renderChatHistory(res.data);
          if (res.data.auto_generate_ready && text && !reset) {
            await generateAndOpenCourse();
          }
        }
      } catch (err) {
        renderChatHistory({
          step: 0,
          total_steps: 4,
          ready_to_generate: false,
          history: [{ role: "assistant", content: `Hi! I'm your AI Learning Architect. What topics or technology areas interest you most?\n\n(${err?.message || "Sign in as a candidate to save your personalized course."})` }],
        });
      } finally {
        if (sendBtn) sendBtn.disabled = false;
      }
    }

    if (sendBtn && inputEl) {
      sendBtn.addEventListener("click", () => {
        const val = inputEl.value.trim();
        if (!val) return;
        inputEl.value = "";
        sendAssistantMessage(val, false);
      });
      inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          sendBtn.click();
        }
      });
    }

    document.querySelectorAll(".ai-quick-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (inputEl) {
          inputEl.value = chip.textContent.trim();
          inputEl.focus();
        }
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", () => sendAssistantMessage("", true));
    }

    if (genBtn) {
      genBtn.addEventListener("click", generateAndOpenCourse);
    }

    sendAssistantMessage("", false);
    loadSavedCourses();
  }

  window.addEventListener("hashchange", activateAiAssistantTabIfRequested);

  // Auto-init on page load
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCourseLearning);
  } else {
    initCourseLearning();
  }

  document.addEventListener("ar:auth-ready", () => {
    if (!_courseLearningInitialized && !_initCourseLearningPromise) {
      initCourseLearning();
    }
  });
})();
