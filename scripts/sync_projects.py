#!/usr/bin/env python3
"""Sync Ajeet's GitHub repositories and releases into data/projects.json and README.md.

Features:
- Uses only Python standard library (no pip install needed).
- Scans GitHub repos for the configured owner (`ajeetdevx` by default).
- Detects new repositories and new releases/versions automatically.
- Fetches real release download counts, APK sizes, and release notes.
- Generates a crisp SVG monogram logo and detail page for newly added projects.
- Optional AI enrichment via GEMINI_API_KEY secret (gemini-2.5-flash), with a
  deterministic README/release parser fallback when the secret is not set.
- Preserves entries with `preserveOnSync: true` (e.g., private/external apps).
- Updates README.md strictly inside <!-- PROJECTS:START --> ... <!-- PROJECTS:END -->.
"""

from __future__ import annotations

import base64
import datetime as dt
import html
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / "data" / "projects.json"
README_PATH = ROOT / "README.md"
LOGOS_DIR = ROOT / "assets" / "logos"
PROJECTS_DIR = ROOT / "projects"

OWNER = os.environ.get("GITHUB_OWNER", "ajeetdevx")
GITHUB_TOKEN = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN") or ""
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
DRY_RUN = os.environ.get("DRY_RUN", "").lower() in {"1", "true", "yes"}

START_MARKER = "<!-- PROJECTS:START -->"
END_MARKER = "<!-- PROJECTS:END -->"
PORTFOLIO_BASE = f"https://{OWNER}.github.io/{OWNER}"

PALETTES = [
    ("#1E1A26", "#2F1D28", "#D98B9B", "#EDABB7"),
    ("#132126", "#18202B", "#6FE3B5", "#48B8D0"),
    ("#1B1D2C", "#231E30", "#F0C27D", "#D98B9B"),
    ("#18202B", "#141824", "#7BB8F5", "#9EE6CF"),
]


def http_json(url: str, headers: dict[str, str] | None = None, method: str = "GET", body: dict | None = None) -> Any:
    req_headers = {"User-Agent": f"{OWNER}-portfolio-sync"}
    if headers:
        req_headers.update(headers)
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def gh_headers() -> dict[str, str]:
    h = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    if GITHUB_TOKEN:
        h["Authorization"] = f"Bearer {GITHUB_TOKEN}"
    return h


def gh_get(path: str) -> Any | None:
    try:
        return http_json(f"https://api.github.com{path}", headers=gh_headers())
    except urllib.error.HTTPError as exc:
        if exc.code in (403, 404):
            return None
        print(f"[warn] GitHub API {path} returned HTTP {exc.code}", file=sys.stderr)
        return None
    except Exception as exc:
        print(f"[warn] GitHub API {path} failed: {exc}", file=sys.stderr)
        return None


def fetch_readme(repo_name: str) -> str:
    payload = gh_get(f"/repos/{OWNER}/{repo_name}/readme")
    if not payload or "content" not in payload:
        return ""
    try:
        raw = base64.b64decode(payload["content"]).decode("utf-8", errors="replace")
        return raw
    except Exception:
        return ""


def format_bytes(num_bytes: int | None) -> str:
    if not num_bytes:
        return "Static Web App"
    if num_bytes >= 1024 * 1024:
        return f"{num_bytes / (1024 * 1024):.1f} MB APK"
    return f"{num_bytes / 1024:.1f} KB APK"


def humanize_name(repo_name: str) -> str:
    if repo_name == OWNER:
        return "Developer Profile"
    parts = re.split(r"[-_]+", repo_name)
    return " ".join(p.upper() if p.lower() in {"ai", "apk", "ui", "api"} else p.capitalize() for p in parts if p)


def guess_category(repo: dict, readme: str) -> str:
    text = f"{repo.get('name','')} {repo.get('description','')} {readme[:400]}".lower()
    if any(k in text for k in ("math", "education", "study", "school", "quiz")):
        return "Education"
    if any(k in text for k in ("android", "apk", "kotlin")):
        return "Android"
    if any(k in text for k in ("ai", "assistant", "chatbot", "gemini", "llm")):
        return "AI"
    return "Web"


