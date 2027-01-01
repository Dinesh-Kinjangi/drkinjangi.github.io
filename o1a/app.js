(function () {
  const STORE_KEY = "o1a_command_center_v1";
  const D = window.O1A_DATA;

  function defaultState() {
    return {
      tasksDone: {},
      exhibitsDone: {},
      sprintTasksDone: {},
      sprintEvidence: {},
      atsDeliverables: D.atsDeliverables.map((a) => ({ ...a })),
      reviews: D.initialReviews.map((r) => ({ ...r })),
      letters: D.letters.map((l) => ({ ...l })),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        tasksDone: parsed.tasksDone || {},
        exhibitsDone: parsed.exhibitsDone || {},
        sprintTasksDone: parsed.sprintTasksDone || {},
        sprintEvidence: parsed.sprintEvidence || {},
        atsDeliverables: Array.isArray(parsed.atsDeliverables) ? parsed.atsDeliverables : D.atsDeliverables.map((a) => ({ ...a })),
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : D.initialReviews,
        letters: Array.isArray(parsed.letters) ? parsed.letters : D.letters,
      };
    } catch {
      return defaultState();
    }
  }

  let state = loadState();
  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    updateMetrics();
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  // Accessible tabs
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  function activateTab(tab) {
    const target = tab.dataset.tab;
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    panels.forEach((p) => {
      const on = p.id === `panel-${target}`;
      p.hidden = !on;
      if (on) p.setAttribute("tabindex", "0");
      else p.removeAttribute("tabindex");
    });
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = tabs[(idx + 1) % tabs.length];
        next.focus();
        activateTab(next);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
        prev.focus();
        activateTab(prev);
      }
    });
  });

  // Render Overview
  function renderOverview() {
    const grid = document.getElementById("criteria-grid");
    grid.innerHTML = "";
    D.criteria.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "criterion-card";
      btn.innerHTML = `
        <div class="criterion-top">
          <span class="badge ${c.kind}">${c.rank}</span>
          <span class="muted">${c.citation}</span>
        </div>
        <h3>${c.name}</h3>
        <div class="criterion-scores">
          <span>Now: <strong>${c.current}%</strong></span>
          <span>Apr Target: <strong>${c.target}%</strong></span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${c.current}%"></div></div>
      `;
      btn.addEventListener("click", () => openCriterionDialog(c));
      grid.appendChild(btn);
    });

    const pubList = document.getElementById("publications-list");
    pubList.innerHTML = D.publications
      .map(
        (p) => `
      <li>
        <strong>${p.title}</strong><br />
        <span class="muted">${p.authors} · <em>${p.venue}</em> · <strong>${p.citations} citations</strong></span><br />
        <span class="muted">${p.note}</span>
      </li>`
      )
      .join("");
  }

  const detailDialog = document.getElementById("detail-dialog");
  document.getElementById("dialog-close").addEventListener("click", () => detailDialog.close());
  detailDialog.addEventListener("click", (e) => {
    if (e.target === detailDialog) detailDialog.close();
  });

  function openCriterionDialog(c) {
    document.getElementById("dialog-title").textContent = `${c.name} (${c.citation})`;
    document.getElementById("dialog-body").innerHTML = `
      <p>${c.summary}</p>
      <h4>Required USCIS Exhibits</h4>
      <ul class="clean-list">${c.exhibits.map((x) => `<li>${x}</li>`).join("")}</ul>
    `;
    detailDialog.showModal();
  }

  // Render Timeline
  const ownerFilter = document.getElementById("timeline-filter-owner");
  const statusFilter = document.getElementById("timeline-filter-status");
  ownerFilter.addEventListener("change", renderTimeline);
  statusFilter.addEventListener("change", renderTimeline);

  function renderTimeline() {
    const ownerVal = ownerFilter.value;
    const statusVal = statusFilter.value;
    const wrap = document.getElementById("timeline-container");
    wrap.innerHTML = "";

    D.phases.forEach((phase) => {
      const filteredTasks = phase.tasks.filter((t) => {
        const done = !!state.tasksDone[t.id];
        if (ownerVal !== "all" && t.owner !== ownerVal) return false;
        if (statusVal === "pending" && done) return false;
        if (statusVal === "done" && !done) return false;
        return true;
      });
      if (!filteredTasks.length) return;

      const card = document.createElement("div");
      card.className = "phase-card";
      card.innerHTML = `
        <div class="phase-head">
          <h3>${phase.title}</h3>
          <span class="phase-dates">${phase.dates}</span>
        </div>
        <div class="task-list"></div>
      `;
      const list = card.querySelector(".task-list");
      filteredTasks.forEach((t) => {
        const done = !!state.tasksDone[t.id];
        const row = document.createElement("label");
        row.className = `task-item ${done ? "done" : ""}`;
        row.innerHTML = `
          <input type="checkbox" ${done ? "checked" : ""} />
          <span class="task-text">${t.text}</span>
          <span class="owner-tag">${t.owner}</span>
        `;
        row.querySelector("input").addEventListener("change", (e) => {
          state.tasksDone[t.id] = e.target.checked;
          save();
          renderTimeline();
        });
        list.appendChild(row);
      });
      wrap.appendChild(card);
    });
  }

  // Render Judging / Peer Reviews
  function renderReviews() {
    const tbody = document.getElementById("reviews-tbody");
    tbody.innerHTML = "";
    state.reviews.forEach((r, idx) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${r.venue}</strong></td>
        <td><code>${r.paperId || "—"}</code></td>
        <td>
          <select class="rev-status">
            <option ${r.status === "Invited" ? "selected" : ""}>Invited</option>
            <option ${r.status === "In Progress" ? "selected" : ""}>In Progress</option>
            <option ${r.status === "Completed" ? "selected" : ""}>Completed</option>
          </select>
        </td>
        <td><input type="date" class="rev-date" value="${r.completedDate || ""}" /></td>
        <td>
          <div class="proof-checks">
            <label><input type="checkbox" data-k="pInvite" ${r.pInvite ? "checked" : ""} /> Invite</label>
            <label><input type="checkbox" data-k="pPortal" ${r.pPortal ? "checked" : ""} /> Portal</label>
            <label><input type="checkbox" data-k="pCert" ${r.pCert ? "checked" : ""} /> Cert</label>
            <label><input type="checkbox" data-k="pVenue" ${r.pVenue ? "checked" : ""} /> IF/Board</label>
          </div>
        </td>
        <td><button type="button" class="btn ghost small del-rev">Remove</button></td>
      `;
      tr.querySelector(".rev-status").addEventListener("change", (e) => {
        state.reviews[idx].status = e.target.value;
        save();
      });
      tr.querySelector(".rev-date").addEventListener("change", (e) => {
        state.reviews[idx].completedDate = e.target.value;
        save();
      });
      tr.querySelectorAll(".proof-checks input").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          state.reviews[idx][cb.dataset.k] = e.target.checked;
          save();
        });
      });
      tr.querySelector(".del-rev").addEventListener("click", () => {
        state.reviews.splice(idx, 1);
        save();
        renderReviews();
      });
      tbody.appendChild(tr);
    });

    document.getElementById("targets-tbody").innerHTML = D.reviewTargets
      .map(
        (t) => `
      <tr>
        <td><strong>${t.venue}</strong></td>
        <td>${t.type}</td>
        <td>${t.window}</td>
        <td>${t.action} ${t.url ? `<br /><a class="btn small secondary" style="margin-top:0.35rem;text-decoration:none;" href="${t.url}" target="_blank" rel="noreferrer">Open Portal →</a>` : ""}</td>
      </tr>`
      )
      .join("");
  }

  const reviewDialog = document.getElementById("review-dialog");
  document.getElementById("add-review-btn").addEventListener("click", () => reviewDialog.showModal());
  document.getElementById("review-dialog-close").addEventListener("click", () => reviewDialog.close());
  reviewDialog.addEventListener("click", (e) => {
    if (e.target === reviewDialog) reviewDialog.close();
  });
  document.getElementById("review-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.reviews.unshift({
      id: "r_" + Date.now(),
      venue: String(fd.get("venue") || "").trim(),
      paperId: String(fd.get("paperId") || "").trim(),
      status: String(fd.get("status") || "Invited"),
      completedDate: String(fd.get("completedDate") || ""),
      pInvite: false,
      pPortal: false,
      pCert: false,
      pVenue: false,
    });
    e.target.reset();
    reviewDialog.close();
    save();
    renderReviews();
    toast("Peer review added");
  });

  // Render Letters
  const LETTER_STATUSES = ["Not Contacted", "Invited", "Committed", "Draft Sent", "Signed + CV Received"];
  function renderLetters() {
    const grid = document.getElementById("letters-grid");
    grid.innerHTML = "";
    state.letters.forEach((l, idx) => {
      const card = document.createElement("div");
      card.className = "letter-card";
      card.innerHTML = `
        <div class="letter-head">
          <div>
            <span class="badge ${l.type === "Independent" ? "target" : "backup"}">${l.type}</span>
            <h3>${l.slot}</h3>
          </div>
        </div>
        <div class="letter-controls">
          <input type="text" class="let-name" value="${l.name}" placeholder="Recommender Name & Title" />
          <select class="let-status">
            ${LETTER_STATUSES.map((s) => `<option ${l.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <p class="muted">${l.focus}</p>
      `;
      card.querySelector(".let-name").addEventListener("input", (e) => {
        state.letters[idx].name = e.target.value;
        save();
      });
      card.querySelector(".let-status").addEventListener("change", (e) => {
        state.letters[idx].status = e.target.value;
        save();
      });
      grid.appendChild(card);
    });
  }

  // Render Exhibits & RFE Red-Team
  function renderExhibitsAndRfe() {
    const exWrap = document.getElementById("exhibits-container");
    exWrap.innerHTML = "";
    D.exhibits.forEach((group) => {
      const card = document.createElement("div");
      card.className = "phase-card";
      card.innerHTML = `<h3>${group.tab}</h3><div class="task-list"></div>`;
      const list = card.querySelector(".task-list");
      group.items.forEach((item) => {
        const done = !!state.exhibitsDone[item.id];
        const row = document.createElement("label");
        row.className = `task-item ${done ? "done" : ""}`;
        row.innerHTML = `
          <input type="checkbox" ${done ? "checked" : ""} />
          <span class="task-text">${item.text}</span>
        `;
        row.querySelector("input").addEventListener("change", (e) => {
          state.exhibitsDone[item.id] = e.target.checked;
          save();
          renderExhibitsAndRfe();
        });
        list.appendChild(row);
      });
      exWrap.appendChild(card);
    });

    const rfeWrap = document.getElementById("rfe-container");
    rfeWrap.innerHTML = D.rfeRisks
      .map(
        (r) => `
      <div class="phase-card">
        <div class="phase-head">
          <h3>${r.id}: ${r.title}</h3>
          <span class="badge ${r.severity === "High" ? "high" : "med"}">${r.severity} Risk</span>
        </div>
        <p class="muted">${r.mitigation}</p>
      </div>`
      )
      .join("");
  }

  // Render 2-Week Sprints & ATS Deliverables
  const sprintFilter = document.getElementById("sprint-filter");
  sprintFilter.addEventListener("change", renderSprints);

  const ATS_STATUSES = ["Planned", "Drafting", "Published / Delivered", "Evidence Saved"];
  function renderSprints() {
    const atsBody = document.getElementById("ats-deliverables-tbody");
    atsBody.innerHTML = "";
    state.atsDeliverables.forEach((item, idx) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${item.title}</strong></td>
        <td>${item.month}</td>
        <td><span class="muted">${item.criterion}</span></td>
        <td>
          <select class="ats-status">
            ${ATS_STATUSES.map((s) => `<option ${item.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </td>
        <td><input type="text" class="ats-metrics" value="${item.metrics || ""}" placeholder="URL, downloads, attendees..." /></td>
      `;
      tr.querySelector(".ats-status").addEventListener("change", (e) => {
        state.atsDeliverables[idx].status = e.target.value;
        save();
      });
      tr.querySelector(".ats-metrics").addEventListener("input", (e) => {
        state.atsDeliverables[idx].metrics = e.target.value;
        save();
      });
      atsBody.appendChild(tr);
    });

    const wrap = document.getElementById("sprints-container");
    wrap.innerHTML = "";
    const onlyPending = sprintFilter.value === "pending";

    D.sprints.forEach((sp) => {
      const allDone = sp.tasks.every((t) => !!state.sprintTasksDone[t.id]);
      if (onlyPending && allDone) return;

      const evList = state.sprintEvidence[sp.id] || [];
      const card = document.createElement("div");
      card.className = "phase-card";
      card.innerHTML = `
        <div class="phase-head">
          <div>
            <h3>${sp.title}</h3>
            <span class="muted">Focus: ${sp.pillar}</span>
          </div>
          <span class="phase-dates">${sp.dates}</span>
        </div>
        <div class="sprint-grid">
          <div class="task-list"></div>
          <div class="evidence-box">
            <h4>Evidence Locker (${evList.length} saved)</h4>
            <div class="evidence-add-row">
              <input type="text" class="ev-input" placeholder="Paste PDF name, email subject, URL, or metric..." />
              <button type="button" class="btn small ev-add-btn">Save</button>
            </div>
            <div class="evidence-list"></div>
          </div>
        </div>
      `;

      const taskList = card.querySelector(".task-list");
      sp.tasks.forEach((t) => {
        const done = !!state.sprintTasksDone[t.id];
        const row = document.createElement("label");
        row.className = `task-item ${done ? "done" : ""}`;
        row.innerHTML = `
          <input type="checkbox" ${done ? "checked" : ""} />
          <span class="task-text">${t.text}</span>
          <span class="owner-tag">${t.owner}</span>
        `;
        row.querySelector("input").addEventListener("change", (e) => {
          state.sprintTasksDone[t.id] = e.target.checked;
          save();
          renderSprints();
        });
        taskList.appendChild(row);
      });

      const evInput = card.querySelector(".ev-input");
      const addEv = () => {
        const val = evInput.value.trim();
        if (!val) return;
        state.sprintEvidence[sp.id] = [...(state.sprintEvidence[sp.id] || []), val];
        save();
        renderSprints();
        toast("Evidence saved to sprint locker");
      };
      card.querySelector(".ev-add-btn").addEventListener("click", addEv);
      evInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addEv();
        }
      });

      const evContainer = card.querySelector(".evidence-list");
      evList.forEach((entry, eIdx) => {
        const row = document.createElement("div");
        row.className = "evidence-item";
        row.innerHTML = `<span></span><button type="button" class="btn ghost small">✕</button>`;
        row.querySelector("span").textContent = entry;
        row.querySelector("button").addEventListener("click", () => {
          state.sprintEvidence[sp.id].splice(eIdx, 1);
          save();
          renderSprints();
        });
        evContainer.appendChild(row);
      });

      wrap.appendChild(card);
    });
  }

  // Metrics
  function updateMetrics() {
    const totalTasks = D.phases.reduce((acc, p) => acc + p.tasks.length, 0);
    const doneTasks = Object.values(state.tasksDone).filter(Boolean).length;

    const totalSprintTasks = D.sprints.reduce((acc, s) => acc + s.tasks.length, 0);
    const doneSprintTasks = Object.values(state.sprintTasksDone).filter(Boolean).length;

    const totalEx = D.exhibits.reduce((acc, g) => acc + g.items.length, 0);
    const doneEx = Object.values(state.exhibitsDone).filter(Boolean).length;

    const completedReviews = state.reviews.filter((r) => r.status === "Completed").length;
    const signedLetters = state.letters.filter((l) => l.status === "Signed + CV Received").length;

    const taskRatio = (doneTasks + doneSprintTasks) / Math.max(1, totalTasks + totalSprintTasks);
    const pct = Math.round(
      (taskRatio * 0.3 +
        (doneEx / Math.max(1, totalEx)) * 0.25 +
        (Math.min(completedReviews, 10) / 10) * 0.25 +
        (Math.min(signedLetters, 6) / 6) * 0.2) *
        100
    );

    document.getElementById("readiness-pct").textContent = `${pct}%`;
    document.getElementById("readiness-bar").style.width = `${pct}%`;
    document.getElementById("reviews-count").textContent = `${completedReviews} / 10`;
    document.getElementById("letters-count").textContent = `${signedLetters} / 6`;
    document.getElementById("exhibits-count").textContent = `${doneEx} / ${totalEx}`;
  }

  // Copy templates & Export/Import
  document.getElementById("copy-editor-pitch-btn").addEventListener("click", () => {
    navigator.clipboard?.writeText(D.templates.editorEmail);
    toast("Editor outreach template copied");
  });
  document.getElementById("copy-recommender-pitch-btn").addEventListener("click", () => {
    navigator.clipboard?.writeText(D.templates.recommenderEmail);
    toast("Recommender outreach template copied");
  });
  document.getElementById("export-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `o1a-dinesh-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast("Backup exported");
  });
  document.getElementById("import-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      state = {
        tasksDone: parsed.tasksDone || {},
        exhibitsDone: parsed.exhibitsDone || {},
        sprintTasksDone: parsed.sprintTasksDone || {},
        sprintEvidence: parsed.sprintEvidence || {},
        atsDeliverables: Array.isArray(parsed.atsDeliverables) ? parsed.atsDeliverables : state.atsDeliverables,
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : state.reviews,
        letters: Array.isArray(parsed.letters) ? parsed.letters : state.letters,
      };
      save();
      renderTimeline();
      renderReviews();
      renderLetters();
      renderExhibitsAndRfe();
      renderSprints();
      toast("Backup imported");
    } catch {
      toast("Invalid JSON backup");
    }
  });
  document.getElementById("reset-btn").addEventListener("click", () => {
    if (!confirm("Reset all O-1A progress in this browser?")) return;
    state = defaultState();
    save();
    renderTimeline();
    renderReviews();
    renderLetters();
    renderExhibitsAndRfe();
    renderSprints();
    toast("Progress reset");
  });

  renderOverview();
  renderTimeline();
  renderReviews();
  renderLetters();
  renderExhibitsAndRfe();
  renderSprints();
  updateMetrics();
})();
