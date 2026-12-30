#!/usr/bin/env node
/**
 * Automated Obsidian Community Plugin Compatibility Scanner for `mods.weaveforge.org`.
 *
 * Reads Obsidian's public `community-plugins.json` and `community-plugin-stats.json`
 * from `obsidianmd/obsidian-releases`, inspects each plugin's latest GitHub release
 * (`manifest.json` + `main.js`) without re-hosting any plugin code, verifies that
 * the bundle only `require(...)`s modules supported by WeaveForge's Obsidian
 * compatibility layer (`obsidian`, `@codemirror/view`, `@codemirror/state`,
 * `@codemirror/language`), and writes compatible metadata entries (always linking
 * directly to the original author's GitHub repo) into `obsidian-mods.json`.
 *
 * Usage:
 *   node scripts/sync-obsidian-plugins.mjs [--limit 200] [--out obsidian-mods.json]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const OBSIDIAN_PLUGINS_URL =
  "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/community-plugins.json";
export const OBSIDIAN_STATS_URL =
  "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/community-plugin-stats.json";

export const MAX_OBSIDIAN_BUNDLE_BYTES = 2 * 1024 * 1024;

export const SUPPORTED_OBSIDIAN_REQUIRES = new Set([
  "obsidian",
  "@codemirror/view",
  "@codemirror/state",
  "@codemirror/language",
]);

export const BLOCKED_NODE_REQUIRES = new Set([
  "electron",
  "child_process",
  "fs",
  "fs/promises",
  "net",
  "tls",
  "dgram",
  "dns",
  "os",
  "worker_threads",
  "cluster",
  "vm",
  "v8",
  "http",
  "https",
  "http2",
  "crypto",
  "stream",
  "zlib",
  "path",
  "url",
  "util",
  "buffer",
  "events",
  "process",
]);

const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Inspects a compiled Obsidian CommonJS `main.js` bundle to determine whether
 * it can run cleanly inside WeaveForge's Obsidian compatibility layer.
 */
export function analyzeObsidianBundle(code) {
  const reasons = [];
  if (typeof code !== "string" || code.trim().length === 0) {
    return { compatible: false, reasons: ["main.js is empty"], requires: [] };
  }
  const bytes = Buffer.byteLength(code, "utf8");
  if (bytes > MAX_OBSIDIAN_BUNDLE_BYTES) {
    reasons.push(`Bundle size (${bytes} bytes) exceeds 2 MiB limit`);
  }
  if (/\.weaveforge[\\/]local\b/i.test(code)) {
    reasons.push("References .weaveforge/local");
  }

  const requires = new Set();
  const reqRe = /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const match of code.matchAll(reqRe)) {
    const rawSpec = match[1];
    const spec = rawSpec.startsWith("node:") ? rawSpec.slice("node:".length) : rawSpec;
    requires.add(rawSpec);
    if (BLOCKED_NODE_REQUIRES.has(spec)) {
      reasons.push(`Uses desktop Node/Electron module "${rawSpec}"`);
    } else if (!SUPPORTED_OBSIDIAN_REQUIRES.has(rawSpec) && !rawSpec.startsWith("./") && !rawSpec.startsWith("../")) {
      reasons.push(`Requires unsupported module "${rawSpec}"`);
    }
  }

  return {
    compatible: reasons.length === 0,
    reasons,
    requires: [...requires],
  };
}

/**
 * Converts a verified Obsidian plugin + stats + release manifest into a
 * `mods.weaveforge.org` catalog entry, always attributing the author and
 * linking directly to their GitHub repository.
 */
export function toObsidianRegistryEntry(plugin, stats, manifest) {
  const repo = String(plugin.repo ?? "").trim();
  if (!REPO_RE.test(repo)) {
    throw new Error(`Invalid Obsidian plugin repo: ${repo}`);
  }
  const isDesktopOnly = manifest?.isDesktopOnly === true;
  const version = String(manifest?.version ?? stats?.latest ?? "1.0.0");
  const downloads = typeof stats?.downloads === "number" ? stats.downloads : 0;
  return {
    id: String(plugin.id),
    name: String(manifest?.name || plugin.name || plugin.id),
    author: String(manifest?.author || plugin.author || "Community"),
    repo,
    homepage: manifest?.authorUrl || `https://github.com/${repo}`,
    license: "See GitHub repo",
    version,
    minAppVersion: "1.0.2",
    obsidianMinAppVersion: String(manifest?.minAppVersion ?? "0.15.0"),
    format: "obsidian",
    source: "obsidian-community",
    downloads,
    description: String(manifest?.description || plugin.description || ""),
    categories: ["Obsidian"],
    tags: ["obsidian", ...(isDesktopOnly ? ["desktop-only"] : ["cross-platform"])],
    platforms: isDesktopOnly ? ["desktop"] : ["desktop", "web", "phone"],
    permissions: ["workspace:read", "workspace:write"],
    verified: false,
    featured: false,
  };
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.json();
}

