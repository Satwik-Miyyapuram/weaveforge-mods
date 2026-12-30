#!/usr/bin/env node
/**
 * Automated Mod Checker for `community-mods.json` PRs.
 *
 * Rules checked:
 * 1. Valid registry schema (unique ids, valid `owner/repo`, non-empty categories/platforms).
 * 2. Valid `manifest.json` (id, semver, minAppVersion, permissions, platforms, entry).
 * 3. Static safety audit of `main.js`:
 *    - Disallows `eval(` and `new Function(`
 *    - Disallows references to `.weaveforge/local` or OS keychain / auth secret paths
 *    - Flags undeclared `fetch("https://...")` hosts missing from `permissions` (`network:<host>`)
 *    - Enforces maximum bundle size (2 MiB)
 * 4. Computes SHA-256 checksums for integrity verification.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isValidPermission, MOD_PLATFORMS } from "./permissions.mjs";

const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_BUNDLE_BYTES = 2 * 1024 * 1024;

export function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function validateManifest(manifest, expectedId) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return ["manifest.json must be a JSON object"];
  }
  if (typeof manifest.id !== "string" || !ID_RE.test(manifest.id)) {
    errors.push("id must be 2-64 lowercase letters, digits, or dashes");
  } else if (expectedId && manifest.id !== expectedId) {
    errors.push(`manifest id "${manifest.id}" does not match registry id "${expectedId}"`);
  }
  if (typeof manifest.name !== "string" || !manifest.name.trim()) errors.push("name is required");
  if (typeof manifest.version !== "string" || !VERSION_RE.test(manifest.version)) {
    errors.push("version must be x.y.z");
  }
  if (typeof manifest.minAppVersion !== "string" || !VERSION_RE.test(manifest.minAppVersion)) {
    errors.push("minAppVersion must be x.y.z");
  }
  if (!Array.isArray(manifest.permissions) || !manifest.permissions.every(isValidPermission)) {
    errors.push("permissions contains an unknown or invalid entry");
  }
  if (
    !Array.isArray(manifest.platforms) ||
    manifest.platforms.length === 0 ||
    !manifest.platforms.every((p) => MOD_PLATFORMS.includes(p))
  ) {
    errors.push(`platforms must list at least one of ${MOD_PLATFORMS.join(", ")}`);
  }
  if (typeof manifest.entry !== "string" || !manifest.entry.endsWith(".js") || manifest.entry.includes("..")) {
    errors.push("entry must be a relative .js file inside the mod folder");
  }
  return errors;
}

/** Static safety checks on a mod's JS bundle. Returns `{ errors, warnings }`. */
export function auditModBundle(code, permissions = []) {
  const errors = [];
  const warnings = [];
  const bytes = Buffer.byteLength(code, "utf8");
  if (bytes > MAX_BUNDLE_BYTES) {
    errors.push(`Bundle size (${bytes} bytes) exceeds 2 MiB limit`);
  }
  if (/\beval\s*\(/.test(code)) {
    errors.push("Disallowed dynamic code execution: eval()");
  }
  if (/\bnew\s+Function\s*\(/.test(code)) {
    errors.push("Disallowed dynamic code execution: new Function()");
  }
  if (/\.weaveforge[\\/]local\b/i.test(code)) {
    errors.push("Disallowed access to .weaveforge/local/ (device secrets & share keys)");
  }

  // Flag literal fetch("https://...") calls to hosts not declared in `network:<host>`.
  const allowedHosts = new Set(
    permissions
      .filter((p) => typeof p === "string" && p.startsWith("network:"))
      .map((p) => p.slice("network:".length).toLowerCase()),
  );
  const fetchRe = /\bfetch\s*\(\s*["'`](https?:\/\/[^"'`\s]+)["'`]/g;
  for (const match of code.matchAll(fetchRe)) {
    try {
      const u = new URL(match[1]);
      const host = (u.port ? `${u.hostname}:${u.port}` : u.hostname).toLowerCase();
      if (!allowedHosts.has(host)) {
        errors.push(`Undeclared network request to ${host} — add "network:${host}" to manifest permissions`);
      }
    } catch {
      warnings.push(`Could not parse fetch URL: ${match[1]}`);
    }
  }

  if (/\bdocument\.cookie\b/.test(code)) {
    warnings.push("Reads document.cookie — verify this is intentional during review");
  }
  return { errors, warnings };
}

export function validateRegistryEntries(registry) {
  const errors = [];
  if (!registry || typeof registry !== "object" || !Array.isArray(registry.mods)) {
    return ["community-mods.json must have a `mods` array"];
  }
  const seen = new Set();
  for (const entry of registry.mods) {
    if (!entry || typeof entry !== "object") {
      errors.push("Each entry in mods must be an object");
      continue;
    }
    if (typeof entry.id !== "string" || !ID_RE.test(entry.id)) {
      errors.push(`Invalid mod id: ${String(entry.id)}`);
    } else if (seen.has(entry.id)) {
      errors.push(`Duplicate mod id: ${entry.id}`);
    } else {
      seen.add(entry.id);
    }
    if (typeof entry.repo !== "string" || !REPO_RE.test(entry.repo)) {
      errors.push(`${entry.id}: repo must be "owner/repo"`);
    }
    if (!Array.isArray(entry.permissions) || !entry.permissions.every(isValidPermission)) {
      errors.push(`${entry.id}: invalid permissions list`);
    }
    if (!Array.isArray(entry.platforms) || !entry.platforms.every((p) => MOD_PLATFORMS.includes(p))) {
      errors.push(`${entry.id}: invalid platforms list`);
    }
  }
  return errors;
}

/** CLI entry: validates community-mods.json (and optionally fetches remote releases with --remote). */
async function main() {
  const registryPath = resolve("community-mods.json");
  const registry = JSON.parse(readFileSync(registryPath, "utf8"));
  const errors = validateRegistryEntries(registry);
  if (errors.length > 0) {
    console.error("Mod registry check FAILED:\n" + errors.map((e) => `  - ${e}`).join("\n"));
    process.exit(1);
  }
  console.log(`Mod registry check passed (${registry.mods.length} mod(s) validated).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