def parse_bullets(readme: str, heading_keywords: tuple[str, ...], limit: int = 6) -> list[str]:
    lines = readme.splitlines()
    collecting = False
    bullets: list[str] = []
    for line in lines:
        stripped = line.strip()
        is_heading = bool(re.match(r"^#{1,4}\s+", stripped)) or (
            len(stripped) < 40 and any(stripped.lower().endswith(k) or stripped.lower() == k for k in heading_keywords)
        )
        if is_heading and any(k in stripped.lower() for k in heading_keywords):
            collecting = True
            continue
        if collecting and (re.match(r"^#{1,4}\s+", stripped) or stripped == "---"):
            if bullets:
                break
        if collecting:
            m = re.match(r"^[-*•]\s+(.*)", stripped)
            if m:
                clean = re.sub(r"[*_`]+", "", m.group(1)).strip()
                if clean and len(clean) >= 6:
                    bullets.append(clean)
                    if len(bullets) >= limit:
                        break
    return bullets


def build_deterministic_summary(repo: dict, readme: str, release: dict | None) -> dict[str, Any]:
    name = humanize_name(repo["name"])
    raw_desc = (repo.get("description") or "").strip()
    if len(raw_desc) < 20:
        for line in readme.splitlines():
            clean = re.sub(r"[#*_`>]+", "", line).strip()
            if len(clean) >= 30 and not clean.startswith("http") and not clean.startswith("<"):
                raw_desc = clean
                break
    if not raw_desc:
        raw_desc = f"{name} is a project built by {OWNER}."

    raw_features = parse_bullets(readme, ("feature", "capabilities", "offers"), limit=6)
    features = [
        {"title": f.split(":")[0][:48].strip(), "description": (f.split(":", 1)[1].strip() if ":" in f else f)}
        for f in raw_features
    ] or [
        {"title": "Clean Design", "description": "Thoughtful, responsive interface designed for ease of use."},
        {"title": "Open Source", "description": f"Full source code available on GitHub under {OWNER}/{repo['name']}."},
    ]

    rel_notes = []
    if release and release.get("body"):
        for line in release["body"].splitlines():
            clean = re.sub(r"^[-*•]\s+", "", line.strip())
            if len(clean) >= 8:
                rel_notes.append(clean[:180])
            if len(rel_notes) >= 4:
                break

    return {
        "name": name,
        "tagline": raw_desc[:120],
        "description": raw_desc[:320],
        "features": features,
        "releaseChanges": rel_notes,
    }


