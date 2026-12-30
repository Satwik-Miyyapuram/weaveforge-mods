#!/usr/bin/env node
/**
 * Builds the static `mods.weaveforge.org` site + machine-readable `index.json`
 * into `dist/` from `community-mods.json`.
 *
 * Single source of truth for themes: bundles the app's exact `base.css` and
 * `pitch/looks.css` directly (synced into `vendor/app-themes.css` for standalone
 * CI builds), so every single theme (including CRT scanlines, swatches, fonts,
 * and shadows) matches the WeaveForge app 1-to-1 with zero duplicated palettes.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describePermission } from "./permissions.mjs";
import { validateRegistryEntries } from "./check-mods.mjs";

const APP_THEMES_DIR = resolve("../repo/apps/web/src/app/themes");
const APP_THEMES_INDEX = join(APP_THEMES_DIR, "index.css");
const APP_LOOKS_CSS = resolve("../repo/apps/web/src/app/pitch/looks.css");
const VENDOR_THEMES_CSS = resolve("vendor/app-themes.css");

function loadAppThemesCss() {
  if (existsSync(APP_THEMES_INDEX) && existsSync(APP_LOOKS_CSS)) {
    const indexSrc = readFileSync(APP_THEMES_INDEX, "utf8");
    const imports = [...indexSrc.matchAll(/@import\s+["']\.\/([^"']+)["']\s*;/g)].map((m) => m[1]);
    const themeChunks = imports.map((file) =>
      `/* --- themes/${file} --- */\n${readFileSync(join(APP_THEMES_DIR, file), "utf8")}`,
    );
    const combined =
      "/* Synced 1-to-1 from repo/apps/web/src/app/themes/* + pitch/looks.css */\n" +
      themeChunks.join("\n\n") +
      "\n\n/* --- pitch/looks.css --- */\n" +
      readFileSync(APP_LOOKS_CSS, "utf8");
    mkdirSync(resolve("vendor"), { recursive: true });
    writeFileSync(VENDOR_THEMES_CSS, combined);
    return combined;
  }
  if (existsSync(VENDOR_THEMES_CSS)) {
    return readFileSync(VENDOR_THEMES_CSS, "utf8");
  }
  throw new Error("Missing app theme CSS (vendor/app-themes.css or ../repo/apps/web/src/app/themes/index.css)");
}

export function buildIndex(registry) {
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    mods: registry.mods.map((mod) => {
      const permissionDetails = (mod.permissions ?? []).map(describePermission);
      const searchText = [
        mod.name,
        mod.id,
        mod.author,
        mod.description,
        mod.repo,
        mod.license,
        ...(mod.categories ?? []),
        ...(mod.tags ?? []),
        ...(mod.platforms ?? []),
        ...(mod.permissions ?? []),
        ...permissionDetails.flatMap((p) => [p.label, p.summary, p.risk]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return {
        ...mod,
        permissionDetails,
        searchText,
      };
    }),
  };
}

const SITE_CSS = `/* Layout & component rules built strictly on the app's themes/* + looks.css tokens */
* { box-sizing: border-box; }
html { overflow-x: hidden; overflow-y: auto; scrollbar-width: none; }
html::-webkit-scrollbar { display: none; }
*::-webkit-scrollbar { width: 10px; height: 10px; }
*::-webkit-scrollbar-track, *::-webkit-scrollbar-corner { background: transparent; border: 0; }
*::-webkit-scrollbar-thumb {
  background: transparent;
  border: 3px solid transparent;
  border-radius: 999px;
  background-clip: padding-box;
  transition: background-color 160ms ease;
}
*:hover::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); border-color: transparent; background-clip: padding-box; }
*:hover::-webkit-scrollbar-thumb:hover { background: var(--scrollbar-thumb-hover); background-clip: padding-box; }
.overlay-scrollbar-track {
  position: fixed; top: 0; right: 0; bottom: 0; width: 12px; z-index: 65; user-select: none; pointer-events: auto;
}
.overlay-scrollbar-thumb {
  position: absolute; top: 0; right: 3px; width: 6px; border-radius: 999px;
  background: var(--scrollbar-thumb); opacity: 0;
  transition: opacity 280ms ease, width 160ms ease, background 160ms ease;
}
.overlay-scrollbar-track.is-visible .overlay-scrollbar-thumb,
.overlay-scrollbar-track:hover .overlay-scrollbar-thumb { opacity: 1; }
.overlay-scrollbar-track:hover .overlay-scrollbar-thumb,
.overlay-scrollbar-thumb:active { width: 8px; background: var(--scrollbar-thumb-hover); }
body {
  margin: 0; font-family: var(--font); background: var(--bg); color: var(--ink);
  line-height: 1.5; min-height: 100vh; display: flex; flex-direction: column;
}
/* Real CRT scanline overlay (active whenever --scanline is set by data-look="crt") */
body::after {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 999;
  background-image: repeating-linear-gradient(
    0deg,
    var(--scanline, transparent) 0px,
    var(--scanline, transparent) 1px,
    transparent 1px,
    transparent 3px
  );
}
a { color: var(--ink); text-decoration: underline; text-underline-offset: 2px; }
.wrap { max-width: 1240px; width: 100%; margin: 0 auto; padding: 0 24px; }
/* Floating top bar — identical to weaveforge.org pitch header */
.top {
  position: sticky; top: calc(env(safe-area-inset-top, 0px) + 12px); z-index: 40;
  width: calc(100% - 32px); max-width: 1240px; margin: 12px auto 0;
  background: var(--surface); border: var(--bw) solid var(--line); border-radius: var(--r); box-shadow: var(--sh-card);
}
.top-in {
  display: flex; align-items: center; gap: 16px; min-height: 64px; padding: 8px 12px 8px 16px; flex-wrap: wrap;
}
.brand-group { display: inline-flex; align-items: center; gap: 10px; }
.brand {
  display: inline-flex; align-items: center; gap: 12px;
  font-family: var(--font); font-weight: 800; font-size: 19px; letter-spacing: -0.02em;
  color: var(--ink); text-decoration: none;
}
.brand:hover { text-decoration: none; opacity: 0.88; }
.logo {
  display: grid; place-items: center; width: 38px; height: 38px; color: var(--ink);
  background: var(--surface2); border: var(--bw) solid var(--line); border-radius: var(--rs); box-shadow: var(--sh-sm);
  transform: rotate(var(--tilt, 0deg));
}
.top-end { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.top-link {
  padding: 8px 12px; border-radius: var(--rs); text-decoration: none; font-weight: 600; font-size: 15px;
  border: var(--bw) solid transparent; background: transparent; color: var(--ink); cursor: pointer; font-family: inherit;
}
.top-link:hover { filter: brightness(0.94); text-decoration: none; }
.top-link[aria-current="page"] { background: var(--nav-on); color: var(--nav-on-ink); border-color: var(--line); font-weight: 800; }
.repo-link {
  display: inline-grid; place-items: center; width: 38px; height: 38px; color: var(--ink); text-decoration: none;
  background: var(--surface); border: var(--bw) solid var(--line); border-radius: var(--rs); box-shadow: var(--sh-sm);
}
.repo-link:hover { filter: brightness(0.96); text-decoration: none; }
.top-cta { min-height: 40px; padding: 0 16px; }

/* Exact Pitch ThemePicker using real app tokens on .swatch[data-theme] */
.picker { position: relative; }
.picker-menu {
  position: absolute; right: 0; top: calc(100% + 8px); z-index: 60; width: 220px;
  max-height: min(70vh, 520px); overflow-y: auto;
  display: flex; flex-direction: column; padding: 8px;
  background: var(--surface); color: var(--ink);
  border: var(--bw) solid var(--line); border-radius: var(--r); box-shadow: var(--sh-card);
}
.picker-menu[hidden] { display: none; }
.picker-group { margin: 8px 8px 2px; font-family: var(--mono); font-size: 11.5px; color: var(--muted); }
.picker-item {
  display: flex; align-items: center; gap: 10px; min-height: 34px; padding: 0 8px;
  font: 500 14px var(--font); color: var(--ink); text-align: left;
  background: transparent; border: 0; border-radius: var(--rs); cursor: pointer; width: 100%;
}
.picker-item:hover { background: var(--surface2); }
.picker-item[aria-checked="true"] { background: var(--nav-on); color: var(--nav-on-ink); font-weight: 700; }
.swatch {
  flex: none; width: 16px; height: 16px; border-radius: 50%; border: 1px solid var(--line);
  background: linear-gradient(135deg, var(--poster-bg) 50%, var(--poster-dark-bg) 50%);
}
.swatch[data-theme] {
  background: linear-gradient(135deg, var(--bg) 50%, var(--accent) 50%);
}

.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  padding: 8px 14px; border-radius: var(--rs); border: var(--bw) solid var(--line);
  background: var(--secondary); color: var(--secondary-ink);
  font-family: var(--btn-font, var(--font)); font-weight: var(--btn-w, 700); font-size: 0.9rem;
  cursor: pointer; box-shadow: var(--sh-sm); text-decoration: none;
  transition: transform 120ms ease, box-shadow 120ms ease;
}
.btn:hover { transform: translate(-1px, -1px); box-shadow: var(--sh-secondary); text-decoration: none; }
.btn:active { transform: var(--press, translate(2px, 2px)); box-shadow: none; }
.btn-primary { background: var(--primary); color: var(--primary-ink); box-shadow: var(--sh-primary); }
.btn-sm { padding: 5px 10px; font-size: 0.84rem; }

