// The behaviours that must not change, on both builds: a vertical swipe
// scrolls, a slow short drag settles back, an edge start is left alone, no wrap
// at the first section, a tab tap switches. Real touches (CDP), real overlay.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const results = {};

const order = process.argv.slice(2).length ? process.argv.slice(2) : ["old", "fixed"];
for (const [index, name] of order.entries()) {
  const b = await launch(9350 + index);
  const log = [];
  try {
    await b.send("Page.enable");
    await b.send("Page.navigate", { url: pathToFileURL(join(here, "dist", `${name}.html`)).href });
    await b.sleep(1500);
    const state = async () => JSON.parse(await b.evaluate(`JSON.stringify((() => {
      const list = document.querySelector('.main-inbox-list');
      const r = list.getBoundingClientRect();
      const tab = document.querySelector('.main-inbox-tabs [role="tab"][aria-selected="true"]');
      return { section: tab.textContent.replace(/\\d+$/, '').trim(), scrollTop: Math.round(list.scrollTop), translate: list.style.translate || '',
        rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } };
    })())`));
    const drag = async (x1, y1, x2, y2, ms, steps = 10) => {
      await b.touch("touchStart", x1, y1);
      for (let step = 1; step <= steps; step += 1) {
        await b.sleep(Math.round(ms / steps));
        await b.touch("touchMove", Math.round(x1 + (x2 - x1) * step / steps), Math.round(y1 + (y2 - y1) * step / steps));
      }
      await b.touch("touchEnd");
      await b.sleep(800);
      return state();
    };
    const s = await state();
    const { x, y, w, h } = s.rect;
    const mid = y + Math.round(h / 2);
    log.push(["start", s]);
    log.push(["swipe right at the first section (no wrap)", await drag(x + Math.round(w * 0.2), mid, x + Math.round(w * 0.8), mid, 180)]);
    log.push(["edge start x=8 swipe left (left to back gestures)", await drag(8, mid, Math.round(w * 0.6), mid, 180)]);
    log.push(["slow short drag left 80px in 700ms (settles back)", await drag(x + Math.round(w * 0.8), mid, x + Math.round(w * 0.8) - 80, mid, 700)]);
    log.push(["vertical swipe up (scrolls, same section)", await drag(x + Math.round(w / 2), y + Math.round(h * 0.85), x + Math.round(w / 2) + 20, y + Math.round(h * 0.2), 300)]);
    const tab = JSON.parse(await b.evaluate(`JSON.stringify((() => { const t = document.querySelectorAll('.main-inbox-tabs [role="tab"]')[2].getBoundingClientRect(); return { x: Math.round(t.left + t.width / 2), y: Math.round(t.top + t.height / 2) }; })())`));
    await b.touch("touchStart", tab.x, tab.y);
    await b.sleep(60);
    await b.touch("touchEnd");
    await b.sleep(600);
    log.push(["tap the Requests tab", await state()]);
  } finally {
    b.close();
  }
  results[name] = log;
}
writeFileSync(join(here, "probe-regress-result.json"), JSON.stringify(results, null, 1));
for (const [name, log] of Object.entries(results)) {
  console.log(`\n== ${name} tracker ==`);
  for (const [step, st] of log) console.log(`${step}: ${st.section} | scrollTop ${st.scrollTop} | translate "${st.translate}"`);
}
