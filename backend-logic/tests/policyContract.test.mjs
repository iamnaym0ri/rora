/**
 * R0 / F-24 — the policy draft contract.
 *
 * The portal's "Create version" editor opened empty with the active config as a
 * PLACEHOLDER, and the route accepted anything that parsed as JSON. Two things
 * follow from that and both are tested here: `{}` must be refused, and a draft
 * must be checked field by field before it can become a policy version.
 *
 * The recon claimed an empty config "zeroes every threshold". It does not —
 * `policyService.js` reads `config.x || DEFAULT_POLICY_CONFIG.x`, so a missing
 * section falls back to the compile-time default. The corrected finding is that
 * activating `{}` silently DISCARDS every tuned value, which the diff below is
 * required to say out loud.
 */

import { describe, expect, test } from "vitest";
import {
  POLICY_FIELD_SPEC,
  diffPolicyConfig,
  validatePolicyConfig,
  validatePolicyVersionLabel,
} from "../moderationArch/moderation/policyContract.js";

const VALID = {
  autoFlagThresholds: { reportCount: 2, confidenceScore: 0.6 },
  autoQuarantineThresholds: { reportCount: 5, confidenceScore: 0.9 },
  rateLimits: { postsPerHour: 30, commentsPerHour: 60, messagesPerMinute: 20 },
  textBlocklist: [],
  autoRemovePatterns: [],
  classifiers: { textPatternMatching: true },
};

describe("an untouched editor cannot become a policy version", () => {
  test("an empty object is refused with an explanation of what it would do", () => {
    const result = validatePolicyConfig({});
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/discards every tuned value/);
  });

  test("a non-object is refused", () => {
    for (const bad of [null, undefined, [], "{}", 4]) {
      expect(validatePolicyConfig(bad).ok, `${JSON.stringify(bad)} was accepted`).toBe(false);
    }
  });

  test("the current production-shaped config is accepted", () => {
    expect(validatePolicyConfig(VALID)).toEqual({ ok: true, errors: [] });
  });
});

describe("field validation", () => {
  test("an unrecognised section is refused rather than silently stored", () => {
    const result = validatePolicyConfig({ ...VALID, madeUpSection: { a: 1 } });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.path === "madeUpSection")).toBe(true);
  });

  test("out-of-range and wrong-typed numbers are refused", () => {
    const cases = [
      [{ autoFlagThresholds: { confidenceScore: 1.4 } }, "autoFlagThresholds.confidenceScore"],
      [{ autoFlagThresholds: { confidenceScore: -0.1 } }, "autoFlagThresholds.confidenceScore"],
      [{ autoFlagThresholds: { reportCount: 0 } }, "autoFlagThresholds.reportCount"],
      [{ autoFlagThresholds: { reportCount: 2.5 } }, "autoFlagThresholds.reportCount"],
      [{ rateLimits: { postsPerHour: "30" } }, "rateLimits.postsPerHour"],
    ];
    for (const [config, path] of cases) {
      const result = validatePolicyConfig(config);
      expect(result.ok, `${JSON.stringify(config)} was accepted`).toBe(false);
      expect(result.errors.some((e) => e.path === path)).toBe(true);
    }
  });

  test("an uncompilable auto-remove pattern is refused here, not at moderation time", () => {
    const result = validatePolicyConfig({ autoRemovePatterns: ["valid", "([unclosed"] });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => /not a valid regular expression/.test(e.message))).toBe(true);
  });

  test("transposed thresholds are caught", () => {
    const result = validatePolicyConfig({
      autoFlagThresholds: { reportCount: 5, confidenceScore: 0.9 },
      autoQuarantineThresholds: { reportCount: 2, confidenceScore: 0.6 },
    });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => /transposed/.test(e.message))).toBe(true);
  });

  test("classifiers must be booleans", () => {
    expect(validatePolicyConfig({ classifiers: { textPatternMatching: "yes" } }).ok).toBe(false);
    expect(validatePolicyConfig({ classifiers: { textPatternMatching: false } }).ok).toBe(true);
  });
});

describe("version labels", () => {
  test("semantic versions are required and duplicates refused", () => {
    expect(validatePolicyVersionLabel("1.4.3", ["1.4.2"]).ok).toBe(true);
    expect(validatePolicyVersionLabel("1.4.3-rc1", []).ok).toBe(true);
    expect(validatePolicyVersionLabel("", []).ok).toBe(false);
    expect(validatePolicyVersionLabel("next", []).ok).toBe(false);
    expect(validatePolicyVersionLabel("1.4", []).ok).toBe(false);
    expect(validatePolicyVersionLabel("1.4.2", ["1.4.2"]).ok).toBe(false);
  });
});

describe("the diff says what activation would actually do", () => {
  test("an absent section is reported as a REVERSION, not as no change", () => {
    const diff = diffPolicyConfig(VALID, { autoFlagThresholds: VALID.autoFlagThresholds });
    expect(diff.changed).toBe(true);
    const removed = diff.entries.filter((e) => e.kind === "removed").map((e) => e.path);
    expect(removed).toContain("rateLimits");
    expect(removed).toContain("autoQuarantineThresholds");
    const rateLimits = diff.entries.find((e) => e.path === "rateLimits");
    expect(rateLimits.note).toMatch(/reverts it to the compile-time default/);
  });

  test("an identical draft reports no change", () => {
    expect(diffPolicyConfig(VALID, structuredClone(VALID))).toEqual({ changed: false, entries: [] });
  });

  test("a changed value is reported with both sides", () => {
    const diff = diffPolicyConfig(VALID, { ...VALID, rateLimits: { ...VALID.rateLimits, postsPerHour: 12 } });
    const entry = diff.entries.find((e) => e.path === "rateLimits");
    expect(entry.kind).toBe("changed");
    expect(entry.before).toMatch(/"postsPerHour":30/);
    expect(entry.after).toMatch(/"postsPerHour":12/);
  });

  test("an empty draft against a tuned active policy reports every section removed", () => {
    const diff = diffPolicyConfig(VALID, {});
    expect(diff.entries.length).toBe(Object.keys(VALID).length);
    expect(diff.entries.every((e) => e.kind === "removed")).toBe(true);
  });
});

describe("the field spec is serialisable, so the editor can use the same authority", () => {
  test("it survives a JSON round trip unchanged", () => {
    expect(JSON.parse(JSON.stringify(POLICY_FIELD_SPEC))).toEqual(POLICY_FIELD_SPEC);
  });

  test("every section policyService reads has a spec entry", () => {
    for (const key of ["autoFlagThresholds", "autoQuarantineThresholds", "rateLimits", "textBlocklist", "autoRemovePatterns", "classifiers"]) {
      expect(POLICY_FIELD_SPEC[key], `${key} missing from the field spec`).toBeTruthy();
    }
  });
});