.hero { padding: 36px 0 18px; }
.eyebrow {
  display: inline-block; font-family: var(--mono); font-size: 0.78rem; font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); margin-bottom: 8px;
}
.display {
  margin: 0 0 10px; font-family: var(--display); font-size: clamp(2rem, 4vw, 3rem);
  font-weight: var(--disp-w, 900); letter-spacing: var(--disp-track, -0.025em);
  line-height: 1.06; text-shadow: var(--title-shadow, none);
}
.lede { margin: 0; color: var(--muted); max-width: 720px; font-size: 1rem; }

.filter-panel {
  background: var(--surface); border: var(--bw) solid var(--line); border-radius: var(--r);
  box-shadow: var(--sh-card); padding: 14px 16px; margin: 18px 0 16px; display: grid; gap: 12px;
}
.filter-top { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.search {
  flex: 1 1 280px; padding: 9px 12px; border-radius: var(--rs);
  border: var(--bw) solid var(--line); background: var(--bg); color: var(--ink);
  font: inherit; font-size: 0.94rem;
}
.select {
  padding: 8px 10px; border-radius: var(--rs); border: var(--bw) solid var(--line);
  background: var(--bg); color: var(--ink); font: inherit; font-size: 0.86rem; font-weight: 600;
}
.filter-bottom { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  padding: 4px 11px; border-radius: 999px; border: var(--bw) solid var(--line);
  background: var(--bg); color: var(--ink); font: inherit; font-size: 0.8rem; font-weight: 700; cursor: pointer;
}
.chip[aria-pressed="true"] { background: var(--primary); color: var(--primary-ink); box-shadow: 2px 2px 0 var(--line); }
.count-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; font-size: 0.86rem; color: var(--muted); }

