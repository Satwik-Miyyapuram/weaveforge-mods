(function () {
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
    ].join("\n");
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
    const qTokens = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);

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
      ].join("\n");
    }).join("\n");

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
