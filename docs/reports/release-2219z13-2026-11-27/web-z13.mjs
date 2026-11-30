// Read-only (2.2.19z.13, #2870): the live legal pages in a real browser at phone width and on desktop. Is the served
// "Where Rora is available" countries notice on Terms r13 and Privacy r20 (the upcoming pair) with the owner's exact
// two sentences (PH/MY, then KE), and absent from the documents in force today? The armed documents' own t22/p19 sections share the title,
// so the check is on the sentence. Desktop shows one section at a time: the notice is opened from the sidebar
// (it sits right after the overview, so it is the first entry with that title). Saves screenshots.
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/rora-release-2219n/wt/rora-frontend/package.json');
const { chromium } = require('@playwright/test');
const TITLE = 'Where Rora is available';
const WORDING = 'Since 26 November 2026, new accounts can also be created from the Philippines, and from Malaysia by people aged 18 or older.';
const WORDING_KE = 'Since 27 November 2026, new accounts can also be created from Kenya by people aged 18 or older.';
const R13 = encodeURIComponent('terms:2026-11-24.r13:83469c3a9122a890'), R20 = encodeURIComponent('privacy:2026-11-24.r20:11fe6c6431bf82a6');
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' };
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const pages = [
  ['terms-r13-upcoming', `https://rorasocial.com/legal/upcoming?document=${R13}`, true],
  ['privacy-r20-upcoming', `https://rorasocial.com/legal/upcoming?document=${R20}`, true],
  ['terms-in-force', 'https://rorasocial.com/terms', false],
  ['privacy-in-force', 'https://rorasocial.com/privacy', false],
];
const out = [];
const browser = await chromium.launch();
for (const [form, opts] of [['phone-390', PHONE], ['desktop-1440', DESKTOP]]) {
  for (const [name, url, expected] of pages) {
    const ctx = await browser.newContext(opts); const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction((t) => document.body.innerText.includes(t), WORDING, { timeout: 8000 }).catch(() => {});
    let text = await page.evaluate(() => document.body.innerText);
    let opened = false;
    if (expected && !text.includes(WORDING)) {
      await page.getByText(TITLE, { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
      text = await page.evaluate(() => document.body.innerText); opened = true;
    }
    const shown = text.includes(WORDING);
    const shownKE = text.includes(WORDING_KE);
    const order = shown && shownKE ? text.indexOf(WORDING) < text.indexOf(WORDING_KE) : null;
    if (shown) await page.getByText(WORDING, { exact: true }).first().scrollIntoViewIfNeeded().catch(() => {});
    const entry = await page.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => /assets\/index-/.test(s)) || null);
    await page.screenshot({ path: `${form}-${name}.png` });
    out.push({ form, page: name, entry: entry && entry.split('/').pop(), expected, sentenceShown: shown, kenyaShown: shownKE, inOrder: order, openedFromSidebar: opened,
      titleCount: text.split(TITLE).length - 1, consentPrompt: /agree to the updated|Review and accept/i.test(text), ok: expected ? shown && shownKE && order === true : !shown && !shownKE });
    await ctx.close();
  }
}
await browser.close();
console.log(JSON.stringify(out));
