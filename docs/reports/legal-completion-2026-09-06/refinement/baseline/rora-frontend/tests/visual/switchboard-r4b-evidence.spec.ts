import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Phase 4A-R4B §16D — natural-scale composer visual evidence against the
// deterministic §15 fixture harness (FIXTURE_ONLY; no network/auth). Captures
// the required scene set at the reference width plus responsive parity across
// all seven required widths.

const EVIDENCE_DIR = path.resolve(process.cwd(), "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-r4b-evidence");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const VP: Record<string, { w: number; h: number }> = {
  "1440": { w: 1440, h: 900 },
  "1280": { w: 1280, h: 860 },
  "1024": { w: 1024, h: 800 },
  "768": { w: 768, h: 900 },
  "390": { w: 390, h: 780 },
  "320": { w: 320, h: 720 },
  "zoom_200": { w: 640, h: 820 },
};

async function shot(page: Page, scene: string, vp: string, name: string) {
  const v = VP[vp];
  await page.setViewportSize({ width: v.w, height: v.h });
  await page.goto(`/switchboard-composer-harness.html?scene=${scene}&vp=${vp}&chrome=0`);
  await page.locator("#sbw-frame").waitFor({ state: "visible" });
  await page.waitForTimeout(120);
  // page body must never scroll horizontally
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.locator("#sbw-frame").screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
}

// Required scene set at the 1440 reference width.
const REFERENCE: Array<[string, string]> = [
  ["02_text_draft_ready", "text-draft"],
  ["10_dispatch_unconfirmed", "submitting"],
  ["11_accepted_created_reconciling", "created-reconciling"],
  ["12_accepted_replayed_reconciling", "replayed"],
  ["13_settled", "settled"],
  ["15_ambiguous_delivery", "ambiguous-retry"],
  ["18_offline_before_dispatch", "offline-before"],
  ["19_disconnect_after_dispatch", "disconnect-after"],
  ["05_uploading_real_progress", "attachment-upload"],
  ["06_verifying_indeterminate", "attachment-verifying"],
  ["03_attachment_only_ready", "attachment-ready"],
  ["07_local_type_rejection", "attachment-rejection"],
  ["09_staging_retryable_failure", "attachment-retryable-failure"],
  ["23_canonical_message_with_attachment", "committed-attachment"],
  ["24_attachment_access_states", "attachment-access-states"],
  ["22_posting_disabled", "posting-disabled"],
  ["27_dense_wall_active_composer", "dense-conversation"],
  ["30_presentation_unavailable_no_sender", "presentation-unavailable"],
];

test.describe("R4B composer natural-scale evidence", () => {
  for (const [scene, name] of REFERENCE) {
    test(`ref 1440 · ${name}`, async ({ page }) => {
      await shot(page, scene, "1440", `1440-${name}`);
    });
  }

  // Responsive parity — text draft + committed attachment across all widths.
  for (const vp of Object.keys(VP)) {
    test(`responsive ${vp} · text-draft`, async ({ page }) => {
      await shot(page, "02_text_draft_ready", vp, `${vp}-text-draft`);
    });
    test(`responsive ${vp} · committed-attachment`, async ({ page }) => {
      await shot(page, "23_canonical_message_with_attachment", vp, `${vp}-committed-attachment`);
    });
  }

  // Long filename / error wrapping on phone + small phone (§12).
  test("phone 390 · long filename/error", async ({ page }) => {
    await shot(page, "28_long_content_wrapping", "390", "390-long-content");
  });
  test("small phone 320 · long filename/error", async ({ page }) => {
    await shot(page, "28_long_content_wrapping", "320", "320-long-content");
  });
});