/* App-style entity cards */
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; padding-bottom: 56px; }
.card {
  background: var(--surface); border: var(--bw) solid var(--line); border-radius: var(--r);
  padding: 16px; box-shadow: var(--sh-card); display: flex; flex-direction: column; gap: 8px;
  transition: transform 140ms ease, box-shadow 140ms ease;
}
.card:hover { transform: translate(-2px, -2px); box-shadow: var(--sh-lift); }
.card-kind {
  font-family: var(--mono); font-size: 0.72rem; text-transform: uppercase;
  letter-spacing: 0.05em; color: var(--muted); display: flex; justify-content: space-between; align-items: center;
}
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.card-title { margin: 0; font-size: 1.04rem; font-weight: 800; line-height: 1.25; }
.status-pill {
  flex: none; font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 999px;
  border: var(--bw) solid var(--line); background: var(--read); color: var(--chip-ink); white-space: nowrap;
}
.status-pill.community { background: var(--reading); }
.meta { font-size: 0.8rem; color: var(--muted); margin: 0; }
.desc { margin: 0; font-size: 0.9rem; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.tag { font-family: var(--mono); font-size: 0.75rem; color: var(--muted); }
.perms-box { border-top: 1px solid var(--hair); padding-top: 8px; display: grid; gap: 6px; }
.perms-title { font-family: var(--mono); font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
.perm-list { display: flex; flex-wrap: wrap; gap: 5px; }
.perm-badge {
  font-size: 0.74rem; padding: 2px 7px; border-radius: var(--rs);
  border: 1.5px solid var(--line); font-weight: 700; color: var(--chip-ink);
}
.perm-low { background: var(--read); }
.perm-medium { background: var(--to-read); }
.perm-high { background: var(--danger); color: #fff; }
.perm-none { background: var(--surface2); color: var(--ink); }
.actions { margin-top: auto; display: flex; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid var(--hair); }

dialog.detail-dialog {
  max-width: 640px; width: min(640px, 94vw); padding: 0; border: var(--bw) solid var(--line);
  border-radius: var(--r); background: var(--surface); color: var(--ink); box-shadow: var(--sh-lift);
}
dialog.detail-dialog::backdrop { background: rgba(18,17,15,0.55); }
.detail-in { padding: 20px; display: grid; gap: 14px; }
.detail-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.detail-perm-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.detail-perm-list li { padding: 8px 10px; border: 1.5px solid var(--hair); border-radius: var(--rs); background: var(--bg); }
footer { margin-top: auto; border-top: var(--bw) solid var(--line); background: var(--surface); padding: 18px 0; }
.foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; font-size: 0.86rem; color: var(--muted); }
.foot nav { display: inline-flex; gap: 14px; }
`;

const APP_JS = `(function () {
  const state = { mods: [], q: "", cat: "All", source: "all", platform: "all", perm: "all", sort: "featured" };

  /* Exact theme list from apps/web/src/lib/theme/theme.ts */
  const LIGHT_THEMES = [
    { id: "brutal", label: "Poster" },
    { id: "crt", label: "CRT" },
    { id: "light", label: "Paper" },
    { id: "latte", label: "Latte" },
    { id: "honey", label: "Honey" },
    { id: "vivid-light", label: "Vivid Light" },
    { id: "pastel-light", label: "Pastel Light" },
    { id: "confetti-light", label: "Confetti" },
  ];
  const DARK_THEMES = [
    { id: "brutal-dark", label: "Poster dark" },
    { id: "amoled", label: "Amoled" },
    { id: "dark", label: "Slate" },
    { id: "mocha", label: "Mocha" },
    { id: "dracula", label: "Dracula" },
    { id: "contrast", label: "High Contrast" },
    { id: "vivid-dark", label: "Vivid Dark" },
    { id: "pastel-dark", label: "Pastel Dark" },
    { id: "confetti-dark", label: "Confetti Dark" },
  ];
  const ALL_THEMES = [{ id: "auto", label: "Auto" }, ...LIGHT_THEMES, ...DARK_THEMES];

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /* Mirrors themeAttrs() in apps/web/src/app/pitch/site-chrome.tsx 1-to-1 */
  function applyTheme(id) {
    const root = document.documentElement;
    delete root.dataset.look;
    delete root.dataset.theme;
    if (id === "brutal") root.dataset.look = "light";
    else if (id === "brutal-dark") root.dataset.look = "dark";
    else if (id === "crt") root.dataset.look = "crt";
    else if (id && id !== "auto") root.dataset.theme = id;
    try {
      if (id === "auto") localStorage.removeItem("wf-pitch-theme");
      else localStorage.setItem("wf-pitch-theme", id);
    } catch {}

    const chosen = ALL_THEMES.find((t) => t.id === id) || ALL_THEMES[0];
    document.getElementById("theme-label").textContent = chosen.label;
    const sw = document.getElementById("theme-swatch");
    if (chosen.id === "auto") sw.removeAttribute("data-theme");
    else sw.setAttribute("data-theme", chosen.id);
    document.querySelectorAll(".picker-item").forEach((el) => {
      el.setAttribute("aria-checked", String(el.getAttribute("data-theme-id") === chosen.id));
    });
  }

  function renderPermissions(mod) {
    const details = mod.permissionDetails || [];
    if (details.length === 0) {
      return '<span class="perm-badge perm-none" title="This mod declares no special permissions.">No special permissions</span>';
    }
    return details
      .map((p) => '<span class="perm-badge perm-' + esc(p.risk) + '" title="' + esc(p.summary) + '">' + esc(p.label) + '</span>')
      .join("");
  }

  function matchesPermFilter(mod, perm) {
    const list = mod.permissions || [];
    if (perm === "all") return true;
    if (perm === "none") return list.length === 0;
    if (perm === "readonly") return list.length > 0 && !list.some((p) => p === "workspace:write" || p === "files:write" || p.startsWith("network:"));
    if (perm === "write") return list.some((p) => p === "workspace:write" || p === "files:write");
    if (perm === "network") return list.some((p) => p.startsWith("network:"));
    return true;
  }

  function openDetail(mod) {
    const dlg = document.getElementById("detail-dialog");
    const installHref = "weaveforge://install?repo=" + encodeURIComponent(mod.repo);
    const webHref = "https://app.weaveforge.org/settings?tab=mods&install=" + encodeURIComponent(mod.repo);
    const repoHref = "https://github.com/" + mod.repo;
    const perms = mod.permissionDetails || [];
    dlg.innerHTML = [
      '<div class="detail-in">',
      '  <div class="detail-head">',
      '    <div><h2 style="margin:0">' + esc(mod.name) + '</h2><p class="meta">v' + esc(mod.version) + ' · by ' + esc(mod.author || "Community") + ' · ' + esc(mod.license || "Open source") + ' · WeaveForge ' + esc(mod.minAppVersion) + '+</p></div>',
      '    <button class="btn btn-sm" type="button" id="close-detail">Close</button>',
      '  </div>',
      '  <p style="margin:0">' + esc(mod.description) + '</p>',
      '  <div class="tags">' + (mod.platforms || []).map((p) => '<span class="tag">' + esc(p) + '</span>').join("") + (mod.categories || []).map((c) => '<span class="tag">#' + esc(c) + '</span>').join("") + '</div>',
      '  <div>',
      '    <span class="perms-title">Required permissions (' + perms.length + ')</span>',
      perms.length === 0
        ? '<p class="meta" style="margin-top:6px">No special permissions required.</p>'
        : '<ul class="detail-perm-list" style="margin-top:8px">' + perms.map((p) => '<li><div><span class="perm-badge perm-' + esc(p.risk) + '">' + esc(p.label) + '</span> <code>' + esc(p.id) + '</code></div><div class="meta" style="margin-top:4px">' + esc(p.summary) + '</div></li>').join("") + '</ul>',
      '  </div>',
      '  <div class="actions">',
      '    <a class="btn btn-primary" href="' + esc(installHref) + '">Install in WeaveForge</a>',
      '    <a class="btn" href="' + esc(webHref) + '">Open in Web App</a>',
      '    <button class="btn" type="button" id="copy-detail-repo">Copy ' + esc(mod.repo) + '</button>',
      '    <a class="btn" href="' + esc(repoHref) + '" target="_blank" rel="noopener noreferrer">View on GitHub</a>',
      '  </div>',
      '</div>'
    ].join("\\n");
    dlg.showModal();
    document.getElementById("close-detail").addEventListener("click", () => dlg.close());
    document.getElementById("copy-detail-repo").addEventListener("click", async (e) => {
      await navigator.clipboard.writeText(mod.repo);
      e.target.textContent = "Copied!";
    });
  }

  function render() {
    const grid = document.getElementById("mod-grid");
    const countEl = document.getElementById("result-count");
    const qTokens = state.q.trim().toLowerCase().split(/\\s+/).filter(Boolean);

    let visible = state.mods.filter((m) => {
      if (state.cat !== "All" && !(m.categories || []).includes(state.cat)) return false;
      if (state.source === "obsidian" && m.format !== "obsidian") return false;
      if (state.source === "weaveforge" && m.format === "obsidian") return false;
      if (state.platform !== "all" && !(m.platforms || []).includes(state.platform)) return false;
      if (!matchesPermFilter(m, state.perm)) return false;
      if (qTokens.length === 0) return true;
      const hay = m.searchText || "";
      return qTokens.every((t) => hay.includes(t));
    });

    if (state.sort === "name") visible = [...visible].sort((a, b) => a.name.localeCompare(b.name));
    else if (state.sort === "popular") visible = [...visible].sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    else if (state.sort === "perms") visible = [...visible].sort((a, b) => (a.permissions || []).length - (b.permissions || []).length);
    else visible = [...visible].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (b.downloads || 0) - (a.downloads || 0));

    countEl.textContent = "Showing " + visible.length + " of " + state.mods.length + " mod" + (state.mods.length === 1 ? "" : "s");

    if (visible.length === 0) {
      grid.innerHTML = '<p class="meta">No mods match your search and filters.</p>';
      return;
    }

    grid.innerHTML = visible.map((m) => {
      const installHref = "weaveforge://install?repo=" + encodeURIComponent(m.repo);
      const repoHref = "https://github.com/" + m.repo;
      const isObsidian = m.format === "obsidian";
      const kindLabel = isObsidian ? "obsidian plugin" : ((m.categories || ["mod"])[0] || "mod").toLowerCase();
      return [
        '<article class="card">',
        '  <div class="card-kind"><span>' + esc(kindLabel) + '</span><span>v' + esc(m.version) + ' · ' + esc(m.minAppVersion) + '+</span></div>',
        '  <div class="card-head">',
        '    <h2 class="card-title">' + esc(m.name) + '</h2>',
        m.verified ? '    <span class="status-pill">Verified</span>' : isObsidian ? '    <span class="status-pill community">Obsidian</span>' : '    <span class="status-pill community">Community</span>',
        '  </div>',
        '  <p class="meta">' + esc(m.author || "Community") + ' · ' + esc(m.license || "Open source") + ' · ' + esc((m.platforms || []).join(" / ")) + '</p>',
        '  <p class="desc">' + esc(m.description) + '</p>',
        '  <div class="tags">' + (m.categories || []).map((c) => '<span class="tag">#' + esc(c.toLowerCase()) + '</span>').join("") + '</div>',
        '  <div class="perms-box">',
        '    <span class="perms-title">Required permissions</span>',
        '    <div class="perm-list">' + renderPermissions(m) + '</div>',
        '  </div>',
        '  <div class="actions">',
        '    <a class="btn btn-primary btn-sm" href="' + esc(installHref) + '">Install</a>',
        '    <a class="btn btn-sm" href="' + esc(repoHref) + '" target="_blank" rel="noopener noreferrer">GitHub</a>',
        '    <button class="btn btn-sm" type="button" data-detail="' + esc(m.id) + '">Details</button>',
        '    <button class="btn btn-sm" type="button" data-copy="' + esc(m.repo) + '">Copy repo</button>',
        '  </div>',
        '</article>'
      ].join("\\n");
    }).join("\\n");

    grid.querySelectorAll("[data-detail]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mod = state.mods.find((m) => m.id === btn.getAttribute("data-detail"));
        if (mod) openDetail(mod);
      });
    });
    grid.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await navigator.clipboard.writeText(btn.getAttribute("data-copy"));
        const prev = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(() => { btn.textContent = prev; }, 1400);
      });
    });
  }

  function mountWindowScrollbar() {
    const track = document.createElement("div");
    track.className = "overlay-scrollbar-track";
    const thumb = document.createElement("div");
    thumb.className = "overlay-scrollbar-thumb";
    track.appendChild(thumb);
    document.body.appendChild(track);
    let hideTimer = null;
    function sync() {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 1) { track.style.display = "none"; return; }
      track.style.display = "";
      const ratio = el.clientHeight / el.scrollHeight;
      const h = Math.max(28, Math.round(el.clientHeight * ratio));
      const top = Math.round((el.scrollTop / max) * (el.clientHeight - h));
      thumb.style.height = h + "px";
      thumb.style.transform = "translateY(" + top + "px)";
    }
    function reveal() {
      sync();
      track.classList.add("is-visible");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => track.classList.remove("is-visible"), 900);
    }
    window.addEventListener("scroll", reveal, { passive: true });
    window.addEventListener("resize", sync, { passive: true });
    sync();
  }

  async function init() {
    mountWindowScrollbar();
    let data = window.__WF_MODS_INDEX__ || null;
    if (location.protocol !== "file:") {
      try {
        const res = await fetch("./index.json");
        if (res.ok) data = await res.json();
      } catch {}
    }
    state.mods = (data && data.mods) || [];

    const menu = document.getElementById("theme-menu");
    const itemHtml = (t) =>
      '<button class="picker-item" role="menuitemradio" aria-checked="false" type="button" data-theme-id="' +
      t.id +
      '"><span class="swatch"' +
      (t.id === "auto" ? "" : ' data-theme="' + t.id + '"') +
      ' aria-hidden="true"></span>' +
      esc(t.label) +
      "</button>";
    menu.innerHTML = [
      itemHtml(ALL_THEMES[0]),
      '<p class="picker-group">Light</p>',
      ...LIGHT_THEMES.map(itemHtml),
      '<p class="picker-group">Dark</p>',
      ...DARK_THEMES.map(itemHtml),
    ].join("");

    const toggleBtn = document.getElementById("theme-toggle");
    toggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const next = menu.hidden;
      menu.hidden = !next;
      toggleBtn.setAttribute("aria-expanded", String(next));
    });
    document.addEventListener("click", () => {
      menu.hidden = true;
      toggleBtn.setAttribute("aria-expanded", "false");
    });
    menu.querySelectorAll(".picker-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyTheme(btn.getAttribute("data-theme-id"));
        menu.hidden = true;
        toggleBtn.setAttribute("aria-expanded", "false");
      });
    });
    let savedTheme = "auto";
    try { savedTheme = localStorage.getItem("wf-pitch-theme") || "auto"; } catch {}
    applyTheme(savedTheme);

    const cats = ["All", ...new Set(state.mods.flatMap((m) => m.categories || []))];
    const bar = document.getElementById("cat-chips");
    bar.innerHTML = cats.map((c) => '<button class="chip" type="button" aria-pressed="' + (c === "All") + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join("");
    bar.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.cat = btn.getAttribute("data-cat");
        bar.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        render();
      });
    });

    document.getElementById("search").addEventListener("input", (e) => { state.q = e.target.value; render(); });
    document.getElementById("source-filter").addEventListener("change", (e) => { state.source = e.target.value; render(); });
    document.getElementById("platform-filter").addEventListener("change", (e) => { state.platform = e.target.value; render(); });
    document.getElementById("perm-filter").addEventListener("change", (e) => { state.perm = e.target.value; render(); });
    document.getElementById("sort-select").addEventListener("change", (e) => { state.sort = e.target.value; render(); });

    const resetAll = () => {
      state.q = ""; state.cat = "All"; state.source = "all"; state.platform = "all"; state.perm = "all"; state.sort = "featured";
      document.getElementById("search").value = "";
      document.getElementById("source-filter").value = "all";
      document.getElementById("platform-filter").value = "all";
      document.getElementById("perm-filter").value = "all";
      document.getElementById("sort-select").value = "featured";
      bar.querySelectorAll(".chip").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-cat") === "All")));
      render();
    };
    document.getElementById("mods-reset").addEventListener("click", resetAll);
    document.getElementById("clear-filters").addEventListener("click", resetAll);

    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
