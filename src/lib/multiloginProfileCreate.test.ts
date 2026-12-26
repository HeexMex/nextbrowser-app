import { describe, expect, it } from "vitest";
import {
  multiloginConnected,
  multiloginCreateCountry,
  multiloginDefaultOSType,
  multiloginProfileSelection,
  multiloginSubmitError,
  multiloginSubmitLabel,
} from "./multiloginProfileCreate";

describe("multiloginConnected", () => {
  it("requires both a stored token and a validated one", () => {
    expect(multiloginConnected({ connected: true, valid: true, secureStorageAvailable: true })).toBe(true);
    expect(multiloginConnected({ connected: true, valid: false, secureStorageAvailable: true })).toBe(false);
    expect(multiloginConnected({ connected: false, valid: false, secureStorageAvailable: true })).toBe(false);
    expect(multiloginConnected(null)).toBe(false);
  });
});

describe("multiloginCreateCountry", () => {
  it("passes a normalized country for managed and personal proxies", () => {
    expect(multiloginCreateCountry("managed", "us")).toBe("US");
    expect(multiloginCreateCountry("managed", "USA")).toBe("");
    expect(multiloginCreateCountry("direct", "US")).toBe("");
    // The personal proxy exit country is required: Multilogin derives the
    // fingerprint's timezone and language from it.
    expect(multiloginCreateCountry("personal", "de")).toBe("DE");
    expect(multiloginCreateCountry("personal", "")).toBe("");
  });
});

describe("multiloginDefaultOSType", () => {
  it("matches the fingerprint OS to the real platform when supported", () => {
    expect(multiloginDefaultOSType("MacIntel")).toBe("macos");
    expect(multiloginDefaultOSType("Darwin")).toBe("macos");
    expect(multiloginDefaultOSType("Win32")).toBe("windows");
    expect(multiloginDefaultOSType("Linux x86_64")).toBe("linux");
    expect(multiloginDefaultOSType("X11")).toBe("linux");
    expect(multiloginDefaultOSType("")).toBe("windows");
    expect(multiloginDefaultOSType("SunOS")).toBe("windows");
  });
});

describe("multiloginProfileSelection", () => {
  it("keeps the folder that scopes a Multilogin profile", () => {
    expect(multiloginProfileSelection("browser", { id: "p1", name: "Shop US", folderId: "f1" }))
      .toEqual({ kind: "browser", id: "p1", name: "Shop US", folderId: "f1" });
    expect(multiloginProfileSelection("mobile", { id: "17", name: "Android US" }))
      .toEqual({ kind: "mobile", id: "17", name: "Android US", folderId: undefined });
  });
});

describe("multiloginSubmitError", () => {
  it("requires a chosen profile when linking an existing one", () => {
    expect(multiloginSubmitError("existing", "managed", "US")).toBe("Choose a Multilogin profile.");
    expect(multiloginSubmitError("existing", "managed", "US", { kind: "browser", id: "p1", name: "Shop US" }))
      .toBeUndefined();
  });

  it("requires a country only when creating behind the managed proxy", () => {
    expect(multiloginSubmitError("new", "managed", "")).toBe("Choose a valid proxy country.");
    expect(multiloginSubmitError("new", "managed", "US")).toBeUndefined();
    expect(multiloginSubmitError("new", "direct", "")).toBeUndefined();
  });

  it("requires a personal proxy and its exit country for a browser profile with the user's proxy", () => {
    expect(multiloginSubmitError("new", "personal", "", undefined, "browser")).toBe("Choose a personal proxy.");
    expect(multiloginSubmitError("new", "personal", "", undefined, "browser", "proxy-1"))
      .toBe("Choose the proxy exit country.");
    expect(multiloginSubmitError("new", "personal", "US", undefined, "browser", "proxy-1")).toBeUndefined();
    // Cloud phones always use the Multilogin proxy.
    expect(multiloginSubmitError("new", "personal", "", undefined, "mobile", "proxy-1")).toBe("Choose a valid proxy country.");
  });
});

describe("multiloginSubmitLabel", () => {
  it("names the action for each mode", () => {
    expect(multiloginSubmitLabel("new")).toBe("Create profile");
    expect(multiloginSubmitLabel("existing")).toBe("Use profile");
  });
});
