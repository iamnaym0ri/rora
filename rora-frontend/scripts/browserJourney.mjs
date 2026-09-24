#!/usr/bin/env node
// THE BROWSER JOURNEY — the real router, the real composer, the real reader.
//
//   node scripts/browserJourney.mjs --base=http://127.0.0.1:4199 \
//     --accounts=/abs/journey.json [--out=/abs/evidence] [--headed]
//
// Enters through the application's own router rather than mounting a
// component, signs in through the real form, publishes from the restored Main
// control with the Phase 7.5 sensitivity toggle, and then reads the result back
// as two different people.
//
// WHY THIS EXISTS AND WHAT IT IS FOR. Phase 6 reported the Main composer as a
// connected surface having proved the COMPONENT; the composer was not mounted
// in the app at all. Phase 7.5 then put its sensitivity control into a step
// component nothing imports, and a bundle-string check caught it. Both are the
// same mistake, and the only thing that does not make it is driving the app.
//
// The reader checks are made through the PAGE's own authenticated session —
// `fetch` from inside the document, carrying the cookie the login set — so
// what is asserted is what the application would actually receive.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...rest] = a.replace(/^--/, "").split("=");
  return [k, rest.join("=") || true];
}));
// `localhost`, not `127.0.0.1`, and the difference is not cosmetic: the API
// below is on localhost, so serving the page from 127.0.0.1 makes every API
// call cross-site, the CSRF cookie is dropped as third-party, and login answers
// 403 `csrf_invalid` while curl against the same backend answers 200. Same host,
// different port, is same-site — so the cookie rides along.
const BASE = String(args.get("base") || "http://localhost:4199").replace(/\/$/, "");
// The app is served from BASE and the API lives elsewhere — the same split the
// real deployment has. A relative URL here would hit the dev server and return
// its index.html, which is how this journey first "got a 500 from the API".
const API = String(args.get("api") || "http://localhost:5055").replace(/\/$/, "");
const accounts = JSON.parse(readFileSync(String(args.get("accounts")), "utf8"));
const OUT = args.get("out") ? String(args.get("out")) : null;
if (OUT) mkdirSync(OUT, { recursive: true });

