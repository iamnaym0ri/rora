/**
 * Channel Hub account patch schema — pure tests for
 * `schemas/channelHubAccountPatchSchema.js`. Blueprint §12.2, §16.3
 * (docs/parking2.md).
 *
 * Run with:
 *   node tests/channelHubAccountPatchSchema.mjs
 *
 * Scope:
 *   - Accepts a valid patch with all permitted fields.
 *   - Rejects forbidden top-level fields with `forbidden_field` reason.
 *   - Rejects forbidden metadata keys (identifier/accountKind/recipe)
 *     with `forbidden_field` reason scoped to the metadata path.
 *   - Rejects unknown top-level fields with `unknown_field` reason.
 *   - Rejects out-of-cap fields with `invalid_field` reason.
 */

import {
  channelHubAccountPatchSchema,
  formatChannelHubAccountPatchError,
} from "../verseArch/schemas/channelHubAccountPatchSchema.js";

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}
function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

check("accepts a valid patch", () => {
  const out = channelHubAccountPatchSchema.safeParse({
    displayName: "Naym",
    pfp: "https://example.invalid/a.png",
    banner: null,
    bio: "Hello.",
    links: [{ label: "site", url: "https://example.invalid" }],
    metadata: { mood: "calm" },
  });
  assert(out.success, "Expected success");
  assert(out.data.metadata.mood === "calm", "Variant metadata key should pass through");
});

check("rejects forbidden top-level field (role) with structured reason", () => {
  const out = channelHubAccountPatchSchema.safeParse({ displayName: "x", role: "owner" });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "forbidden_field", `reason: ${formatted.reason}`);
  assert(formatted.field === "role", `field: ${formatted.field}`);
});

check("rejects forbidden metadata.identifier with structured reason", () => {
  const out = channelHubAccountPatchSchema.safeParse({
    displayName: "x",
    metadata: { identifier: "ch-forged" },
  });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "forbidden_field", `reason: ${formatted.reason}`);
  assert(formatted.field === "metadata.identifier", `field: ${formatted.field}`);
});

check("rejects unknown top-level field with structured reason", () => {
  const out = channelHubAccountPatchSchema.safeParse({ displayName: "x", nickname: "rogue" });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "unknown_field", `reason: ${formatted.reason}`);
  assert(formatted.field === "nickname", `field: ${formatted.field}`);
});

check("rejects oversized displayName with invalid_field reason", () => {
  const long = "x".repeat(81);
  const out = channelHubAccountPatchSchema.safeParse({ displayName: long });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "invalid_field", `reason: ${formatted.reason}`);
});

check("rejects more than 6 links", () => {
  const links = Array.from({ length: 7 }, (_, i) => ({ label: `l${i}`, url: `https://example.invalid/${i}` }));
  const out = channelHubAccountPatchSchema.safeParse({ links });
  assert(!out.success, "Expected failure");
});

check("rejects badges patch", () => {
  const out = channelHubAccountPatchSchema.safeParse({ badges: ["mod"] });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "forbidden_field", `reason: ${formatted.reason}`);
});

check("accepts empty links array", () => {
  const out = channelHubAccountPatchSchema.safeParse({ links: [] });
  assert(out.success, "Expected success");
});

check("rejects unsafe link protocols", () => {
  const out = channelHubAccountPatchSchema.safeParse({
    links: [{ label: "bad", url: "javascript:alert(1)" }],
  });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "invalid_field", `reason: ${formatted.reason}`);
  assert(formatted.field === "links.0.url", `field: ${formatted.field}`);
});

check("rejects unsafe media URLs", () => {
  const out = channelHubAccountPatchSchema.safeParse({
    pfp: "data:text/html,<svg>",
    banner: "https://example.invalid/ok.png",
  });
  assert(!out.success, "Expected failure");
  const formatted = formatChannelHubAccountPatchError(out.error);
  assert(formatted.reason === "invalid_field", `reason: ${formatted.reason}`);
  assert(formatted.field === "pfp", `field: ${formatted.field}`);
});

check("accepts http(s) and root-relative URLs", () => {
  const out = channelHubAccountPatchSchema.safeParse({
    pfp: "/storage/profile/a.png",
    banner: "https://example.invalid/banner.png",
    links: [{ label: "internal", url: "/rules" }, { label: "site", url: "http://localhost:5173/dev" }],
  });
  assert(out.success, "Expected success");
});

for (const r of results) {
  const tag = r.status === "PASS" ? "✓" : "✗";
  console.log(`${tag} ${r.name}${r.error ? `\n    ${r.error}` : ""}`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