`;

function renderHtml(index, appJsHash) {
  const inline = JSON.stringify(index).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en" class="wf-looks">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>WeaveForge Mods — Community Mod Registry</title>
  <meta name="description" content="Browse, audit required permissions, and install community mods for WeaveForge." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Jersey+10&family=JetBrains+Mono:wght@500;700&family=Rubik:wght@400;500;700;900&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <header class="top">
    <div class="top-in">
      <a class="brand" href="https://weaveforge.org/" title="Back to weaveforge.org">
        <span class="logo"><svg width="26" height="26" viewBox="120 105 272 324" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M230 125H194a54 54 0 0 0-54 54v176a54 54 0 0 0 54 54h124a54 54 0 0 0 54-54v-90" stroke-width="28"/><path d="M264 125v90l92-76M264 215l108 14" stroke-width="16"/><circle cx="264" cy="125" r="25" fill="currentColor" stroke="none"/><circle cx="264" cy="215" r="25" fill="currentColor" stroke="none"/><circle cx="372" cy="229" r="25" fill="currentColor" stroke="none"/><circle cx="356" cy="139" r="27" fill="var(--primary)" stroke-width="14"/></svg></span>
        WeaveForge
      </a>
      <nav class="top-end" aria-label="Primary">
        <a class="top-link" href="https://docs.weaveforge.org/">Docs</a>
        <button id="mods-reset" class="top-link" type="button" aria-current="page" title="Reset mod filters">Mods</button>
        <a class="top-link" href="https://github.com/Satwik-Miyyapuram/weaveforge-mods/pulls">Submit a mod</a>
        <div class="picker">
          <button id="theme-toggle" class="btn top-cta" type="button" aria-haspopup="menu" aria-expanded="false">
            <span id="theme-swatch" class="swatch" aria-hidden="true"></span>
            <span id="theme-label">Auto</span>
          </button>
          <div id="theme-menu" class="picker-menu" role="menu" aria-label="Theme" hidden></div>
        </div>
        <a class="repo-link" href="https://github.com/Satwik-Miyyapuram/weaveforge-mods" aria-label="WeaveForge Mods on GitHub" title="GitHub">
          <svg width="20" height="20" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>
        </a>
        <a class="btn btn-primary top-cta" href="https://demo.weaveforge.org/">Try live demo</a>
      </nav>
    </div>
  </header>

  <main class="wrap">
    <section class="hero">
      <span class="eyebrow">Community Registry · Author-hosted on GitHub · Automated Safety Checks</span>
      <h1 class="display">Extend every corner of WeaveForge.</h1>
      <p class="lede">Papers, notes, canvases, experiments, plans, logbook, reports, and themes. Every mod stays in its author's GitHub repo and is checked automatically for manifest validity, static safety rules, and declared permissions.</p>
    </section>

    <section class="filter-panel" aria-label="Search and filter mods">
      <div class="filter-top">
        <input id="search" class="search" type="search" placeholder="Search by name, author, feature, permission, platform, or license…" aria-label="Search mods" />
        <select id="source-filter" class="select" aria-label="Filter by source">
          <option value="all">All sources</option>
          <option value="weaveforge">WeaveForge mods</option>
          <option value="obsidian">Obsidian plugins</option>
        </select>
        <select id="platform-filter" class="select" aria-label="Filter by platform">
          <option value="all">All platforms</option>
          <option value="desktop">Desktop</option>
          <option value="web">Web</option>
          <option value="phone">Phone</option>
        </select>
        <select id="perm-filter" class="select" aria-label="Filter by permissions">
          <option value="all">Any permissions</option>
          <option value="none">No special permissions</option>
          <option value="readonly">Read-only</option>
          <option value="write">Edits workspace</option>
          <option value="network">Uses network</option>
        </select>
        <select id="sort-select" class="select" aria-label="Sort mods">
          <option value="featured">Sort: Featured</option>
          <option value="popular">Sort: Most popular</option>
          <option value="name">Sort: Name A–Z</option>
          <option value="perms">Sort: Fewest permissions</option>
        </select>
      </div>
      <div class="filter-bottom">
        <div id="cat-chips" class="chips" role="group" aria-label="Categories"></div>
        <button id="clear-filters" class="btn btn-sm" type="button">Reset filters</button>
      </div>
    </section>

    <div class="count-bar">
      <span id="result-count">Loading mods…</span>
      <span>Hover any permission badge or click <strong>Details</strong> for the full audit breakdown.</span>
    </div>

    <section id="mod-grid" class="grid" aria-label="Mods list"></section>
  </main>

  <dialog id="detail-dialog" class="detail-dialog" aria-label="Mod details"></dialog>

  <footer>
    <div class="wrap foot">
      <span>WeaveForge Mods · AGPL-3.0-only · Authors host their own code on GitHub</span>
      <nav aria-label="Project">
        <a href="https://weaveforge.org/">Home</a>
        <a href="https://docs.weaveforge.org/">Docs</a>
        <a href="https://github.com/Satwik-Miyyapuram/weaveforge">Source</a>
      </nav>
    </div>
  </footer>

  <script>window.__WF_MODS_INDEX__ = ${inline};</script>
  <script defer src="./app.js?v=${appJsHash}"></script>
</body>
</html>
`;
}