async function fetchText(url, headers = {}) {
  const res = await fetch(url, { headers });
  if (!res.ok) return null;
  return res.text();
}

async function fetchLatestObsidianRelease(repo, ghHeaders) {
  const release = await fetchJson(`https://api.github.com/repos/${repo}/releases/latest`, ghHeaders);
  if (!release || !Array.isArray(release.assets)) return null;
  const manifestAsset = release.assets.find((a) => a.name === "manifest.json");
  const mainAsset = release.assets.find((a) => a.name === "main.js");
  if (!manifestAsset || !mainAsset) return null;

  const [manifestText, mainText] = await Promise.all([
    fetchText(manifestAsset.browser_download_url || manifestAsset.url, ghHeaders),
    fetchText(mainAsset.browser_download_url || mainAsset.url, ghHeaders),
  ]);
  if (!manifestText || !mainText) return null;
  try {
    return { manifest: JSON.parse(manifestText), mainJs: mainText };
  } catch {
    return null;
  }
}

export async function syncObsidianPlugins({
  limit = 150,
  outPath = resolve("obsidian-mods.json"),
  optOutPath = resolve("obsidian-opt-out.json"),
  token = process.env.GITHUB_TOKEN || "",
} = {}) {
  const ghHeaders = {
    "User-Agent": "weaveforge-mods-scanner/1.0",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const optOutRaw = existsSync(optOutPath) ? JSON.parse(readFileSync(optOutPath, "utf8")) : { optOut: [] };
  const optOut = new Set(Array.isArray(optOutRaw.optOut) ? optOutRaw.optOut : []);

  const prevData = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")) : { mods: [] };
  const prevById = new Map((prevData.mods ?? []).map((m) => [m.id, m]));

  const [plugins, stats] = await Promise.all([
    fetchJson(OBSIDIAN_PLUGINS_URL, ghHeaders),
    fetchJson(OBSIDIAN_STATS_URL, ghHeaders),
  ]);
  if (!Array.isArray(plugins)) {
    throw new Error("Could not fetch Obsidian community-plugins.json");
  }

  const ranked = plugins
    .filter((p) => p && typeof p.id === "string" && typeof p.repo === "string" && !optOut.has(p.id) && !optOut.has(p.repo))
    .map((p) => ({ plugin: p, stats: stats?.[p.id] ?? {} }))
    .sort((a, b) => (b.stats.downloads ?? 0) - (a.stats.downloads ?? 0))
    .slice(0, limit);

  const compatible = [];
  let checked = 0;
  let reused = 0;

  for (const { plugin, stats: st } of ranked) {
    const cached = prevById.get(plugin.id);
    const latestVersion = st?.latest;
    if (cached && latestVersion && cached.version === latestVersion) {
      compatible.push({ ...cached, downloads: typeof st.downloads === "number" ? st.downloads : cached.downloads });
      reused += 1;
      continue;
    }

    checked += 1;
    const bundle = await fetchLatestObsidianRelease(plugin.repo, ghHeaders).catch(() => null);
    if (!bundle) continue;
    const analysis = analyzeObsidianBundle(bundle.mainJs);
    if (!analysis.compatible) continue;
    compatible.push(toObsidianRegistryEntry(plugin, st, bundle.manifest));
  }

  const output = {
    schemaVersion: 1,
    source: OBSIDIAN_PLUGINS_URL,
    syncedAt: new Date().toISOString(),
    mods: compatible,
  };
  writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
  return { totalScanned: ranked.length, checked, reused, compatible: compatible.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const limitIdx = args.indexOf("--limit");
  const outIdx = args.indexOf("--out");
  const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) || 150 : 150;
  const outPath = outIdx >= 0 ? resolve(args[outIdx + 1]) : resolve("obsidian-mods.json");
  const summary = await syncObsidianPlugins({ limit, outPath });
  console.log(
    `Obsidian sync complete: ${summary.compatible} compatible out of ${summary.totalScanned} checked (${summary.reused} cached, ${summary.checked} newly inspected).`,
  );
}