def enrich_with_gemini(repo: dict, readme: str, release: dict | None, existing: dict | None) -> dict[str, Any] | None:
    if not GEMINI_API_KEY:
        return None
    prompt = (
        "You are updating a student developer's JSON portfolio catalog. "
        "Return ONLY valid JSON with keys: name, tagline, description, features "
        "(array of up to 6 {title, description}), howItWorks (array of 3 {step, title, description}), "
        "setupSteps (array of 2-3 {title, description}), releaseChanges (array of up to 4 short bullet strings). "
        "Be strictly factual based ONLY on the repository metadata, README, and release notes below. "
        "Do not invent features that are not mentioned.\n\n"
        f"REPO: {repo['name']}\n"
        f"DESCRIPTION: {repo.get('description') or ''}\n"
        f"EXISTING_NAME: {(existing or {}).get('name') or ''}\n"
        f"RELEASE: {json.dumps({'tag': (release or {}).get('tag_name'), 'name': (release or {}).get('name'), 'body': (release or {}).get('body', '')[:1200]})}\n"
        f"README:\n{readme[:3500]}"
    )
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={urllib.parse.quote(GEMINI_API_KEY)}"
    )
    body = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "responseMimeType": "application/json"},
    }
    try:
        res = http_json(url, method="POST", body=body)
        text = res["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
        if isinstance(parsed, dict) and parsed.get("description"):
            return parsed
    except Exception as exc:
        print(f"[warn] Gemini enrichment failed for {repo['name']}, falling back: {exc}", file=sys.stderr)
    return None


def ensure_logo(slug: str, name: str) -> str:
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    target = LOGOS_DIR / f"{slug}.svg"
    if target.exists():
        return f"assets/logos/{slug}.svg"
    idx = sum(ord(c) for c in slug) % len(PALETTES)
    bg1, bg2, c1, c2 = PALETTES[idx]
    initials = "".join(word[0] for word in name.split()[:2]).upper()[:2] or "P"
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" role="img" aria-label="{html.escape(name)} logo">
  <defs>
    <linearGradient id="bg" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
      <stop stop-color="{bg1}"/>
      <stop offset="1" stop-color="{bg2}"/>
    </linearGradient>
    <linearGradient id="fg" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
      <stop stop-color="{c1}"/>
      <stop offset="1" stop-color="{c2}"/>
    </linearGradient>
  </defs>
  <rect x="1" y="1" width="46" height="46" rx="14" fill="url(#bg)" stroke="url(#fg)" stroke-opacity=".55"/>
  <text x="24" y="30" text-anchor="middle" fill="url(#fg)" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="18" font-weight="800">{html.escape(initials)}</text>
</svg>
"""
    if not DRY_RUN:
        target.write_text(svg, encoding="utf-8")
    return f"assets/logos/{slug}.svg"


def ensure_detail_page(slug: str, name: str, source_url: str, logo_rel: str) -> None:
    folder = PROJECTS_DIR / slug
    page = folder / "index.html"
    if page.exists():
        return
    content = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="theme-color" content="#0c0e16" />
  <title>{html.escape(name)} — Project Details | Ajeet Vishwakarma</title>
  <meta name="description" content="{html.escape(name)} features, how it works, setup guide, and version history." />
  <link rel="icon" href="../../{html.escape(logo_rel)}" type="image/svg+xml" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../../assets/styles.css" />
  <script src="../../assets/metrics.js" defer></script>
  <script src="../../assets/assistant.js" defer></script>
  <script src="../../assets/project-page.js" defer></script>
</head>
<body data-project="{html.escape(slug)}" data-base="../..">
  <header class="site-header">
    <div class="shell nav">
      <a class="brand" href="../../"><img class="brand-mark" src="../../assets/logos/developer-profile.svg" alt="" width="30" height="30" />AJEET<span>.</span></a>
      <nav class="nav-links">
        <a class="nav-item hide-mobile" href="../../#projects">All Projects</a>
        <a class="nav-item outline" href="{html.escape(source_url)}" target="_blank" rel="noopener">Source Code ↗</a>
      </nav>
    </div>
  </header>
  <main id="project-root"></main>
  <footer>
    <div class="shell footer-inner">
      <span>© {dt.date.today().year} Ajeet Vishwakarma</span>
      <div class="footer-links">
        <a href="../../#projects">Explore All Projects</a>
        <a href="https://github.com/{html.escape(OWNER)}" target="_blank" rel="noopener">GitHub</a>
      </div>
    </div>
  </footer>
</body>
</html>
"""
    if not DRY_RUN:
        folder.mkdir(parents=True, exist_ok=True)
        page.write_text(content, encoding="utf-8")


def render_readme_projects_block(data: dict[str, Any]) -> str:
    projects = data.get("projects", [])
    lines = [START_MARKER]
    lines.append("")
    lines.append("| Project | Version | Downloads | Links |")
    lines.append("| :--- | :---: | :---: | :--- |")
    for p in projects:
        logo_url = f"https://raw.githubusercontent.com/{OWNER}/{OWNER}/main/{p['logo']}"
        badge = " `NEW`" if p.get("isNew") else ""
        name_cell = f"<img src=\"{logo_url}\" width=\"24\" height=\"24\" align=\"absmiddle\" alt=\"{p['name']} logo\" /> &nbsp; **[{p['name']}]({PORTFOLIO_BASE}/projects/{p['slug']}/)**{badge}<br/><sub>{p.get('category', 'App')} · {p.get('platform', 'Web')}</sub>"
        dl = f"{p['downloads']}" if isinstance(p.get("downloads"), int) else "Web"
        action_links = []
        if p.get("liveDemoUrl"):
            action_links.append(f"[Live Demo]({p['liveDemoUrl']})")
        elif p.get("downloadUrl"):
            action_links.append(f"[Download APK]({p['downloadUrl']})")
        action_links.append(f"[Details]({PORTFOLIO_BASE}/projects/{p['slug']}/)")
        action_links.append(f"[Source Code]({p['sourceUrl']})")
        lines.append(f"| {name_cell} | `{p['version']}` | {dl} | {' · '.join(action_links)} |")
    lines.append("")
    last_sync = (data.get("meta", {}).get("lastSyncedAt") or "")[:10]
    ai_label = "Gemini AI" if data.get("meta", {}).get("aiProvider") == "gemini" else "Auto-Sync"
    lines.append(f"> 🔄 Automatically synced via GitHub Actions ({ai_label}) · Last updated: `{last_sync}`")
    lines.append("")
    lines.append(END_MARKER)
    return "\n".join(lines)


def update_readme(data: dict[str, Any]) -> bool:
    if not README_PATH.exists():
        return False
    original = README_PATH.read_text(encoding="utf-8")
    if START_MARKER not in original or END_MARKER not in original:
        print("[warn] README markers not found; skipping README update.", file=sys.stderr)
        return False
    block = render_readme_projects_block(data)
    updated = re.sub(
        re.escape(START_MARKER) + r".*?" + re.escape(END_MARKER),
        lambda _: block,
        original,
        count=1,
        flags=re.DOTALL,
    )
    if updated == original:
        return False
    if not DRY_RUN:
        README_PATH.write_text(updated, encoding="utf-8")
    return True


def main() -> int:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    existing_projects: list[dict[str, Any]] = data.get("projects", [])
    by_repo = {p["repo"]: p for p in existing_projects}
    latest_updates: list[dict[str, Any]] = list(data.get("meta", {}).get("latestUpdates", []))

    repos = gh_get(f"/users/{OWNER}/repos?per_page=100&sort=updated")
    if not isinstance(repos, list):
        print("[warn] Could not fetch repositories from GitHub API. Keeping existing projects.json.")
        return 0

    ai_used = False
    seen_repos: set[str] = set()
    now_iso = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    today_str = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")

    for repo in repos:
        if repo.get("fork") or repo.get("archived"):
            continue
        repo_name = repo["name"]
        seen_repos.add(repo_name)
        existing = by_repo.get(repo_name)

        releases = gh_get(f"/repos/{OWNER}/{repo_name}/releases?per_page=10")
        releases = releases if isinstance(releases, list) else []
        latest_rel = releases[0] if releases else None

        total_dl = 0
        has_assets = False
        best_asset = None
        for rel in releases:
            for asset in rel.get("assets", []):
                has_assets = True
                total_dl += int(asset.get("download_count", 0))
                if best_asset is None and str(asset.get("name", "")).lower().endswith(".apk"):
                    best_asset = asset
        if best_asset is None and latest_rel and latest_rel.get("assets"):
            best_asset = latest_rel["assets"][0]

        has_pages = bool(repo.get("has_pages"))
        homepage = (repo.get("homepage") or "").strip()
        live_demo_url = homepage if homepage.startswith("http") else (
            f"https://{OWNER}.github.io/{repo_name}/" if has_pages else None
        )

        if existing:
            prev_version = existing.get("version")
            existing["stars"] = repo.get("stargazers_count", existing.get("stars", 0))
            if repo.get("pushed_at"):
                existing["updatedAt"] = repo["pushed_at"]
            if has_assets:
                existing["downloads"] = total_dl
            if live_demo_url and not existing.get("liveDemoUrl"):
                existing["liveDemoUrl"] = live_demo_url
                existing["liveDemoNote"] = None
            if best_asset:
                existing["downloadUrl"] = best_asset.get("browser_download_url")
                existing["sizeLabel"] = format_bytes(best_asset.get("size"))
                if not existing.get("downloadLabel"):
                    existing["downloadLabel"] = "Download APK"
            if latest_rel and latest_rel.get("tag_name") and latest_rel["tag_name"] != prev_version:
                new_ver = latest_rel["tag_name"]
                existing["version"] = new_ver
                existing["isNew"] = True
                readme = fetch_readme(repo_name)
                ai_data = enrich_with_gemini(repo, readme, latest_rel, existing)
                if ai_data:
                    ai_used = True
                    changes = ai_data.get("releaseChanges") or [latest_rel.get("name") or f"Updated to {new_ver}"]
                    if ai_data.get("features"):
                        existing["features"] = ai_data["features"]
                    if ai_data.get("tagline"):
                        existing["tagline"] = ai_data["tagline"]
                else:
                    det = build_deterministic_summary(repo, readme, latest_rel)
                    changes = det["releaseChanges"] or [latest_rel.get("name") or f"Updated to {new_ver}"]

                rel_date = (latest_rel.get("published_at") or today_str)[:10]
                existing.setdefault("changelog", []).insert(
                    0,
                    {
                        "version": new_ver,
                        "date": rel_date,
                        "title": latest_rel.get("name") or f"{existing['name']} {new_ver}",
                        "changes": changes,
                    },
                )
                latest_updates.insert(
                    0,
                    {
                        "date": rel_date,
                        "slug": existing["slug"],
                        "type": "release",
                        "title": f"{existing['name']} {new_ver}",
                        "summary": changes[0],
                    },
                )
            continue

        # Newly discovered repository!
        slug = re.sub(r"[^a-z0-9-]+", "-", repo_name.lower()).strip("-")
        readme = fetch_readme(repo_name)
        ai_data = enrich_with_gemini(repo, readme, latest_rel, None)
        det = build_deterministic_summary(repo, readme, latest_rel)
        if ai_data:
            ai_used = True

        name = (ai_data or {}).get("name") or det["name"]
        logo_rel = ensure_logo(slug, name)
        source_url = repo.get("html_url") or f"https://github.com/{OWNER}/{repo_name}"
        ensure_detail_page(slug, name, source_url, logo_rel)

        version = latest_rel["tag_name"] if latest_rel and latest_rel.get("tag_name") else "v1.0.0"
        new_entry: dict[str, Any] = {
            "slug": slug,
            "repo": repo_name,
            "name": name,
            "tagline": (ai_data or {}).get("tagline") or det["tagline"],
            "description": (ai_data or {}).get("description") or det["description"],
            "category": guess_category(repo, readme),
            "tags": repo.get("topics") or [guess_category(repo, readme)],
            "visibility": "private" if repo.get("private") else "public",
            "status": "Live" if live_demo_url else "Active",
            "isNew": True,
            "featured": False,
            "logo": logo_rel,
            "liveDemoUrl": live_demo_url,
            "pendingLiveDemoUrl": None if live_demo_url else f"https://{OWNER}.github.io/{repo_name}/",
            "liveDemoNote": None if live_demo_url else f"Enable GitHub Pages on {repo_name} (main / root) to activate the live web demo link.",
            "sourceUrl": source_url,
            "downloadUrl": best_asset.get("browser_download_url") if best_asset else None,
            "downloadLabel": "Download APK" if best_asset else None,
            "version": version,
            "sizeLabel": format_bytes(best_asset.get("size")) if best_asset else "Static Web App",
            "platform": "Android" if best_asset else "Web (Responsive)",
            "techStack": [repo["language"]] if repo.get("language") else ["HTML5", "CSS3", "JavaScript"],
            "stars": repo.get("stargazers_count", 0),
            "downloads": total_dl if has_assets else None,
            "updatedAt": repo.get("pushed_at") or now_iso,
            "metricsKey": slug,
            "preserveOnSync": False,
            "features": (ai_data or {}).get("features") or det["features"],
            "howItWorks": (ai_data or {}).get("howItWorks")
            or [
                {"step": "01", "title": "Open the Project", "description": f"Launch the live demo or clone {repo_name} from GitHub."},
                {"step": "02", "title": "Explore Core Features", "description": "Use the main workspace and tools described in the repository README."},
                {"step": "03", "title": "Track Updates", "description": "New versions and features are synced here automatically."},
            ],
            "setupSteps": (ai_data or {}).get("setupSteps")
            or [
                {
                    "title": "Clone Repository",
                    "description": "Download the latest source files from GitHub.",
                    "command": f"git clone {source_url}.git",
                },
                {"title": "Open & Explore", "description": "Follow the README instructions or open index.html for static web projects."},
            ],
            "notes": f"Automatically discovered from GitHub repository {OWNER}/{repo_name}.",
            "changelog": [
                {
                    "version": version,
                    "date": (repo.get("pushed_at") or today_str)[:10],
                    "title": f"Added {name} ({version})",
                    "changes": (ai_data or {}).get("releaseChanges") or det["releaseChanges"] or ["Initial release synced to portfolio."],
                }
            ],
        }
        existing_projects.append(new_entry)
        latest_updates.insert(
            0,
            {
                "date": today_str,
                "slug": slug,
                "type": "new-app",
                "title": f"New Project Added: {name}",
                "summary": new_entry["tagline"],
            },
        )
        print(f"[new] Added project: {name} ({repo_name})")

    # Deduplicate updates & keep top 8
    seen_upd = set()
    clean_updates = []
    for u in latest_updates:
        key = (u.get("slug"), u.get("type"), u.get("title"))
        if key not in seen_upd:
            seen_upd.add(key)
            clean_updates.append(u)
    data["meta"]["latestUpdates"] = clean_updates[:8]
    data["meta"]["lastSyncedAt"] = now_iso
    data["meta"]["totalProjects"] = len(existing_projects)
    data["meta"]["totalDownloads"] = sum(
        p["downloads"] for p in existing_projects if isinstance(p.get("downloads"), int)
    )
    data["meta"]["aiProvider"] = "gemini" if ai_used else ("gemini-ready" if GEMINI_API_KEY else "deterministic-fallback")
    data["projects"] = existing_projects

    if DRY_RUN:
        print(f"[dry-run] Would save {len(existing_projects)} projects, {data['meta']['totalDownloads']} total downloads.")
        return 0

    DATA_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    readme_changed = update_readme(data)
    print(
        f"[ok] Synced {len(existing_projects)} projects "
        f"(total downloads: {data['meta']['totalDownloads']}, ai: {data['meta']['aiProvider']}, "
        f"readme updated: {readme_changed})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