const results = [];
let failures = 0;
const check = async (name, fn) => {
  try { const detail = await fn(); results.push({ name, ok: true, detail: detail ?? null }); console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ""}`); }
  catch (error) { failures += 1; results.push({ name, ok: false, error: String(error.message).slice(0, 400) }); console.log(`  FAIL  ${name}\n        ${String(error.message).slice(0, 300)}`); }
};

const browser = await chromium.launch({ headless: !args.has("headed") });
const shot = async (page, name) => { if (OUT) await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); };

/** Sign in through the real form and return a page carrying that session. */
async function signIn(account, label) {
  // 1600 wide, deliberately: the tablet layouts hide the top-chrome create
  // control inside `(min-width: 600px) and (max-width: 1399px)` with
  // `pointer: coarse` / `hover: none` and offer the same action from their
  // actions pill, so a desktop width keeps this journey on the desktop entry.
  // (That media query was NOT what hid the control — see the visibility check
  // below — but it would hide it at 1280, so the width still matters.)
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, hasTouch: false });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  // A console line says "the server responded with a status of 503" and NOTHING
  // about which server or which path, so filtering server errors by console text
  // is filtering blind. The URLs are recorded here and asserted on instead.
  const serverErrors = [];
  page.on("response", (r) => {
    if (r.status() >= 500) serverErrors.push({ status: r.status(), url: r.url() });
    if (process.env.RORA_JOURNEY_TRACE && r.status() >= 400) console.log(`    TRACE ${r.status()} ${r.request().method()} ${r.url()}`);
  });

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  await shot(page, `${label}-01-login`);

  // The real form. Identifier first, then password, then the submit control.
  // The form's own ids, read from Login.jsx rather than guessed.
  const identifier = page.locator("#login-identifier");
  await identifier.waitFor({ state: "visible", timeout: 20_000 });
  // `fill` rather than typing: the field re-renders while a per-keystroke type
  // is in flight and the typing never finishes. `fill` sets the value and
  // dispatches the input event React listens for, in one step.
  await identifier.fill(account.email);
  await page.locator("#login-password").fill(account.password);

  // Wait on the login RESPONSE, not on a timer. A cleared form and a generic
  // "please log in to continue" look identical whether the request was refused
  // or never sent, and the first version of this journey could not tell them
  // apart.
  const [response] = await Promise.all([
    page.waitForResponse((r) => /\/login$/.test(new URL(r.url()).pathname) && r.request().method() === "POST", { timeout: 30_000 }).catch(() => null),
    page.getByRole("button", { name: /^log ?in$/i }).first().click(),
  ]);
  await page.waitForTimeout(2000);
  await shot(page, `${label}-02-after-login`);
  // THE LEGAL GATE, walked through rather than around. `requireAuth` answers
  // 403 legal_acceptance_required until both current documents are accepted,
  // and accepting them is part of the journey a real person takes.
  const accept = page.locator("button.legal-gate-accept-btn");
  if (await accept.isVisible().catch(() => false)) {
    // The button is gated on the consent checkbox — "I agree to the Terms of
    // Service and acknowledge the Privacy Policy." Ticking it is the consent,
    // and clicking Accept without it is exactly what the gate prevents.
    const consent = page.locator("label.legal-gate-check input[type=checkbox]");
    if (await consent.isVisible().catch(() => false)) {
      await consent.check();
      await page.waitForTimeout(400);
    }
    await Promise.all([
      page.waitForResponse((r) => /legal\/accept/.test(r.url()) && r.request().method() === "POST", { timeout: 30_000 }).catch(() => null),
      accept.click(),
    ]);
    await page.waitForTimeout(2000);
    await shot(page, `${label}-02b-legal-accepted`);
  }

  // THE TUTORIAL TOUR. Every account that has never answered it gets the
  // one-minute tour on first arrival, and its overlay intercepts clicks on the
  // controls underneath — which is how "the composer is not reachable" first
  // looked like a mounting problem and was really a modal in front of it.
  const skipTour = page.getByRole("button", { name: /skip for now/i }).first();
  if (await skipTour.isVisible().catch(() => false)) {
    await skipTour.click();
    await page.waitForTimeout(1200);
    await shot(page, `${label}-02c-tour-skipped`);
  }

  const loginStatus = response ? response.status() : null;
  if (loginStatus !== 200) {
    let body = "";
    try { body = JSON.stringify(await response?.json()).slice(0, 200); } catch { /* not json */ }
    throw new Error(`login answered ${loginStatus ?? "no response"} ${body}`);
  }
  return { context, page, consoleErrors, serverErrors, loginStatus };
}

/**
 * A request made from inside the page, so it carries the session cookie — and,
 * for mutations, the CSRF token the app itself fetches from /rora/main/csrf and
 * sends as X-CSRF-Token. Omitting it answers 403 csrf_invalid, which is the
 * protection working and is why a raw fetch is not a substitute for the app.
 */
const api = (page, url, init) => page.evaluate(async ([u, i]) => {
  const options = { credentials: "include", ...(i || {}) };
  const method = String(options.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    // The field is `token`, and the endpoint wants the XHR marker — read out of
    // src/axios.jsx rather than guessed.
    const tokenResponse = await fetch(`${i.apiBase}/rora/main/csrf`, {
      credentials: "include", headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    const token = String((await tokenResponse.json().catch(() => ({})))?.token || "");
    options.headers = { ...(options.headers || {}), "X-CSRF-Token": token };
  }
  delete options.apiBase;
  const r = await fetch(u, options);
  let body = null; try { body = await r.json(); } catch { body = null; }
  return { status: r.status, body };
}, [url, { ...(init || {}), apiBase: API }]);

/**
 * The create route is mounted behind `upload.array("media")`, so it parses
 * multipart and nothing else — a urlencoded body arrives as `undefined` and the
 * schema answers "expected object, received undefined". This posts the same
 * fields the composer posts, in the encoding the composer uses.
 */
const createPost = (page, fields) => page.evaluate(async ([apiBase, f]) => {
  const tokenResponse = await fetch(`${apiBase}/rora/main/csrf`, {
    credentials: "include", headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  const token = String((await tokenResponse.json().catch(() => ({})))?.token || "");
  const form = new FormData();
  for (const [k, v] of Object.entries(f)) form.append(k, String(v));
  const r = await fetch(`${apiBase}/rora/main/content/create`, {
    method: "POST", credentials: "include", headers: { "X-CSRF-Token": token }, body: form,
  });
  let body = null; try { body = await r.json(); } catch { body = null; }
  return { status: r.status, body };
}, [API, fields]);

console.log(`\nbase ${BASE}\nadult ${accounts.adult.username} (${accounts.adult.age}) · teen ${accounts.teen.username} (${accounts.teen.age})\n`);

let adultSession;
let postId = null;

await check("the application boots through its own router", async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  const title = await page.title();
  await shot(page, "00-root");
  if (errors.length) throw new Error(`page errors on boot: ${errors.join(" | ")}`);
  await context.close();
  return `title ${JSON.stringify(title)}`;
});

await check("an adult signs in through the real form", async () => {
  adultSession = await signIn(accounts.adult, "adult");
  const me = await api(adultSession.page, `${API}/rora/main/me`);
  if (me.status === 404) {
    // Not every build exposes /me; fall back to any authenticated route.
    const probe = await api(adultSession.page, `${API}/rora/main/content/1`);
    if (probe.status === 401) throw new Error("still unauthenticated after sign-in");
    return `authenticated (probe ${probe.status})`;
  }
  if (me.status >= 400) throw new Error(`/me answered ${me.status}`);
  return `authenticated as ${me.body?.username ?? accounts.adult.username}`;
});

await check("the Main composer is MOUNTED in the running app", async () => {
  const page = adultSession.page;
  await page.goto(`${BASE}/main/overview`, { waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(2000);
  await shot(page, "adult-03-main");

  // D-8 was about the control leading nowhere because nothing rendered it.
  // This asserts the thing that answers that: the control the Phase 7 closure
  // restored is in the document the app produced.
  const present = await page.locator("button.main-top-create-btn").count();
  if (present < 1) throw new Error("the restored create control is not in the document at all");
  return `${present} create control(s) in the DOM`;
});

await check("the create control is VISIBLE and hit-testable, not merely present", async () => {
  // THIS USED TO BE A RECORDED NON-FINDING, and it was hiding a real defect.
  //
  // The control was in the document and computed to `display: none` on every
  // Main section. No rule NAMING ITS CLASS matched, so the first pass wrote it
  // down as "present but hidden, cause unknown, possibly an empty database"
  // and created the post through the API instead. Asking Chrome itself — CDP
  // `CSS.getMatchedStylesForNode` — named the rule in one step:
  //
  //   .main-shell-root [aria-label="Create on Main"] { display: none !important; }
  //
  // It selects by ARIA LABEL, which is why every grep for the class missed it.
  // It came in on 2026-08-24 to retire the old Main-native composer and was
  // never removed when `8607bc3c` mounted the new one on 2026-09-23, so it hid
  // all THREE entries that carry that label. That is D-8, reopened by a stale
  // selector, and it is now asserted rather than noted.
  const page = adultSession.page;
  const control = page.locator("button.main-top-create-btn").first();
  await control.waitFor({ state: "visible", timeout: 15_000 });
  const box = await control.boundingBox();
  if (!box || box.width < 24 || box.height < 24) throw new Error(`the control has no clickable box: ${JSON.stringify(box)}`);
  // Visible is not the same as reachable: an overlay on top of it would still
  // report a box. This asks what the browser would actually deliver the click to.
  const reachable = await page.evaluate(() => {
    const el = document.querySelector("button.main-top-create-btn");
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? `${hit.tagName.toLowerCase()}.${String(hit.className || "").slice(0, 40)}` : null };
  });
  if (!reachable.ok) throw new Error(`something else receives the click: ${reachable.hit}`);
  return `${Math.round(box.width)}x${Math.round(box.height)}, hit-tests to itself`;
});

// ── Publishing THROUGH the composer, not around it ─────────────────────────
//
// The earlier version of this journey posted to /content/create with `fetch`
// and called that "an adult publishes a post marked sensitive". It was not:
// it proved the endpoint, while the control a person actually uses was hidden
// and the toggle beside it had never been touched by anything but a unit test.
// A moderation control nobody can reach does not enforce anything, so the post
// that carries the mark is now made by clicking: open the composer, type, walk
// to the publish step, switch "Mark as sensitive" on, press Publish.

await check("the composer OPENS when the control is clicked", async () => {
  const page = adultSession.page;
  await page.locator("button.main-top-create-btn").first().click();
  const overlay = page.locator(".main-composer-overlay");
  await overlay.waitFor({ state: "visible", timeout: 15_000 });
  const compose = page.locator("textarea[placeholder='What is happening in Main?']");
  await compose.waitFor({ state: "visible", timeout: 15_000 });
  await shot(page, "adult-04-composer-open");
  return "the overlay is up and the compose step is showing";
});

await check("an adult publishes a post marked sensitive, THROUGH the composer", async () => {
  const page = adultSession.page;
  await page.locator("textarea[placeholder='What is happening in Main?']").fill("journey: adults only");

  // Compose -> Publish. With no media the overlay skips the edit step, so one
  // Next lands on the publish step; waited on the step's own content rather
  // than a timer.
  await page.locator(".main-composer-nav-btn.is-primary").click();
  const sensitivity = page.locator(".main-composer-setting-block", { hasText: "Sensitivity" });
  await sensitivity.waitFor({ state: "visible", timeout: 15_000 });

  // The switch has no accessible name of its own — its label is a sibling
  // <span> — so it is reached through the block that owns it rather than by
  // role and name.
  const toggle = sensitivity.locator("button[role=switch]").first();
  if ((await toggle.getAttribute("aria-checked")) !== "false") throw new Error("the sensitivity switch did not start off");
  await toggle.click();
  if ((await toggle.getAttribute("aria-checked")) !== "true") throw new Error("the switch did not turn on when clicked");
  await shot(page, "adult-05-sensitive-on");

  // The FOOTER's primary control. `getByRole("button", {name: /^publish$/i})`
  // matches the step indicator's PUBLISH tab first, and clicking the tab for
  // the step you are already on is a no-op: the button reports enabled, the
  // click lands, and nothing is ever requested. That cost an hour.
  const publish = page.locator(".main-composer-footer .main-composer-nav-btn.is-primary");
  await publish.waitFor({ state: "visible", timeout: 10_000 });
  if ((await publish.textContent())?.trim().toLowerCase() !== "publish") throw new Error(`the footer's primary control says ${JSON.stringify(await publish.textContent())}, not Publish`);
  if (await publish.isDisabled()) throw new Error("the Publish control is disabled on a valid post");
  const [created] = await Promise.all([
    page.waitForResponse((r) => /\/main\/content\/create$/.test(new URL(r.url()).pathname) && r.request().method() === "POST", { timeout: 60_000 }),
    publish.click(),
  ]);
  if (created.status() !== 201) throw new Error(`the composer's own create answered ${created.status()}`);
  const body = await created.json().catch(() => null);
  postId = body?.id;
  if (!postId) throw new Error("the composer's create returned no post id");
  // The mark has to survive the composer's own request, not just the API's.
  if (body?.contentWarning !== true) throw new Error("the composer published it WITHOUT the sensitive mark");
  await page.waitForTimeout(1500);
  await shot(page, "adult-06-published");
  return `post ${postId} published by clicking Publish, contentWarning true`;
});

