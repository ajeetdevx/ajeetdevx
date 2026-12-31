(() => {
  const { formatNumber, formatDate, escapeHtml, fetchViewCount, loadPortfolioData, iconSvg } = window.PortfolioUtils;

  function resolveSlug() {
    const attr = document.body.getAttribute("data-project");
    if (attr) return attr;
    const params = new URLSearchParams(window.location.search);
    return params.get("slug") || "";
  }

  function resolveBasePath() {
    return document.body.getAttribute("data-base") || "../..";
  }

  function renderDetail(project, allProjects, basePath) {
    document.title = `${project.name} — Project Details | Ajeet Vishwakarma`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", project.tagline || project.description);

    const actions = [];
    if (project.liveDemoUrl) {
      actions.push(`<a class="btn primary" href="${escapeHtml(project.liveDemoUrl)}" target="_blank" rel="noopener">${iconSvg("external")}<span>Live Demo</span></a>`);
    }
    if (project.downloadUrl) {
      actions.push(`<a class="btn ${project.liveDemoUrl ? "" : "primary"}" href="${escapeHtml(project.downloadUrl)}" target="_blank" rel="noopener">${iconSvg("download")}<span>${escapeHtml(project.downloadLabel || "Download APK")}</span></a>`);
    }
    actions.push(`<a class="btn" href="${escapeHtml(project.sourceUrl)}" target="_blank" rel="noopener">${iconSvg("code")}<span>Source Code</span></a>`);
    actions.push(`<button type="button" class="btn ghost" id="ask-this-project">${iconSvg("sparkles")}<span>Ask AI Guide</span></button>`);

    const dlDisplay = typeof project.downloads === "number" ? formatNumber(project.downloads) : project.downloadUrl ? "Direct" : "Web";
    const dlLabel = typeof project.downloads === "number" ? "Real downloads" : project.downloadUrl ? "APK download" : "Delivery mode";

    const otherProjects = allProjects.filter((p) => p.slug !== project.slug).slice(0, 3);

    const root = document.getElementById("project-root");
    root.innerHTML = `
      <div class="shell breadcrumb">
        <a href="${basePath}/#projects">← Explore My Projects</a>
        <span>/</span>
        <span>${escapeHtml(project.name)}</span>
      </div>

      <header class="shell detail-hero">
        <div>
          <div class="eyebrow">${escapeHtml(project.category)} · ${escapeHtml(project.platform)} ${project.isNew ? "· NEW" : ""}</div>
          <div class="detail-title-row">
            <img class="detail-logo" src="${basePath}/${escapeHtml(project.logo)}" alt="${escapeHtml(project.name)} logo" width="72" height="72" />
            <div>
              <h1>${escapeHtml(project.name)}</h1>
              <div class="card-meta-line" style="margin-top:8px">
                <span class="version-chip">${escapeHtml(project.version)}</span>
                <span>${escapeHtml(project.status || "Active")}</span>
              </div>
            </div>
          </div>
          <p class="detail-tagline">${escapeHtml(project.tagline)}</p>
          <p class="detail-desc">${escapeHtml(project.description)}</p>
          <div class="tech-row" style="margin-top:18px;margin-bottom:0">
            ${(project.techStack || []).map((t) => `<span class="tech-chip">${escapeHtml(t)}</span>`).join("")}
          </div>
          <div class="hero-actions" style="margin-top:26px">${actions.join("")}</div>
          ${
            !project.liveDemoUrl && project.liveDemoNote
              ? `<div class="note-box">${escapeHtml(project.liveDemoNote)}</div>`
              : ""
          }
        </div>

        <aside class="detail-stats" aria-label="Project statistics">
          <div class="stat-tile">
            <strong id="detail-views">—</strong>
            <span>Page views</span>
          </div>
          <div class="stat-tile">
            <strong>${escapeHtml(dlDisplay)}</strong>
            <span>${escapeHtml(dlLabel)}</span>
          </div>
          <div class="stat-tile">
            <strong>${escapeHtml(project.version)}</strong>
            <span>Latest version</span>
          </div>
          <div class="stat-tile">
            <strong>${escapeHtml(project.sizeLabel || "—")}</strong>
            <span>Package / Format</span>
          </div>
          <div class="stat-tile" style="grid-column: 1 / -1">
            <strong>${escapeHtml(formatDate(project.updatedAt))}</strong>
            <span>Last updated on GitHub</span>
          </div>
        </aside>
      </header>

      <section class="divider-section">
        <div class="shell">
          <div class="eyebrow">All Features</div>
          <h2>What ${escapeHtml(project.name)} includes</h2>
          <div class="features-grid">
            ${(project.features || [])
              .map(
                (f) => `
              <article class="feature-card">
                <h3>${escapeHtml(f.title)}</h3>
                <p>${escapeHtml(f.description)}</p>
              </article>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <section class="divider-section">
        <div class="shell two-col">
          <div>
            <div class="eyebrow">How It Works</div>
            <h2>Workflow at a glance</h2>
            <div class="steps-list">
              ${(project.howItWorks || [])
                .map(
                  (s) => `
                <div class="step-card">
                  <div class="step-num">${escapeHtml(s.step)}</div>
                  <div>
                    <h3>${escapeHtml(s.title)}</h3>
                    <p>${escapeHtml(s.description)}</p>
                  </div>
                </div>`
                )
                .join("")}
            </div>
          </div>

          <div>
            <div class="eyebrow">Setup &amp; Usage Guide</div>
            <h2>What you need to do</h2>
            <div class="steps-list">
              ${(project.setupSteps || [])
                .map(
                  (s, idx) => `
                <div class="step-card">
                  <div class="step-num">${idx + 1}</div>
                  <div>
                    <h3>${escapeHtml(s.title)}</h3>
                    <p>${escapeHtml(s.description)}</p>
                    ${
                      s.command
                        ? `<div class="cmd-box"><code>${escapeHtml(s.command)}</code><button type="button" class="cmd-copy" data-copy="${escapeHtml(s.command)}">Copy</button></div>`
                        : ""
                    }
                  </div>
                </div>`
                )
                .join("")}
            </div>
            ${project.notes ? `<div class="note-box">${escapeHtml(project.notes)}</div>` : ""}
          </div>
        </div>
      </section>

      <section class="divider-section">
        <div class="shell">
          <div class="eyebrow">Version History</div>
          <h2>What's new &amp; releases</h2>
          <div class="changelog-list">
            ${(project.changelog || [])
              .map(
                (entry) => `
              <article class="changelog-item">
                <div class="changelog-head">
                  <span class="version-chip">${escapeHtml(entry.version)}</span>
                  <h3>${escapeHtml(entry.title)}</h3>
                  <span class="update-date">${escapeHtml(entry.date)}</span>
                </div>
                <ul>
                  ${(entry.changes || []).map((c) => `<li>${escapeHtml(c)}</li>`).join("")}
                </ul>
              </article>`
              )
              .join("")}
          </div>
        </div>
      </section>

      ${
        otherProjects.length
          ? `<section class="divider-section">
              <div class="shell">
                <div class="eyebrow">Keep Exploring</div>
                <h2>More projects</h2>
                <div class="related-grid">
                  ${otherProjects
                    .map(
                      (p) => `
                    <a class="related-card" href="${basePath}/projects/${escapeHtml(p.slug)}/">
                      <img src="${basePath}/${escapeHtml(p.logo)}" alt="${escapeHtml(p.name)} logo" width="42" height="42" />
                      <div>
                        <strong>${escapeHtml(p.name)}</strong>
                        <span>${escapeHtml(p.category)} · ${escapeHtml(p.version)}</span>
                      </div>
                    </a>`
                    )
                    .join("")}
                </div>
              </div>
            </section>`
          : ""
      }
    `;

    document.getElementById("ask-this-project")?.addEventListener("click", () => {
      window.openProjectAssistant?.(`How do I set up and use ${project.name}?`);
    });

    root.addEventListener("click", (e) => {
      const copyBtn = e.target.closest("[data-copy]");
      if (!copyBtn) return;
      const text = copyBtn.getAttribute("data-copy");
      navigator.clipboard?.writeText(text).then(() => {
        const old = copyBtn.textContent;
        copyBtn.textContent = "Copied!";
        setTimeout(() => (copyBtn.textContent = old), 1400);
      });
    });
  }

  async function init() {
    const basePath = resolveBasePath();
    const slug = resolveSlug();
    window.initProjectAssistant(basePath);

    try {
      const data = await loadPortfolioData(basePath);
      window.__PORTFOLIO_DATA__ = data;
      const projects = data.projects || [];
      const project = projects.find((p) => p.slug === slug);

      if (!project) {
        document.getElementById("project-root").innerHTML = `
          <div class="shell section">
            <div class="empty-state">
              <h3>Project not found</h3>
              <p>We couldn't find a project matching "${escapeHtml(slug)}".</p>
              <div style="margin-top:16px">
                <a class="btn primary small" href="${basePath}/#projects">Back to Explore Projects</a>
              </div>
            </div>
          </div>`;
        return;
      }

      renderDetail(project, projects, basePath);

      const ns = data.meta?.counterNamespace || "ajeetdevx-portfolio";
      const views = await fetchViewCount(project.metricsKey, ns, true);
      const viewEl = document.getElementById("detail-views");
      if (viewEl) viewEl.textContent = formatNumber(views);
    } catch (err) {
      document.getElementById("project-root").innerHTML = `
        <div class="shell section">
          <div class="empty-state">
            <h3>Unable to load project details</h3>
            <p>${escapeHtml(err.message)}</p>
          </div>
        </div>`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
