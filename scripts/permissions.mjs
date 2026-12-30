/** Fixed permissions; `network:<host>` is the open-ended form. */
export const MOD_PERMISSIONS = [
  "workspace:read",
  "workspace:write",
  "files:read",
  "files:write",
  "ui:theme",
  "clipboard",
  "ai",
];

export const MOD_PLATFORMS = ["desktop", "web", "phone"];

const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const PORT = /^[1-9]\d{0,4}$/;

export function isValidNetworkHost(value) {
  const colon = value.indexOf(":");
  const host = colon === -1 ? value : value.slice(0, colon);
  if (colon !== -1) {
    const portStr = value.slice(colon + 1);
    if (!PORT.test(portStr)) return false;
    const port = Number(portStr);
    if (port < 1 || port > 65535) return false;
  }
  if (host.length === 0 || host.length > 253) return false;
  return host.split(".").every((label) => HOST_LABEL.test(label));
}

export function isValidPermission(value) {
  if (typeof value !== "string") return false;
  if (value.startsWith("network:")) return isValidNetworkHost(value.slice("network:".length));
  return MOD_PERMISSIONS.includes(value);
}

/** Plain-English badge details shown on mods.weaveforge.org and in Settings → Mods. */
export function describePermission(permission) {
  switch (permission) {
    case "workspace:read":
    case "files:read":
      return {
        id: permission,
        label: "Read workspace",
        summary: "Read papers, notes, canvases, plans, logbook, experiments, reports, and workspace files.",
        risk: "low",
      };
    case "workspace:write":
    case "files:write":
      return {
        id: permission,
        label: "Edit workspace",
        summary: "Create, edit, or delete papers, notes, canvases, plans, logbook, experiments, reports, and workspace files.",
        risk: "medium",
      };
    case "ui:theme":
      return {
        id: permission,
        label: "Register themes",
        summary: "Add custom Light or Dark themes to Settings → Appearance.",
        risk: "low",
      };
    case "clipboard":
      return {
        id: permission,
        label: "Clipboard",
        summary: "Read from or write to your system clipboard.",
        risk: "low",
      };
    case "ai":
      return {
        id: permission,
        label: "AI assistant",
        summary: "Invoke AI assistant tools and suggest changes.",
        risk: "medium",
      };
    default: {
      const host = permission.slice("network:".length);
      return {
        id: permission,
        label: `Network (${host})`,
        summary: `Send network requests to ${host}.`,
        risk: "high",
      };
    }
  }
}
