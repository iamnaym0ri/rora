/**
 * PS-SEC-API-056 (server half of android PS-SEC-WEB-402): a Verse link
 * resource stores and projects only an absolute http(s) address without
 * credentials. The REAL registry check (the one both create paths call before
 * any insert) and the REAL projection.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/resourceLinkUrl056.test.mjs
 */
import { describe, expect, test } from "vitest";
import { safeResourceUrl, validateResourceTypeContent } from "../verseArch/resources/resourceTypeRegistry.js";

const { shapeResource } = await import("../verseArch/resources/verseResourceService.js");

// Built at run time, so this file never carries a literal script URL.
const scheme = (name) => `${name}:`;
const UNSAFE = [
  `${scheme("javascript")}alert(1)`,
  ` ${scheme("JavaScript")}alert(1)`,
  `${scheme("data")}text/html;base64,PHNjcmlwdD4=`,
  `${scheme("file")}///etc/passwd`,
  `${scheme("vbscript")}msgbox`,
  "//evil.example/path",
  "/relative/path",
  "https://user:pass@example.org/",
  "https://user@example.org/",
  "http://exa mple.org/",
  "not a url",
  "",
];

describe("the link rule", () => {
  test("absolute http and https addresses pass, unchanged", () => {
    for (const url of ["https://example.org/guide", "http://example.org/x?y=1#z", "https://docs.example.test/rules?token=secret"]) {
      expect(safeResourceUrl(url)).toBe(url);
      expect(validateResourceTypeContent("link", { url })).toEqual({ ok: true });
    }
  });

  test("every other scheme, credentials, relative and malformed values are refused before any write", () => {
    for (const url of UNSAFE) {
      expect(safeResourceUrl(url)).toBe(null);
      const result = validateResourceTypeContent("link", { url });
      expect(result.ok).toBe(false);
      expect(["URL_INVALID", "URL_REQUIRED"]).toContain(result.code);
    }
    expect(validateResourceTypeContent("link", { url: UNSAFE[0] })).toEqual({ ok: false, code: "URL_INVALID", error: "link resources need an http or https address without credentials" });
    expect(validateResourceTypeContent("link", { url: null }).code).toBe("URL_REQUIRED");
  });

  test("other resource types are unaffected (no url is required or read)", () => {
    expect(validateResourceTypeContent("text", { hasText: true })).toEqual({ ok: true });
    expect(validateResourceTypeContent("image", { hasStorage: true })).toEqual({ ok: true });
  });
});

describe("the projection", () => {
  const row = (url) => ({ id: "r1", verse_id: 9, resource_type: "link", title: "Guide", url, visibility: "members", status: "active", metadata: {} });
  test("a legacy row with an unsafe scheme projects no link; a safe one projects unchanged", () => {
    expect(shapeResource(row("https://example.org/guide")).url).toBe("https://example.org/guide");
    for (const url of UNSAFE.slice(0, 5)) expect(shapeResource(row(url)).url).toBe(null);
    expect(shapeResource(row(null)).url).toBe(null);
  });
});