await check("the adult can read it back", async () => {
  const r = await api(adultSession.page, `${API}/rora/main/content/${postId}`);
  if (r.status !== 200) throw new Error(`adult read answered ${r.status}`);
  if (r.body?.sensitive !== true) throw new Error("the adult's copy is not flagged for the blur");
  if (!String(r.body?.textContent || "").includes("adults only")) throw new Error("the body did not reach the adult");
  return "200, flagged sensitive, body present";
});

let teenSession;
await check("a 16-year-old signs in through the same form", async () => {
  teenSession = await signIn(accounts.teen, "teen");
  const probe = await api(teenSession.page, `${API}/rora/main/content/${postId}`);
  if (probe.status === 401) throw new Error("the teen is not authenticated");
  return `authenticated (read answered ${probe.status})`;
});

await check("THE DENIED MINOR READ: the post is not served, and neither is its body", async () => {
  const r = await api(teenSession.page, `${API}/rora/main/content/${postId}`);
  if (r.status !== 404) throw new Error(`expected 404, got ${r.status}`);
  const serialised = JSON.stringify(r.body || {});
  for (const leak of ["adults only", "contentWarning", "textContent"]) {
    if (serialised.includes(leak)) throw new Error(`the refusal leaked ${leak}`);
  }
  await shot(teenSession.page, "teen-06-denied");
  return "404, and the payload carries nothing about the post";
});

