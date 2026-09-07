// The public bug-report intake.
//
// The defect these were written against: none of the categories the report
// form offered could EVER classify as critical. A person locked out of their
// account, or whose posts had vanished, filed a "moderate" ticket unless they
// happened to type a word from LEVEL_1_KEYWORDS.

import { describe, expect, test } from "vitest";
import {
  ALL_BUG_CATEGORIES,
  LEVEL_1_CATEGORIES,
  LEVEL_2_CATEGORIES,
} from "../moderationArch/shared/contracts.js";
import { bugReportSchema } from "../roraArch/schemas/bugReportSchema.js";

// The vocabulary the form offers, mirrored from
// rora-frontend/src/main/support/supportConfig.js.
const MAIN_CATEGORIES = [
  "authentication_issue", "data_integrity", "feature_broken", "content_display_error",
  "notification_failure", "search_failure", "visual_glitch", "performance_minor", "edge_case",
];
const VERSE_CATEGORIES = [
  "feature_broken", "verse_behavior", "data_integrity", "content_display_error",
  "notification_failure", "search_failure", "visual_glitch", "performance_minor", "edge_case",
];

describe("the categories the form offers", () => {
  test("every one is a category the backend actually declares", () => {
    // A category the backend does not know is not rejected — it simply falls
    // through `classifySeverity` to "minor", so a typo would silently
    // downgrade every report using it.
    for (const category of new Set([...MAIN_CATEGORIES, ...VERSE_CATEGORIES])) {
      expect(ALL_BUG_CATEGORIES, category).toContain(category);
    }
  });

  test("a locked-out user CAN now file a critical report", () => {
    expect(LEVEL_1_CATEGORIES.has("authentication_issue")).toBe(true);
    expect(MAIN_CATEGORIES).toContain("authentication_issue");
  });

  test("a user whose data vanished CAN now file a critical report", () => {
    expect(LEVEL_1_CATEGORIES.has("data_integrity")).toBe(true);
    expect(MAIN_CATEGORIES).toContain("data_integrity");
    expect(VERSE_CATEGORIES).toContain("data_integrity");
  });

  test("the form spans all three severities rather than only the lower two", () => {
    const level = (c) => (LEVEL_1_CATEGORIES.has(c) ? 1 : LEVEL_2_CATEGORIES.has(c) ? 2 : 3);
    const covered = new Set(MAIN_CATEGORIES.map(level));
    expect([...covered].sort()).toEqual([1, 2, 3]);
  });

  test("signing in is not offered inside a verse, where you already are", () => {
    expect(VERSE_CATEGORIES).not.toContain("authentication_issue");
  });

  test("the verse list offers the verse-specific category and the main list does not", () => {
    expect(VERSE_CATEGORIES).toContain("verse_behavior");
    expect(MAIN_CATEGORIES).not.toContain("verse_behavior");
  });
});

describe("the intake schema", () => {
  const valid = {
    title: "Something doesn't work in Rora Main · Feed",
    description: "The like button did nothing.",
    category: "feature_broken",
  };

  test("accepts a minimal report", () => {
    expect(bugReportSchema.safeParse(valid).success).toBe(true);
  });

  test("accepts the structured triage fields", () => {
    const parsed = bugReportSchema.safeParse({
      ...valid,
      impact: "blocked",
      frequency: "always",
      client_context: {
        route: "/main/feed", viewport: "1440x900", pointer: "mouse",
        browser: "Chrome 141", platform: "macOS", language: "en-GB",
        timeZone: "Europe/London", capturedAt: new Date().toISOString(),
      },
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data.impact).toBe("blocked");
    expect(parsed.data.client_context.route).toBe("/main/feed");
  });

  test("refuses an impact or frequency outside the closed vocabulary", () => {
    expect(bugReportSchema.safeParse({ ...valid, impact: "catastrophic" }).success).toBe(false);
    expect(bugReportSchema.safeParse({ ...valid, frequency: "hourly" }).success).toBe(false);
  });

  test("REFUSES an unknown key in the client context", () => {
    // `.strict()` matters: this object reaches storage, and a browser is not a
    // trust boundary. Without it, anything a caller invented would be kept.
    const parsed = bugReportSchema.safeParse({
      ...valid,
      client_context: { route: "/main/feed", sessionToken: "should-not-be-here" },
    });
    expect(parsed.success).toBe(false);
  });

  test("length-caps every context field, because the client is not trusted", () => {
    const parsed = bugReportSchema.safeParse({
      ...valid,
      client_context: { route: "/x".repeat(200) },
    });
    expect(parsed.success).toBe(false);
  });

  test("the context is optional — a report without it is still valid", () => {
    expect(bugReportSchema.safeParse({ ...valid, client_context: undefined }).success).toBe(true);
  });
});
