(() => {
  const { formatNumber, formatDate, escapeHtml, fetchViewCount, loadPortfolioData, iconSvg } = window.PortfolioUtils;

  const state = {
    data: null,
    category: "All",
    query: "",
    sort: "newest",
    viewsMap: {},
  };

  function getPrimaryAction(project) {
    if (project.liveDemoUrl) {
      return {
        label: "Live Demo",
        href: project.liveDemoUrl,
        icon: "external",
        external: true,
        disabled: false,
      };
    }
    if (project.downloadUrl) {
      return {
        label: project.downloadLabel || "Download APK",
        href: project.downloadUrl,
        icon: "download",
        external: true,
        disabled: false,
      };
    }
    return {
      label: "Demo Pending",
      href: `./projects/${project.slug}/`,
      icon: "external",
      external: false,
      disabled: false,
      title: project.liveDemoNote || "Open details for preview info",
    };
  }

  function renderOverview(data) {
    const projects = data.projects || [];
    const totalDownloads = projects.reduce((sum, p) => sum + (typeof p.downloads === "number" ? p.downloads : 0), 0);
    const totalPublic = projects.filter((p) => p.visibility === "public").length;

    document.getElementById("stat-projects").textContent = String(projects.length).padStart(2, "0");
    document.getElementById("stat-downloads").textContent = formatNumber(totalDownloads);
    document.getElementById("stat-public").textContent = String(totalPublic).padStart(2, "0");
    document.getElementById("stat-updated").textContent = formatDate(data.meta?.lastSyncedAt);

    const syncDateEl = document.getElementById("sync-last-date");
    const syncAiEl = document.getElementById("sync-ai-mode");
    const syncCountEl = document.getElementById("sync-project-count");
    if (syncDateEl) syncDateEl.textContent = formatDate(data.meta?.lastSyncedAt);
    if (syncAiEl) {
      syncAiEl.textContent =
        data.meta?.aiProvider === "gemini" ? "Gemini AI Active" : "Auto-Parser (Ready for Gemini)";
    }
    if (syncCountEl) syncCountEl.textContent = `${projects.length} tracked`;
  }

  function renderUpdates(data) {
    const container = document.getElementById("updates-grid");
    if (!container) return;
    const updates = data.meta?.latestUpdates || [];
    if (!updates.length) {
      container.innerHTML = `<div class="empty-state">No recent release updates yet.</div>`;
      return;
    }

    container.innerHTML = updates
      .slice(0, 4)
      .map((u) => {
        const badgeClass = u.type === "new-app" ? "new-app" : "release";
        const badgeLabel = u.type === "new-app" ? "New App" : "New Release";
        return `
          <a class="update-item" href="./projects/${escapeHtml(u.slug)}/">
            <div>
              <span class="update-badge ${badgeClass}">${badgeLabel}</span>
              <h3>${escapeHtml(u.title)}</h3>
              <p>${escapeHtml(u.summary)}</p>
            </div>
            <span class="update-date">${escapeHtml(u.date)}</span>
          </a>
        `;
      })
      .join("");
  }

  function renderFilters(projects) {
    const container = document.getElementById("filter-group");
    if (!container) return;
    const categories = ["All", ...new Set(projects.map((p) => p.category))];
    container.innerHTML = categories
      .map(
        (cat) =>
          `<button type="button" class="filter-pill${state.category === cat ? " active" : ""}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
      )
      .join("");
  }

  function getFilteredProjects() {
    const projects = [...(state.data?.projects || [])];
    const q = state.query.trim().toLowerCase();

    const filtered = projects.filter((p) => {
      const catMatch = state.category === "All" || p.category === state.category;
      if (!catMatch) return false;
      if (!q) return true;
      const haystack = [
        p.name,
        p.tagline,
        p.description,
        p.category,
        ...(p.tags || []),
        ...(p.techStack || []),
        ...(p.features || []).map((f) => `${f.title} ${f.description}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    filtered.sort((a, b) => {
      if (state.sort === "downloads") return (b.downloads ?? -1) - (a.downloads ?? -1);
      if (state.sort === "views") return (state.viewsMap[b.metricsKey] ?? -1) - (state.viewsMap[a.metricsKey] ?? -1);
      if (state.sort === "name") return a.name.localeCompare(b.name);
      return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
    });

    return filtered;
  }

  function renderProjects() {
    const grid = document.getElementById("projects-grid");
    const countEl = document.getElementById("projects-count");
    if (!grid) return;

    const list = getFilteredProjects();
    if (countEl) {
      countEl.textContent = `${String(list.length).padStart(2, "0")} Project${list.length === 1 ? "" : "s"}`;
    }

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>No matching projects</h3>
          <p>Try clearing your search or choosing the "All" category filter.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const primary = getPrimaryAction(p);
        const viewVal = state.viewsMap[p.metricsKey];
        const dlVal = typeof p.downloads === "number" ? formatNumber(p.downloads) : p.downloadUrl ? "APK" : "Web";
        const dlLabel = typeof p.downloads === "number" ? "Downloads" : "Delivery";
        const badges = [];
        if (p.isNew) badges.push(`<span class="badge new">New</span>`);
        badges.push(`<span class="badge category">${escapeHtml(p.category)}</span>`);

        return `
          <article class="project-card" id="card-${escapeHtml(p.slug)}">
            <div class="card-top">
              <div class="card-identity">
                <img class="project-logo" src="./${escapeHtml(p.logo)}" alt="${escapeHtml(p.name)} logo" width="56" height="56" loading="lazy" />
                <div class="card-title-wrap">
                  <a class="card-title-link" href="./projects/${escapeHtml(p.slug)}/">
                    <h3>${escapeHtml(p.name)}</h3>
                  </a>
                  <div class="card-meta-line">
                    <span class="version-chip">${escapeHtml(p.version)}</span>
                    <span>${escapeHtml(p.platform)}</span>
                  </div>
                </div>
              </div>
              <div class="card-badges">${badges.join("")}</div>
            </div>

            <p class="card-desc">${escapeHtml(p.description)}</p>

            <div class="tech-row">
              ${(p.techStack || [])
                .slice(0, 4)
                .map((t) => `<span class="tech-chip">${escapeHtml(t)}</span>`)
                .join("")}
            </div>

            <div class="metrics-row">
              <div class="metric">
                <span class="metric-label">${iconSvg("eye")} Views</span>
                <span class="metric-val" data-view-key="${escapeHtml(p.metricsKey)}">${formatNumber(viewVal)}</span>
              </div>
              <div class="metric">
                <span class="metric-label">${iconSvg("download")} ${dlLabel}</span>
                <span class="metric-val">${escapeHtml(dlVal)}</span>
              </div>
              <div class="metric">
                <span class="metric-label">${iconSvg("package")} Size</span>
                <span class="metric-val">${escapeHtml(p.sizeLabel || "—")}</span>
              </div>
            </div>

            <div class="card-actions">
              <a class="btn primary small" href="${escapeHtml(primary.href)}"${primary.external ? ' target="_blank" rel="noopener"' : ""}${primary.title ? ` title="${escapeHtml(primary.title)}"` : ""}>
                ${iconSvg(primary.icon)}<span>${escapeHtml(primary.label)}</span>
              </a>
              <a class="btn small" href="${escapeHtml(p.sourceUrl)}" target="_blank" rel="noopener">
                ${iconSvg("code")}<span>Source Code</span>
              </a>
            </div>

            <a class="card-detail-link" href="./projects/${escapeHtml(p.slug)}/">
              <span>Explore features, how it works &amp; setup guide</span>
              ${iconSvg("arrowRight")}
            </a>
          </article>
        `;
      })
      .join("");
  }

  async function hydrateViews(data) {
    const ns = data.meta?.counterNamespace || "ajeetdevx-portfolio";
    const projects = data.projects || [];
    await Promise.all(
      projects.map(async (p) => {
        const count = await fetchViewCount(p.metricsKey, ns, false);
        state.viewsMap[p.metricsKey] = count;
        const el = document.querySelector(`[data-view-key="${p.metricsKey}"]`);
        if (el) el.textContent = formatNumber(count);
      })
    );
    if (state.sort === "views") renderProjects();
  }

  async function init() {
    window.initProjectAssistant(".");

    document.getElementById("open-assistant-hero")?.addEventListener("click", () => {
      window.openProjectAssistant?.();
    });
    document.getElementById("open-assistant-banner")?.addEventListener("click", () => {
      window.openProjectAssistant?.("What's new?");
    });
    document.getElementById("open-assistant-nav")?.addEventListener("click", () => {
      window.openProjectAssistant?.();
    });

    try {
      const data = await loadPortfolioData(".");
      state.data = data;
      window.__PORTFOLIO_DATA__ = data;

      renderOverview(data);
      renderUpdates(data);
      renderFilters(data.projects || []);
      renderProjects();

      document.getElementById("search-input")?.addEventListener("input", (e) => {
        state.query = e.target.value;
        renderProjects();
      });

      document.getElementById("sort-select")?.addEventListener("change", (e) => {
        state.sort = e.target.value;
        renderProjects();
      });

      document.getElementById("filter-group")?.addEventListener("click", (e) => {
        const pill = e.target.closest("[data-category]");
        if (!pill) return;
        state.category = pill.getAttribute("data-category");
        document.querySelectorAll(".filter-pill").forEach((b) => b.classList.toggle("active", b === pill));
        renderProjects();
      });

      hydrateViews(data);
    } catch (err) {
      const grid = document.getElementById("projects-grid");
      if (grid) {
        grid.innerHTML = `<div class="empty-state"><h3>Unable to load projects</h3><p>${escapeHtml(err.message)}</p></div>`;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