export function buildSite(outDir = resolve("dist")) {
  const registry = JSON.parse(readFileSync(resolve("community-mods.json"), "utf8"));
  const errors = validateRegistryEntries(registry);
  if (errors.length > 0) {
    throw new Error("Invalid community-mods.json:\n" + errors.join("\n"));
  }
  const obsidianPath = resolve("obsidian-mods.json");
  const obsidianMods = existsSync(obsidianPath)
    ? JSON.parse(readFileSync(obsidianPath, "utf8")).mods ?? []
    : [];
  const seen = new Set(registry.mods.map((m) => m.id));
  const merged = {
    ...registry,
    mods: [
      ...registry.mods.map((m) => ({ format: "weaveforge", ...m })),
      ...obsidianMods.filter((m) => m && typeof m.id === "string" && !seen.has(m.id)),
    ],
  };
  const appThemesCss = loadAppThemesCss();
  const index = buildIndex(merged);
  mkdirSync(outDir, { recursive: true });
  const appJsHash = createHash("sha256").update(APP_JS).digest("hex").slice(0, 8);
  writeFileSync(join(outDir, "index.json"), JSON.stringify(index, null, 2));
  writeFileSync(join(outDir, "index.html"), renderHtml(index, appJsHash));
  writeFileSync(join(outDir, "styles.css"), appThemesCss + "\n\n" + SITE_CSS);
  writeFileSync(join(outDir, "app.js"), APP_JS);
  return index;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const index = buildSite();
  console.log(`Built mods.weaveforge.org into dist/ (${index.mods.length} mod(s)).`);
}
