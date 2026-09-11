// Read-only inventory for the Command Panel layout pass.
//
// This script deliberately opens a READ ONLY transaction. The browser sweep is
// kept separate from production mutation helpers so collecting evidence cannot
// change memberships, manifests, lifecycle state, or telemetry.

import "dotenv/config";
import pg from "pg";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const EVIDENCE_ROOT = resolve(__dirname, "../../docs/reports/panel-layout-pass-evidence");
const phaseArgument = process.argv.find((value) => value.startsWith("--phase="));
const EVIDENCE_PHASE = String(phaseArgument?.split("=")[1] || "before").trim().toLowerCase();
const ANONYMOUS_VISITORS = process.argv.includes("--anonymous-visitors");
function optionValue(name) {
  return String(process.argv.find((value) => value.startsWith(`--${name}=`))?.split("=")[1] || "").trim().toLowerCase();
}
const RECIPE_FILTER = optionValue("recipe");
const RELATION_FILTER = optionValue("relation");
const VIEWPORT_FILTER = optionValue("viewport");
if (!/^[a-z0-9_-]+$/.test(EVIDENCE_PHASE)) throw new Error("--phase must contain only letters, numbers, underscores or hyphens");
const VIEWPORTS = Object.freeze([
  Object.freeze({ key: "desktop", width: 1440, height: 900 }),
  Object.freeze({ key: "tablet", width: 1024, height: 768 }),
  Object.freeze({ key: "phone", width: 390, height: 844 }),
]);
if (RELATION_FILTER && !["owner", "member", "visitor"].includes(RELATION_FILTER)) {
  throw new Error("--relation must be owner, member, or visitor");
}
if (VIEWPORT_FILTER && !VIEWPORTS.some((viewport) => viewport.key === VIEWPORT_FILTER)) {
  throw new Error("--viewport must be desktop, tablet, or phone");
}
const ACTIVE_VIEWPORTS = VIEWPORT_FILTER
  ? VIEWPORTS.filter((viewport) => viewport.key === VIEWPORT_FILTER)
  : VIEWPORTS;

const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

function commandPanelCapabilities(payload) {
  return payload?.manifest?.runtime?.commandPanel?.capabilities
    || payload?.runtime?.commandPanel?.capabilities
    || {};
}

function relationFor(row, actorUserId) {
  if (Number(row.owner_user_id) === Number(actorUserId)) return "owner";
  if (String(row.membership_status || "").toLowerCase() === "active") return row.membership_role || "member";
  return "visitor";
}

function selectBrowserSamples(verses, { anonymousVisitors = false } = {}) {
  const recipes = [...new Set(verses.map((row) => row.recipeKey).filter(Boolean))]
    .filter((recipeKey) => !RECIPE_FILTER || recipeKey === RECIPE_FILTER)
    .sort();
  const samples = [];
  if (anonymousVisitors) {
    for (const recipeKey of recipes) {
      const sample = verses.find((row) => row.recipeKey === recipeKey && row.visibility === "public")
        || verses.find((row) => row.recipeKey === recipeKey && row.visibility === "unlisted")
        || null;
      if (sample) samples.push({ ...sample, relation: "visitor" });
    }
    return samples;
  }
  for (const recipeKey of recipes) {
    for (const relation of ["owner", "member", "visitor"].filter(
      (value) => !RELATION_FILTER || value === RELATION_FILTER,
    )) {
      const candidates = verses.filter((row) => row.recipeKey === recipeKey && row.relation === relation);
      const sample = candidates.find((row) => row.visibility === "public")
        || candidates.find((row) => row.visibility === "unlisted")
        || candidates[0]
        || null;
      if (sample) samples.push({ ...sample, relation });
    }
  }
  return samples;
}

