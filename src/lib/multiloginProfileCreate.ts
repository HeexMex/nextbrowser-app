import type { MultiloginConnectionStatus, MultiloginProfileSummary } from "./multiloginProfiles";
import type { MultiloginProfileKind, MultiloginProfileSelection } from "./multiloginSelection";

export type MultiloginCreateMode = "new" | "existing";

export const MULTILOGIN_OS_TYPES = ["windows", "macos", "linux"] as const;
export type MultiloginOSType = (typeof MULTILOGIN_OS_TYPES)[number];

/// The fingerprint OS should match the real platform when Multilogin supports
/// it, so canvas, fonts, and GPU behavior agree with the host instead of
/// imitating an OS the machine never ran. Only an unsupported platform falls
/// back to windows.
export function multiloginDefaultOSType(platform: string): MultiloginOSType {
  const normalized = platform.trim().toLowerCase();
  if (normalized.startsWith("win")) return "windows";
  if (normalized.startsWith("mac") || normalized.startsWith("darwin")) return "macos";
  if (normalized.startsWith("linux") || normalized.startsWith("x11")) return "linux";
  return "windows";
}

export interface MultiloginCreatedProfile {
  id: string;
  name: string;
  folderId?: string;
  country?: string;
  storage?: string;
}

export function multiloginConnected(status: MultiloginConnectionStatus | null | undefined): boolean {
  return Boolean(status?.connected && status.valid);
}

export function multiloginProfileSelection(
  kind: MultiloginProfileKind,
  profile: MultiloginProfileSummary | MultiloginCreatedProfile,
): MultiloginProfileSelection {
  return { kind, id: profile.id, name: profile.name, folderId: profile.folderId };
}

/// A new Mimic profile needs the country of the connection exit: Multilogin's
/// built-in proxy country, or the exit country of the user's personal proxy.
/// Multilogin derives the fingerprint's timezone and language from it, so every
/// connection kind must provide it to keep the profile consistent with its IP.
export function multiloginCreateCountry(connection: "managed" | "direct" | "personal", country: string): string {
  if (connection === "direct") return "";
  const normalized = country.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : "";
}

export function multiloginSubmitError(
  mode: MultiloginCreateMode,
  connection: "managed" | "direct" | "personal",
  country: string,
  selection?: MultiloginProfileSelection,
  kind: MultiloginProfileKind = "browser",
  personalProxyId?: string,
): string | undefined {
  if (mode === "existing") {
    return selection ? undefined : "Choose a Multilogin profile.";
  }
  if (kind === "browser" && connection === "personal") {
    if (!personalProxyId) return "Choose a personal proxy.";
    return multiloginCreateCountry("personal", country) ? undefined : "Choose the proxy exit country.";
  }
  return (kind === "mobile" || connection === "managed") && !multiloginCreateCountry("managed", country)
    ? "Choose a valid proxy country."
    : undefined;
}

export function multiloginSubmitLabel(mode: MultiloginCreateMode): string {
  return mode === "existing" ? "Use profile" : "Create profile";
}
