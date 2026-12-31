(() => {
  const { escapeHtml, iconSvg, formatNumber, formatDate } = window.PortfolioUtils;

  function buildAssistantUI(basePath = ".") {
    if (document.getElementById("assistant-drawer")) return;

    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "assistant-fab";
    fab.className = "assistant-fab";
    fab.setAttribute("aria-label", "Open Project AI Guide");
    fab.innerHTML = `${iconSvg("sparkles")}<span>Ask Project AI</span>`;

    const backdrop = document.createElement("div");
    backdrop.id = "assistant-backdrop";
    backdrop.className = "assistant-backdrop";

    const drawer = document.createElement("aside");
    drawer.id = "assistant-drawer";
    drawer.className = "assistant-drawer";
    drawer.setAttribute("aria-label", "Project AI Guide");
    drawer.innerHTML = `
      <div class="assistant-head">
        <div>
          <h3>Project AI Guide</h3>
          <p>Live answers powered by data/projects.json</p>
        </div>
        <button type="button" class="icon-close" id="assistant-close" aria-label="Close assistant">&times;</button>
      </div>
      <div class="assistant-chips" id="assistant-chips">
        <button type="button" class="chip-btn" data-q="What's new?">What's new?</button>
        <button type="button" class="chip-btn" data-q="How do I install ANVIL AI?">Install ANVIL AI</button>
        <button type="button" class="chip-btn" data-q="Show MathVerse Pro features">MathVerse Pro</button>
        <button type="button" class="chip-btn" data-q="Compare all projects">Compare all</button>
      </div>
      <div class="assistant-messages" id="assistant-messages">
        <div class="msg bot">
          <strong>Hi! I'm Ajeet's Project Guide.</strong><br>
          Ask me about any app's features, how it works, setup steps, APK downloads, or the latest version updates.
        </div>
      </div>
      <form class="assistant-form" id="assistant-form">
        <input type="text" id="assistant-input" class="assistant-input" placeholder="Ask about a project, feature, or version..." autocomplete="off" />
        <button type="submit" class="btn primary small">Ask</button>
      </form>
    `;

    document.body.append(fab, backdrop, drawer);

    const openDrawer = () => {
      drawer.classList.add("open");
      backdrop.classList.add("open");
      setTimeout(() => document.getElementById("assistant-input")?.focus(), 180);
    };

    const closeDrawer = () => {
      drawer.classList.remove("open");
      backdrop.classList.remove("open");
    };

    fab.addEventListener("click", openDrawer);
    backdrop.addEventListener("click", closeDrawer);
    document.getElementById("assistant-close")?.addEventListener("click", closeDrawer);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) closeDrawer();
    });

    window.openProjectAssistant = (prefillQuestion) => {
      openDrawer();
      if (prefillQuestion) {
        submitQuestion(prefillQuestion, basePath);
      }
    };

    document.getElementById("assistant-chips")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-q]");
      if (btn) submitQuestion(btn.getAttribute("data-q"), basePath);
    });

    document.getElementById("assistant-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("assistant-input");
      const q = input.value.trim();
      if (!q) return;
      input.value = "";
      submitQuestion(q, basePath);
    });
  }

  function findProject(query, projects) {
    const q = query.toLowerCase();
    return projects.find((p) => {
      return (
        q.includes(p.slug.toLowerCase()) ||
        q.includes(p.name.toLowerCase()) ||
        q.includes(p.repo.toLowerCase()) ||
        (p.slug === "math-education-platform" && (q.includes("math") || q.includes("mathverse"))) ||
        (p.slug === "anvil-ai" && q.includes("anvil")) ||
        (p.slug === "apk-installer" && (q.includes("apk") || q.includes("installer"))) ||
        (p.slug === "developer-profile" && (q.includes("profile") || q.includes("portfolio")))
      );
    });
  }

  function generateAnswer(query, data, basePath) {
    const q = query.toLowerCase();
    const projects = data.projects || [];
    const target = findProject(q, projects);

    if (q.includes("new") || q.includes("latest") || q.includes("update") || q.includes("version") || q.includes("changelog")) {
      if (target && target.changelog?.length) {
        const latest = target.changelog[0];
        return {
          html: `<strong>${escapeHtml(target.name)} — Latest Version (${escapeHtml(latest.version)})</strong><br>Released ${escapeHtml(formatDate(latest.date))}:<ul>${latest.changes.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>`,
          links: projectLinks(target, basePath),
        };
      }
      const updates = data.meta?.latestUpdates || [];
      return {
        html: `<strong>Latest updates &amp; new releases</strong><ul>${updates
          .slice(0, 4)
          .map((u) => `<li><strong>${escapeHtml(u.title)}</strong> (${escapeHtml(u.date)}) — ${escapeHtml(u.summary)}</li>`)
          .join("")}</ul>`,
        links: [{ label: "Explore All Projects", href: `${basePath}/#projects` }],
      };
    }

    if (q.includes("compare") || q.includes("all project") || q.includes("list")) {
      return {
        html: `<strong>All ${projects.length} projects in Ajeet's portfolio:</strong><ul>${projects
          .map((p) => {
            const dl = p.downloads !== null ? ` · ${formatNumber(p.downloads)} downloads` : "";
            return `<li><strong>${escapeHtml(p.name)}</strong> (${escapeHtml(p.category)}, ${escapeHtml(p.version)})${dl}</li>`;
          })
          .join("")}</ul>`,
        links: projects.map((p) => ({
          label: p.name,
          href: `${basePath}/projects/${p.slug}/`,
        })),
      };
    }

    if (target) {
      if (q.includes("install") || q.includes("setup") || q.includes("use") || q.includes("kaise") || q.includes("how to")) {
        return {
          html: `<strong>How to set up &amp; use ${escapeHtml(target.name)}:</strong><ul>${(target.setupSteps || [])
            .map((s) => `<li><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.description)}</li>`)
            .join("")}</ul>`,
          links: projectLinks(target, basePath),
        };
      }
      if (q.includes("work") || q.includes("flow") || q.includes("kaam")) {
        return {
          html: `<strong>How ${escapeHtml(target.name)} works:</strong><ul>${(target.howItWorks || [])
            .map((s) => `<li><strong>${escapeHtml(s.step)} ${escapeHtml(s.title)}:</strong> ${escapeHtml(s.description)}</li>`)
            .join("")}</ul>`,
          links: projectLinks(target, basePath),
        };
      }
      if (q.includes("download") || q.includes("apk") || q.includes("size")) {
        const dlText = target.downloadUrl
          ? `Latest file: <strong>${escapeHtml(target.sizeLabel)}</strong> (${escapeHtml(target.version)}).` +
            (target.downloads !== null ? ` Real GitHub downloads so far: <strong>${formatNumber(target.downloads)}</strong>.` : "")
          : `${escapeHtml(target.name)} is a web project (${escapeHtml(target.platform)}) with no APK download required.`;
        return {
          html: `<strong>${escapeHtml(target.name)} Download Info</strong><br>${dlText}`,
          links: projectLinks(target, basePath),
        };
      }
      return {
        html: `<strong>${escapeHtml(target.name)}</strong> (${escapeHtml(target.version)})<br>${escapeHtml(target.description)}<ul>${(target.features || [])
          .slice(0, 4)
          .map((f) => `<li><strong>${escapeHtml(f.title)}:</strong> ${escapeHtml(f.description)}</li>`)
          .join("")}</ul>`,
        links: projectLinks(target, basePath),
      };
    }

    if (q.includes("auto") || q.includes("sync") || q.includes("ai")) {
      return {
        html: `<strong>Auto-Sync &amp; AI Updater</strong><br>A GitHub Actions workflow runs daily to check <code>ajeetdevx</code> repos for new apps and releases, fetch real download counts, generate logos/pages, and update <code>data/projects.json</code> and README automatically. If <code>GEMINI_API_KEY</code> is added as a repo secret, it writes polished AI summaries too.`,
        links: [{ label: "View Portfolio Source", href: "https://github.com/ajeetdevx/ajeetdevx", external: true }],
      };
    }

    return {
      html: `I can help with <strong>${projects.map((p) => escapeHtml(p.name)).join(", ")}</strong>. Try asking:<br><ul><li>"Show MathVerse Pro features"</li><li>"How do I install ANVIL AI?"</li><li>"What's new in the latest version?"</li><li>"Compare all projects"</li></ul>`,
      links: [{ label: "Browse All Projects", href: `${basePath}/#projects` }],
    };
  }

  function projectLinks(p, basePath) {
    const links = [{ label: "Full Details", href: `${basePath}/projects/${p.slug}/` }];
    if (p.liveDemoUrl) links.push({ label: "Live Demo ↗", href: p.liveDemoUrl, external: true });
    else if (p.downloadUrl) links.push({ label: `${p.downloadLabel || "Download"} ↗`, href: p.downloadUrl, external: true });
    links.push({ label: "Source Code ↗", href: p.sourceUrl, external: true });
    return links;
  }

  function submitQuestion(text, basePath) {
    const box = document.getElementById("assistant-messages");
    if (!box) return;

    const userMsg = document.createElement("div");
    userMsg.className = "msg user";
    userMsg.textContent = text;
    box.appendChild(userMsg);

    const data = window.__PORTFOLIO_DATA__;
    const botMsg = document.createElement("div");
    botMsg.className = "msg bot";

    if (!data) {
      botMsg.textContent = "Still loading project catalog. Please try again in a second.";
    } else {
      const { html, links } = generateAnswer(text, data, basePath);
      botMsg.innerHTML = html;
      if (links?.length) {
        const row = document.createElement("div");
        row.className = "msg-links";
        row.innerHTML = links
          .map(
            (l) =>
              `<a href="${escapeHtml(l.href)}"${l.external ? ' target="_blank" rel="noopener"' : ""}>${escapeHtml(l.label)}</a>`
          )
          .join("");
        botMsg.appendChild(row);
      }
    }

    box.appendChild(botMsg);
    box.scrollTop = box.scrollHeight;
  }

  window.initProjectAssistant = buildAssistantUI;
})();