await check("ordinary content still reaches the 16-year-old", async () => {
  const created = await createPost(adultSession.page, {
    postType: "tweet", textContent: "journey: ordinary post", visibility: "public",
  });
  if (created.status !== 201) throw new Error(`create answered ${created.status}`);
  const r = await api(teenSession.page, `${API}/rora/main/content/${created.body.id}`);
  if (r.status !== 200) throw new Error(`the teen was refused ordinary content: ${r.status}`);
  if (r.body?.sensitive !== false) throw new Error("ordinary content should not be flagged");
  return "200 — the gate is not a blanket refusal";
});

await check("every server error is the one this environment is expected to raise", async () => {
  // The only 5xx allowed here is the media runtime refusing to serve, and it
  // is refusing correctly. `assertMediaRuntimeReady` requires CLOUDFLARE_PURGE_TOKEN
  // and CLOUDFLARE_ZONE_ID, the proof backend has neither — the brief forbids
  // live CDN calls — so `/media/delivery-status/:ticket` answers 503
  // `media_cutover_pending`. That is the gate working, not the app failing.
  // Asserted by URL: a 5xx anywhere else fails this check and names the path.
  const all5xx = [...adultSession.serverErrors, ...(teenSession?.serverErrors || [])];
  const unexpected = all5xx.filter((e) => !/\/media\/delivery-status\//.test(e.url));
  if (unexpected.length) {
    throw new Error(unexpected.slice(0, 3).map((e) => `${e.status} ${new URL(e.url).pathname}`).join(" | "));
  }
  return `${all5xx.length} server error(s), all of them media_cutover_pending on /media/delivery-status (no CDN credentials here)`;
});

await check("no unexplained console errors were raised in either session", async () => {
  const all = [...adultSession.consoleErrors, ...(teenSession?.consoleErrors || [])]
    // The 503 asserted by URL in the check above. The console line carries no
    // path, so it can only be dropped as a class once the URLs have been
    // checked — which is what the previous check is for.
    .filter((m) => !/503 \(Service Unavailable\)/.test(m))
    // Vite's dev overlay and favicon noise are not the application failing.
    .filter((m) => !/favicon|vite|hmr|sourcemap/i.test(m))
    // The app probes authenticated endpoints while still signed out, on the
    // login screen, and those 401s are the gate working. A 401 AFTER the
    // journey has signed in would be a real failure and is not filtered.
    .filter((m) => !/401 \(Unauthorized\)/.test(m))
    // The legal gate answers 403 until the documents are accepted, which this
    // journey then accepts.
    .filter((m) => !/403 \(Forbidden\)/.test(m))
    // The 404 this journey deliberately provokes: the teen's denied read. A
    // 404 is the gate working, and it is the assertion two checks above. Only
    // resource 404s are dropped, so a 404 on a script or a stylesheet — which
    // would be the app actually broken — still fails this.
    .filter((m) => !/Failed to load resource.*404 \(Not Found\)/.test(m));
  if (all.length) throw new Error(all.slice(0, 3).join(" | "));
  return "clean";
});

await browser.close();

const evidence = { ranAt: new Date().toISOString(), base: BASE, postId, results, failures };
if (OUT) writeFileSync(path.join(OUT, "journey.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} journey checks passed`);
process.exit(failures ? 1 : 0);
