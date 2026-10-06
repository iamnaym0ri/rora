// Drives the real overlay in headless Chrome with real touch input (CDP
// Input.dispatchTouchEvent, Blink's own touch dispatch), old tracker vs fixed.
// The device test's swipe: 80 % -> 20 % of the list's width at its vertical
// middle, 10 moves over ~180 ms.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const results = {};

for (const [index, name] of ["old", "fixed"].entries()) {
  const b = await launch(9340 + index);
  const log = [];
  const errors = [];
  try {
    await b.send("Runtime.enable");
    await b.send("Page.enable");
    await b.send("Page.navigate", { url: pathToFileURL(join(here, "dist", `${name}.html`)).href });
    await b.sleep(1500);
    errors.push(...(await b.evaluate(`(window.__errors || []).slice()`) || []));
    const state = async () => JSON.parse(await b.evaluate(`JSON.stringify((() => {
      const list = document.querySelector('.main-inbox-list');
      const r = list?.getBoundingClientRect();
      const tab = document.querySelector('.main-inbox-tabs [role="tab"][aria-selected="true"]');
      return {
        section: tab ? tab.textContent.replace(/\\d+$/, '').trim() : null,
        loadingRows: Boolean(document.querySelector('.main-inbox-skeleton-list')),
        rows: document.querySelectorAll('.main-inbox-row').length,
        empty: Boolean(document.querySelector('.main-inbox-empty')),
        listTranslate: list?.style.translate || '',
        rect: r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null,
      };
    })())`));
    const swipe = async ({ landAt = null, filter = null, steps = 10, ms = 180 } = {}) => {
      const s = await state();
      const y = s.rect.y + Math.round(s.rect.h / 2);
      const x1 = s.rect.x + Math.round(s.rect.w * 0.8);
      const x2 = s.rect.x + Math.round(s.rect.w * 0.2);
      const under = await b.evaluate(`(document.elementFromPoint(${x1}, ${y})?.className || '') + ''`);
      let landed = null;
      await b.touch("touchStart", x1, y);
      if (landAt === 0) landed = await b.evaluate(`land(${JSON.stringify(filter)})`);
      for (let step = 1; step <= steps; step += 1) {
        await b.sleep(Math.round(ms / steps));
        await b.touch("touchMove", Math.round(x1 + (x2 - x1) * step / steps), y);
        if (landAt === step) landed = await b.evaluate(`land(${JSON.stringify(filter)})`);
      }
      await b.touch("touchEnd");
      await b.sleep(700);
      return { from: s.section, touchedFirst: under, landedDuringSwipe: landed, after: await state() };
    };

    log.push({ step: "open", state: await state() });
    log.push({ step: "swipe left on All (rows on screen)", ...(await swipe()) });
    log.push({ step: "swipe left on Unread while loading; its rows land after move 3", ...(await swipe({ landAt: 3, filter: "unread" })) });
    const now = await state();
    if (now.section === "Unread") log.push({ step: "the same swipe again, rows already on screen", ...(await swipe()) });
    log.push({ step: "Requests: rows land first, then swipe left", landed: await b.evaluate(`land("requests")`) });
    await b.sleep(300);
    log.push({ step: "swipe left on Requests (rows on screen)", ...(await swipe()) });
    log.push({ step: "swipe left on Content while loading; its answer (empty) lands right after touchstart", ...(await swipe({ landAt: 0, filter: "content" })) });
    const after = await state();
    if (after.section === "Content") log.push({ step: "the same swipe again, Content on screen", ...(await swipe()) });
    errors.push(...(await b.evaluate(`(window.__errors || []).slice()`) || []));
  } finally {
    b.close();
  }
  results[name] = { log, errors };
}

writeFileSync(join(here, "probe-result.json"), JSON.stringify(results, null, 1));
for (const [name, { log, errors }] of Object.entries(results)) {
  console.log(`\n== ${name} tracker ==`);
  for (const entry of log) {
    const a = entry.after || entry.state;
    console.log(`${entry.step}: ${entry.from ? entry.from + ' -> ' : ''}${a ? a.section : ''}${a ? ` | loadingRows ${a.loadingRows}, rows ${a.rows}, empty ${a.empty}, list translate "${a.listTranslate}"` : ''}${entry.touchedFirst !== undefined ? ` | finger first on .${String(entry.touchedFirst).split(' ')[0]}` : ''}${entry.landedDuringSwipe ? ' | landed mid-swipe' : ''}${entry.landed !== undefined ? ` | landed ${entry.landed}` : ''}`);
  }
  if (errors.length) console.log("page errors:", errors);
}