async function login(page, baseUrl) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByLabel(/Email or Username/i).fill(process.env.AUTH_ACCOUNT_USERNAME);
  await page.getByLabel(/^Password$/i).fill(process.env.AUTH_ACCOUNT_PASSWORD);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 }),
    page.getByRole("button", { name: /^Log in$/i }).click(),
  ]);
}

async function readPanelState(page, sample, viewport) {
  const launcher = page.locator('[data-role="verse-command-launcher"]');
  const panel = page.locator('[data-role="command-panel"]').first();
  const result = {
    recipeKey: sample.recipeKey,
    relation: sample.relation,
    verseId: sample.verseId,
    slug: sample.slug,
    visibility: sample.visibility,
    viewport,
    url: page.url(),
    launcherVisible: false,
    launcherLabel: null,
    panelVisible: false,
    tier: null,
    exitVisible: false,
    sections: [],
    screenshots: [],
    overflow: [],
    errors: [],
  };

  try {
    // A public visitor can have a panel; an invite-only visitor correctly has
    // no in-Verse launcher because the route itself is not enterable. Keep that
    // boundary wait short, but allow authenticated routes to finish their live
    // manifest/bootstrap requests before calling a real panel a false negative.
    const launcherTimeout = sample.relation === "visitor" ? 7_500 : 30_000;
    await launcher.waitFor({ state: "visible", timeout: launcherTimeout });
    result.launcherVisible = true;
    result.launcherLabel = await launcher.getAttribute("aria-label");
    // The floating launcher is animated by several recipe shells and never
    // becomes Playwright's definition of "stable". It is visibly clickable;
    // forcing this one audited click avoids a 30-second false failure.
    await launcher.click({ force: true });
    await panel.waitFor({ state: "visible", timeout: 15_000 });
    result.panelVisible = true;
    result.tier = await panel.getAttribute("data-tier");
    result.exitVisible = await page.locator('[data-role="command-panel-exit-verse"]').isVisible();
  } catch (error) {
    if (sample.relation === "visitor") {
      result.accessBoundary = "no-self-verse-launcher";
    } else {
      result.errors.push(`panel_open:${error?.message || error}`);
    }
    const screenshotName = [
      EVIDENCE_PHASE,
      sample.recipeKey,
      sample.relation,
      viewport.key,
      "no-panel",
    ].join("-") + ".png";
    const screenshotPath = resolve(EVIDENCE_ROOT, EVIDENCE_PHASE, screenshotName);
    await page.screenshot({ path: screenshotPath, fullPage: false });
    result.screenshots.push(screenshotPath);
    return result;
  }

  // Screenshot evidence needs the settled rail state. Headless Chromium can
  // leave the previous 120 ms border transition visually/computationally
  // suspended between captures even after the target is data-active=true.
  // Removing only that transition yields the same steady state a user sees.
  await page.addStyleTag({
    content: '.v-command-panel-section-btn { transition: none !important; }',
  });

  const sectionButtons = page.locator('[data-role="command-panel-section-button"]');
  const sectionCount = await sectionButtons.count();
  for (let index = 0; index < sectionCount; index += 1) {
    const button = sectionButtons.nth(index);
    const key = await button.getAttribute("data-section") || `section-${index}`;
    const label = String(await button.textContent() || "").trim().replace(/\s+/g, " ");
    // DOM activation avoids Playwright scrolling the document merely to click
    // a lower rail item. That scroll was cropping later-section screenshots.
    await button.evaluate((element) => element.click());

    // Content and the active rail class are driven by the same state, but the
    // rail's 120 ms colour/border transition can still be mid-flight after the
    // content swaps. Prove the keyed state first, then bring a horizontal phone
    // tab into view before capturing the settled frame.
    await page.waitForFunction((sectionKey) => {
      const content = document.querySelector('[data-role="command-panel-section-content"]');
      const active = document.querySelector(
        `[data-role="command-panel-section-button"][data-section="${CSS.escape(sectionKey)}"]`,
      );
      return content?.getAttribute("data-section") === sectionKey
        && active?.getAttribute("data-active") === "true";
    }, key, { timeout: 5_000, polling: 50 });
    await button.evaluate((element) => {
      element.scrollIntoView({ block: "nearest", inline: "center" });
    });

    const content = page.locator('[data-role="command-panel-section-content"]');
    try {
      await page.waitForFunction(() => {
        const element = document.querySelector('[data-role="command-panel-section-content"]');
        if (!element) return false;
        const pending = [...element.querySelectorAll("*")].some((node) => (
          node.children.length === 0
          && /^Loading\b.*(?:…|\.{3})$/i.test(String(node.textContent || "").trim())
        ));
        return !pending;
      }, null, { timeout: 60_000, polling: 200 });
    } catch {
      // A bounded wait keeps an unavailable endpoint from stalling the sweep;
      // the captured text still records that unresolved state truthfully.
    }
    await page.mouse.move(viewport.width - 2, viewport.height - 2);
    await page.waitForTimeout(200);
    await page.evaluate(() => window.scrollTo(0, 0));
    await content.evaluate((element) => { element.scrollTop = 0; });
    const text = String(await content.textContent() || "").trim().replace(/\s+/g, " ");
    const geometry = await content.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    const navigation = await page.locator('[data-role="command-panel-section-nav"]').evaluate((element) => {
      const buttons = [...element.querySelectorAll('[data-role="command-panel-section-button"]')]
        .map((node) => {
          const style = getComputedStyle(node);
          return ({
            key: node.getAttribute("data-section"),
            active: node.getAttribute("data-active") === "true",
            focused: node.matches(":focus"),
            hovered: node.matches(":hover"),
            borderLeftWidth: style.borderLeftWidth,
            borderLeftColor: style.borderLeftColor,
            borderBottomWidth: style.borderBottomWidth,
            borderBottomColor: style.borderBottomColor,
          });
        });
      return {
        scrollLeft: element.scrollLeft,
        highlighted: buttons.filter((button) => button.active || button.focused || button.hovered
          || (button.borderLeftWidth !== "0px" && button.borderLeftColor !== "rgba(0, 0, 0, 0)")
          || (button.borderBottomWidth !== "0px" && button.borderBottomColor !== "rgba(0, 0, 0, 0)")),
      };
    });
    const screenshotName = [
      EVIDENCE_PHASE,
      sample.recipeKey,
      sample.relation,
      viewport.key,
      key,
    ].join("-") + ".png";
    const screenshotPath = resolve(EVIDENCE_ROOT, EVIDENCE_PHASE, screenshotName);
    await page.screenshot({ path: screenshotPath, fullPage: false });
    result.screenshots.push(screenshotPath);
    const diagnostics = await content.evaluate((element) => {
      const visible = (node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
      };
      const smallText = [...element.querySelectorAll("*")]
        .filter((node) => visible(node) && [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim()))
        .map((node) => ({
          tag: node.tagName.toLowerCase(),
          role: node.getAttribute("data-role"),
          className: typeof node.className === "string" ? node.className.slice(0, 160) : "",
          text: String(node.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120),
          fontSizePx: Number.parseFloat(getComputedStyle(node).fontSize),
        }))
        .filter((row) => Number.isFinite(row.fontSizePx) && row.fontSizePx < 12)
        .slice(0, 40);
      const overflowing = [...element.querySelectorAll("*")]
        .filter((node) => visible(node) && node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX === "visible")
        .map((node) => ({
          tag: node.tagName.toLowerCase(),
          role: node.getAttribute("data-role"),
          className: typeof node.className === "string" ? node.className.slice(0, 160) : "",
          clientWidth: node.clientWidth,
          scrollWidth: node.scrollWidth,
        }))
        .slice(0, 40);
      return {
        smallText,
        overflowing,
        unresolvedLoading: [...element.querySelectorAll("*")].some((node) => (
          visible(node)
          && node.children.length === 0
          && /^Loading\b.*(?:…|\.{3})$/i.test(String(node.textContent || "").trim())
        )),
        permissionCopy: /this actor cannot read|permission denied|not authorized|you (?:are not|aren't) permitted/i.test(element.textContent || ""),
        retryCount: element.querySelectorAll('[data-role*="retry"], button').length,
        controlRows: element.querySelectorAll('[data-role="control-surface"], .v-command-panel-control-command').length,
        lifecycleControls: element.querySelectorAll('[data-role="command-panel-verse-lifecycle"]').length,
        serviceSections: [...element.querySelectorAll('[data-role="command-panel-services"]')].map((node) => node.getAttribute("data-panel-section")),
      };
    });
    result.sections.push({ key, label, text: text.slice(0, 4_000), geometry, navigation, diagnostics });
    if (geometry.scrollWidth > geometry.clientWidth + 1) {
      result.overflow.push({ section: key, axis: "horizontal", ...geometry });
    }
    for (const overflow of diagnostics.overflowing) {
      result.overflow.push({ section: key, axis: "descendant-horizontal", ...overflow });
    }
  }

  return result;
}

async function captureBrowserEvidence(verses) {
  const { chromium } = require(resolve(__dirname, "../../rora-frontend/node_modules/@playwright/test"));
  const baseUrl = String(process.env.PANEL_AUDIT_FRONTEND_URL || "https://rorasocial.com").replace(/\/$/, "");
  const samples = selectBrowserSamples(verses, { anonymousVisitors: ANONYMOUS_VISITORS });
  const evidence = [];
  let storageState;

  await mkdir(resolve(EVIDENCE_ROOT, EVIDENCE_PHASE), { recursive: true });
  const outputPath = resolve(EVIDENCE_ROOT, `${EVIDENCE_PHASE}-sweep.json`);
  const persist = () => writeFile(outputPath, `${JSON.stringify({
    baseUrl,
    capturedAt: new Date().toISOString(),
    complete: false,
    evidence,
  }, null, 2)}\n`);
  if (!ANONYMOUS_VISITORS) {
    // Authenticate once and keep the state in memory. Reusing it avoids
    // rate-limiting the live login route during multi-viewport evidence
    // sweeps. A short-lived browser per sample then prevents one renderer
    // crash from invalidating the rest of a long evidence pass.
    const loginBrowser = await chromium.launch({ headless: true });
    try {
      const loginContext = await loginBrowser.newContext({ viewport: VIEWPORTS[0] });
      const loginPage = await loginContext.newPage();
      await login(loginPage, baseUrl);
      storageState = await loginContext.storageState();
      await loginContext.close();
    } finally {
      await loginBrowser.close().catch(() => {});
    }
  }
  for (const viewport of ACTIVE_VIEWPORTS) {
    for (const sample of samples) {
      let sampleBrowser = null;
      let context = null;
      let page = null;
      try {
        sampleBrowser = await chromium.launch({ headless: true });
        context = await sampleBrowser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          ...(storageState ? { storageState } : {}),
        });
        page = await context.newPage();
        await page.goto(`${baseUrl}/verse/${encodeURIComponent(sample.slug)}`, {
          waitUntil: "domcontentloaded",
          timeout: 60_000,
        });
        await page.waitForTimeout(1_000);
        evidence.push(await readPanelState(page, sample, viewport));
        await persist();
      } catch (error) {
        let url = `${baseUrl}/verse/${encodeURIComponent(sample.slug)}`;
        try { url = page?.url() || url; } catch { /* renderer already closed */ }
        evidence.push({
          recipeKey: sample.recipeKey,
          relation: sample.relation,
          verseId: sample.verseId,
          slug: sample.slug,
          viewport,
          url,
          errors: [`navigation:${error?.message || error}`],
        });
        await persist();
      } finally {
        if (context) await context.close().catch(() => {});
        if (sampleBrowser) await sampleBrowser.close().catch(() => {});
      }
    }
  }

  await writeFile(outputPath, `${JSON.stringify({
    baseUrl,
    capturedAt: new Date().toISOString(),
    complete: true,
    evidence,
  }, null, 2)}\n`);
  return {
    outputPath,
    evidenceCount: evidence.length,
    sampleCount: samples.length,
    audience: ANONYMOUS_VISITORS ? "anonymous-visitor" : "authenticated",
  };
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  if (!process.env.AUTH_ACCOUNT_USERNAME) throw new Error("AUTH_ACCOUNT_USERNAME is required");

  await db.connect();
  await db.query("begin transaction read only");
  try {
    const actorResult = await db.query(
      "select id from public.rora where lower(username) = lower($1) limit 1",
      [process.env.AUTH_ACCOUNT_USERNAME],
    );
    const actorUserId = Number(actorResult.rows[0]?.id);
    if (!Number.isFinite(actorUserId)) throw new Error("Audit account was not found");

    const result = await db.query(
      `select
         v.verse_id,
         v.slug,
         v.owner_user_id,
         v.visibility,
         v.status,
         v.compiled_payload,
         m.role as membership_role,
         m.status as membership_status,
         i.recipe_key,
         i.archetype_key,
         i.updated_at as recipe_updated_at
       from public.verses v
       left join public.verse_memberships m
         on m.verse_id = v.verse_id and m.user_id = $1
       left join lateral (
         select x.recipe_key, x.archetype_key, x.updated_at
         from public.verse_recipe_instances x
         where x.verse_id = v.verse_id and x.status = 'active'
         order by x.updated_at desc
         limit 1
       ) i on true
       where v.status = 'active'
       order by i.recipe_key nulls last, v.verse_id`,
      [actorUserId],
    );

    const verses = result.rows.map((row) => {
      const capabilities = commandPanelCapabilities(row.compiled_payload);
      const controls = Array.isArray(capabilities.operationalControls)
        ? capabilities.operationalControls
        : [];
      const sections = Array.isArray(capabilities.sections) ? capabilities.sections : [];
      return {
        verseId: Number(row.verse_id),
        slug: row.slug,
        recipeKey: row.recipe_key,
        archetypeKey: row.archetype_key,
        relation: relationFor(row, actorUserId),
        membershipRole: row.membership_role,
        visibility: row.visibility,
        operationalControlGroups: controls.length,
        operationalCommandIds: controls.reduce(
          (count, control) => count + (Array.isArray(control?.commandIds) ? control.commandIds.length : 0),
          0,
        ),
        sections: sections.map((section) => ({
          key: section?.key || null,
          supply: section?.supply || null,
          status: section?.status || null,
        })),
      };
    });

    const recipes = [...new Set(verses.map((row) => row.recipeKey).filter(Boolean))].sort();
    const matrix = Object.fromEntries(recipes.map((recipeKey) => [
      recipeKey,
      Object.fromEntries(["owner", "member", "visitor"].map((relation) => {
        const matches = verses.filter((row) => row.recipeKey === recipeKey && row.relation === relation);
        return [relation, {
          count: matches.length,
          sample: matches.find((row) => relation !== "visitor" || row.visibility === "public") || matches[0] || null,
        }];
      })),
    ]));

    const summary = {
      actorUserId,
      capturedAt: new Date().toISOString(),
      recipeCount: recipes.length,
      activeVerseCount: verses.length,
      relationCounts: Object.fromEntries(["owner", "member", "visitor"].map((relation) => [
        relation,
        verses.filter((row) => row.relation === relation).length,
      ])),
      manifestsWithOperationalControls: verses.filter((row) => row.operationalControlGroups > 0).length,
      matrix,
    };

    if (process.argv.includes("--browser")) {
      summary.browser = await captureBrowserEvidence(verses);
    }

    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } finally {
    await db.query("rollback");
    await db.end();
  }
}

main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});
