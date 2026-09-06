// R0 browser verification — the frontend repairs, exercised in a real browser
// against the fixture harness. Every capture is FIXTURE.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

// Playwright lives in the portal's own node_modules. Node resolves a bare
// specifier from the IMPORTING FILE's directory, not the cwd, so this harness —
// which sits in the report packet rather than inside the app — resolves it
// explicitly instead of relying on where it was invoked from.
const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");


const BASE = "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r0-verify");
fs.mkdirSync(OUT, { recursive: true });
const out = {};

// Some risk levels require a reason before Execute enables. Supply one so the
// probe reaches the outcome rendering it exists to test.
const fillReasonIfRequired = async (page) => {
  const reason = page.locator('.ops-runner input[id^="reason-"]').first();
  if (await reason.count()) await reason.fill("R0 verification of the 409 outcome rendering");
  await page.waitForTimeout(150);
};

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(400);
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

  // ── F-01: the two detail screens render, with a resolved operator name ────
  {
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
    await installMock(page, { tier: "root" });

    for (const [name, route] of [["bug-report", "/bug-reports/bug-0000-4e2d-a88f"], ["feedback", "/feedback/fb-0000-4e2d-a88f"]]) {
      errors.length = 0;
      await go(page, route);
      out[`F01_${name}`] = await page.evaluate(() => {
        const main = document.querySelector(".portal-main__scroll");
        const assigned = Array.from(document.querySelectorAll(".detail-meta-grid__label"))
          .find((l) => /assigned/i.test(l.textContent));
        const value = assigned?.parentElement?.querySelector(".operator-label");
        return {
          rootChildCount: document.getElementById("root").childElementCount,
          visibleTextLength: main ? main.innerText.trim().length : 0,
          pageHeading: main?.querySelector("h1")?.textContent?.trim() || null,
          assignedRendersAs: value?.textContent?.trim() || null,
          assignedKind: value ? Array.from(value.classList).find((c) => c.startsWith("operator-label--")) : null,
        };
      });
      out[`F01_${name}`].pageErrors = [...errors];
      await page.screenshot({ path: path.join(OUT, `F01-${name}-detail-renders.png`) });
    }

    // An id the viewer cannot resolve must read as a short id with a copy path,
    // never as an object and never as a bare "Unknown".
    // The document request shares this URL with the API call, so the override
    // must let the navigation through or the page never loads at all.
    await page.route(`**/p/${TOKEN}/bug-reports/*`, (route) => {
      if (route.request().resourceType() === "document") return route.continue();
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          report: { id: "bug-x", title: "Unresolvable assignee", severity_level: "minor", category: "visual_glitch", status: "open", created_at: new Date().toISOString(), assigned_to: "00000000-dead-4bee-9999-000000000000", description: "d" },
          comments: [], events: [],
        }),
      });
    });
    await go(page, "/bug-reports/bug-x");
    out.F01_unresolvable = await page.evaluate(() => {
      const label = Array.from(document.querySelectorAll(".detail-meta-grid__label"))
        .find((l) => /assigned to/i.test(l.textContent));
      const el = label?.parentElement?.querySelector(".operator-label") || document.querySelector(".operator-label");
      return {
        text: el?.textContent?.trim() || null,
        kind: el ? Array.from(el.classList).find((c) => c.startsWith("operator-label--")) : null,
        hasCopyControl: !!document.querySelector(".operator-label__copy"),
        title: el?.getAttribute("title") || null,
      };
    });
    await page.screenshot({ path: path.join(OUT, "F01-unresolvable-operator.png") });
    await page.close();
  }

  // ── F-19: a failing report action must say so ────────────────────────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await page.route(`**/p/${TOKEN}/reports/*/resolve`, (route) => route.fulfill({
      status: 500, contentType: "application/json",
      body: JSON.stringify({ error: "moderation_subject_state is unreachable (SQLSTATE 08006)" }),
    }));
    await go(page, "/reports");
    await page.locator(".data-table tbody tr").first().getByRole("button", { name: /Action Taken/ }).click();
    await page.waitForTimeout(600);
    out.F19 = await page.evaluate(() => {
      const alert = document.querySelector('[role="alert"]');
      return {
        errorShown: !!alert,
        errorText: alert?.textContent?.trim().slice(0, 160) || null,
        rowStillPresent: document.querySelectorAll(".data-table tbody tr").length > 0,
        actionsReEnabled: !document.querySelector(".data-table tbody button[disabled]"),
      };
    });
    await page.screenshot({ path: path.join(OUT, "F19-report-action-failure-visible.png") });
    await page.close();
  }

  // ── F-20: a failing export must not look like a saved report ─────────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    const downloads = [];
    page.on("download", (d) => downloads.push(d.suggestedFilename()));
    await go(page, "/transparency");
    await page.getByRole("button", { name: /^Generate$/ }).click();
    await page.waitForTimeout(500);

    await page.route(`**/p/${TOKEN}/reports/transparency*`, (route) => route.fulfill({
      status: 403, contentType: "application/json", body: JSON.stringify({ error: "Forbidden" }),
    }));
    await page.getByRole("button", { name: /^Export JSON$/ }).click();
    await page.waitForTimeout(800);
    out.F20_failure = await page.evaluate(() => {
      const alert = document.querySelector('[role="alert"]');
      return { errorShown: !!alert, errorText: alert?.textContent?.trim().slice(0, 140) || null };
    });
    out.F20_failure.downloadsTriggered = downloads.length;
    await page.screenshot({ path: path.join(OUT, "F20-export-failure-no-download.png") });
    await page.close();
  }

  // ── F-11: a 409 carrying a run must show its lifecycle and effect ────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await page.route(`**/p/${TOKEN}/control-plane/operations/*/execute`, (route) => route.fulfill({
      status: 409, contentType: "application/json",
      body: JSON.stringify({
        error: "The run did not complete cleanly.",
        state: {
          lifecycleState: "failed_after_effect", effectState: "effect_possible",
          lifecycleText: "The operation failed after it had already begun changing things.",
          effectText: "Something may have changed and nobody has established what.",
        },
        evidence: { correlationId: "cor-409-abc123" },
        result: { partial: true },
      }),
    }));
    await go(page, "/operations");
    await page.locator("button", { hasText: "Open control" }).first().click();
    await page.waitForTimeout(300);
    await fillReasonIfRequired(page);
    await page.locator(".ops-runner").first().locator("button", { hasText: /^(Run|Execute)$/ }).click();
    await page.waitForTimeout(700);
    out.F11_conflictWithRun = await page.evaluate(() => {
      const t = document.body.innerText;
      return {
        showsLifecycle: /FAILED AFTER EFFECT/i.test(t),
        showsEffect: /EFFECT POSSIBLE/i.test(t),
        showsExplanation: /may have changed and nobody has established what/i.test(t),
        showsCorrelation: /cor-409-abc123/.test(t),
      };
    });
    await page.screenshot({ path: path.join(OUT, "F11-409-shows-real-outcome.png") });

    // A conflict with NO run must read differently.
    await page.route(`**/p/${TOKEN}/control-plane/operations/*/execute`, (route) => route.fulfill({
      status: 409, contentType: "application/json",
      body: JSON.stringify({ error: "Another run is already in flight for this scope." }),
    }));
    await go(page, "/operations");
    await page.locator("button", { hasText: "Open control" }).first().click();
    await page.waitForTimeout(300);
    await fillReasonIfRequired(page);
    await page.locator(".ops-runner").first().locator("button", { hasText: /^(Run|Execute)$/ }).click();
    await page.waitForTimeout(700);
    out.F11_conflictWithoutRun = await page.evaluate(() => {
      // Scoped to the runner. The page's own "Runs needing an operator" panel
      // legitimately shows lifecycle badges for pre-existing open runs, so a
      // whole-document scan would be a false positive.
      const runner = document.querySelector(".ops-runner");
      const t = runner ? runner.innerText : "";
      return {
        showsNoRunNotice: /recorded no run/i.test(t),
        runnerClaimsNoOutcome: !/LIFECYCLE|EFFECT/i.test(t),
      };
    });
    await page.screenshot({ path: path.join(OUT, "F11-409-no-run-distinct.png") });
    await page.close();
  }

  // ── F-24: the policy editor ──────────────────────────────────────────────
  {
    const page = await ctx.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/policy");
    await page.getByRole("button", { name: /Create new version/ }).click();
    await page.waitForTimeout(300);

    out.F24_emptyEditor = await page.evaluate(() => {
      const create = Array.from(document.querySelectorAll("button")).find((b) => /Create inactive version/.test(b.textContent));
      const area = document.querySelector(".form-panel textarea");
      return {
        createDisabled: create?.disabled ?? null,
        editorValue: area?.value ?? null,
        placeholderSaysItIsAPlaceholder: /placeholder|Clone active version/i.test(area?.placeholder || ""),
        cloneButtonPresent: !!Array.from(document.querySelectorAll("button")).find((b) => /Clone active version/.test(b.textContent)),
        duplicateJsonBlocks: document.querySelectorAll("pre.json-block").length,
      };
    });
    await page.screenshot({ path: path.join(OUT, "F24-empty-editor-refuses.png") });

    // Submitting an empty editor must be refused with an explanation.
    await page.getByRole("button", { name: /Create inactive version/ }).click({ force: true });
    await page.waitForTimeout(300);

    await page.getByRole("button", { name: /Clone active version/ }).click();
    await page.waitForTimeout(400);
    out.F24_afterClone = await page.evaluate(() => {
      const area = document.querySelector(".form-panel textarea");
      let parsed = null;
      try { parsed = JSON.parse(area.value); } catch { /* reported below */ }
      return {
        editorHasRealValue: Boolean(area?.value?.trim()),
        parsesAsObject: parsed !== null && typeof parsed === "object",
        sectionCount: parsed ? Object.keys(parsed).length : 0,
        diffShown: !!document.querySelector(".policy-diff"),
        identicalNotice: /identical to the active configuration/i.test(document.body.innerText),
      };
    });
    await page.screenshot({ path: path.join(OUT, "F24-cloned-editor.png") });

    // Delete a section: the diff must call it a REVERSION.
    await page.evaluate(() => {
      const area = document.querySelector(".form-panel textarea");
      const parsed = JSON.parse(area.value);
      delete parsed.rateLimits;
      parsed.autoFlagThresholds.reportCount = 4;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setter.call(area, JSON.stringify(parsed, null, 2));
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.locator('.form-panel input[placeholder="1.4.3"]').fill("9.9.9");
    await page.waitForTimeout(400);
    out.F24_diff = await page.evaluate(() => {
      const entries = Array.from(document.querySelectorAll(".policy-diff__entry")).map((el) => ({
        kind: Array.from(el.classList).find((c) => c.startsWith("policy-diff__entry--"))?.replace("policy-diff__entry--", ""),
        text: el.innerText.replace(/\s+/g, " ").slice(0, 110),
      }));
      return {
        diffShown: !!document.querySelector(".policy-diff"),
        entries,
        warnsAboutReversion: /reverts it to the compile-time default/i.test(document.body.innerText),
        createEnabled: !Array.from(document.querySelectorAll("button")).find((b) => /Create inactive version/.test(b.textContent))?.disabled,
      };
    });
    await page.screenshot({ path: path.join(OUT, "F24-diff-shows-reversion.png") });

    // An invalid draft must be refused with a field-level message.
    await page.evaluate(() => {
      const area = document.querySelector(".form-panel textarea");
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setter.call(area, JSON.stringify({ autoFlagThresholds: { confidenceScore: 9 }, nonsense: 1 }, null, 2));
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(400);
    out.F24_invalid = await page.evaluate(() => ({
      errorShown: !!document.querySelector('.form-panel [role="alert"]'),
      messages: Array.from(document.querySelectorAll(".policy-error-list li")).map((li) => li.innerText.replace(/\s+/g, " ")),
      createDisabled: Array.from(document.querySelectorAll("button")).find((b) => /Create inactive version/.test(b.textContent))?.disabled,
    }));
    await page.screenshot({ path: path.join(OUT, "F24-invalid-draft-refused.png") });
    await page.close();
  }

  fs.writeFileSync(path.join(OUT, "r0-verification.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})();
