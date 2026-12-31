(() => {
  const DEFAULT_NS = "ajeetdevx-portfolio";
  const CACHE_PREFIX = "ajeet_views_";

  function formatNumber(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
    const num = Number(val);
    if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
    if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, "") + "K";
    return String(num);
  }

  function formatDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  async function fetchViewCount(key, namespace = DEFAULT_NS, increment = false) {
    const safeKey = encodeURIComponent(key);
    const safeNs = encodeURIComponent(namespace);
    const sessionFlag = `${CACHE_PREFIX}hit_${key}`;
    const alreadyCounted = sessionStorage.getItem(sessionFlag) === "1";
    const shouldHit = increment && !alreadyCounted;

    const endpoint = shouldHit
      ? `https://abacus.jasoncameron.dev/hit/${safeNs}/${safeKey}`
      : `https://abacus.jasoncameron.dev/get/${safeNs}/${safeKey}`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(endpoint, { signal: controller.signal });
      clearTimeout(timer);
      if (res.status === 404) {
        return 0;
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (typeof data.value === "number") {
        if (shouldHit) sessionStorage.setItem(sessionFlag, "1");
        localStorage.setItem(`${CACHE_PREFIX}val_${key}`, String(data.value));
        return data.value;
      }
      return null;
    } catch {
      const cached = localStorage.getItem(`${CACHE_PREFIX}val_${key}`);
      return cached !== null ? Number(cached) : null;
    }
  }

  async function loadPortfolioData(basePath = ".") {
    const res = await fetch(`${basePath}/data/projects.json`, { cache: "no-cache" });
    if (!res.ok) throw new Error("Unable to load data/projects.json");
    return res.json();
  }

  function iconSvg(name) {
    const icons = {
      eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.06 12.35a1 1 0 0 1 0-.7C3.42 7.5 7.36 4.5 12 4.5s8.58 3 9.94 7.15a1 1 0 0 1 0 .7C20.58 16.5 16.64 19.5 12 19.5s-8.58-3-9.94-7.15Z"/><circle cx="12" cy="12" r="3"/></svg>',
      download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
      external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg>',
      code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/></svg>',
      sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3Z"/></svg>',
      search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
      package: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16.5 9.4-9-5.19M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="M3.27 6.96 12 12.01l8.73-5.05M12 22.08V12"/></svg>',
      arrowRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
    };
    return icons[name] || "";
  }

  window.PortfolioUtils = {
    formatNumber,
    formatDate,
    escapeHtml,
    fetchViewCount,
    loadPortfolioData,
    iconSvg,
  };
})();
