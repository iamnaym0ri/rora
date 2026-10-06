// Why does the vertical swipe scroll further on one build? Same gesture on
// both, with the page's view of each touch event and the scroll over time.
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const builds = process.argv.slice(2).length ? process.argv.slice(2) : ["old", "fixed"];

for (const [index, name] of builds.entries()) {
  const b = await launch(9360 + index);
  try {
    await b.send("Page.enable");
    await b.send("Page.navigate", { url: pathToFileURL(join(here, "dist", `${name}.html`)).href });
    await b.sleep(1500);
    if (process.env.OTHERS) {
      const r0 = JSON.parse(await b.evaluate(`JSON.stringify(document.querySelector('.main-inbox-list').getBoundingClientRect())`));
      const mid = Math.round(r0.top + r0.height / 2);
      const drag = async (x1, y1, x2, y2, ms, steps = 10) => { await b.touch("touchStart", x1, y1); for (let i = 1; i <= steps; i += 1) { await b.sleep(Math.round(ms / steps)); await b.touch("touchMove", Math.round(x1 + (x2 - x1) * i / steps), Math.round(y1 + (y2 - y1) * i / steps)); } await b.touch("touchEnd"); await b.sleep(800); };
      await drag(Math.round(r0.left + r0.width * 0.2), mid, Math.round(r0.left + r0.width * 0.8), mid, 180);
      await drag(8, mid, Math.round(r0.width * 0.6), mid, 180);
      await drag(Math.round(r0.left + r0.width * 0.8), mid, Math.round(r0.left + r0.width * 0.8) - 80, mid, 700);
      console.log('others done', await b.evaluate("document.querySelector('.main-inbox-list').style.translate + '|' + document.querySelector('.main-inbox-list').scrollTop"));
    }
    await b.evaluate(`(() => {
      window.trace = [];
      const t0 = performance.now();
      for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
        window.addEventListener(type, (e) => trace.push({ type, at: Math.round(performance.now() - t0), ts: Math.round(e.timeStamp), cancelable: e.cancelable, y: Math.round(e.touches[0]?.clientY ?? -1) }), { capture: true, passive: true });
      }
      const list = document.querySelector('.main-inbox-list');
      list.addEventListener('scroll', () => trace.push({ type: 'scroll', at: Math.round(performance.now() - t0), top: Math.round(list.scrollTop) }), { passive: true });
      return true;
    })()`);
    const r = JSON.parse(await b.evaluate(`JSON.stringify(document.querySelector('.main-inbox-list').getBoundingClientRect())`));
    const x = Math.round(r.left + r.width / 2);
    const y1 = Math.round(r.top + r.height * 0.85);
    const y2 = Math.round(r.top + r.height * 0.2);
    const rtt = [];
    let t = Date.now();
    await b.touch("touchStart", x, y1);
    rtt.push(Date.now() - t);
    for (let step = 1; step <= 10; step += 1) {
      await b.sleep(30);
      t = Date.now();
      await b.touch("touchMove", x + 2 * step, Math.round(y1 + (y2 - y1) * step / 10));
      rtt.push(Date.now() - t);
    }
    t = Date.now();
    await b.touch("touchEnd");
    rtt.push(Date.now() - t);
    await b.sleep(1500);
    const trace = await b.evaluate("trace");
    console.log(`\n== ${name} == cdp round-trips ms: ${rtt.join(" ")}`);
    console.log(trace.filter((e) => e.type !== "scroll").map((e) => `${e.type}@${e.at}${e.cancelable ? "" : "(uncancelable)"} y${e.y}`).join(" | "));
    const scrolls = trace.filter((e) => e.type === "scroll");
    console.log(`scroll events ${scrolls.length}, first at ${scrolls[0]?.at}, last at ${scrolls.at(-1)?.at}, final top ${scrolls.at(-1)?.top}; tops: ${scrolls.map((e) => e.top).join(",")}`);
  } finally {
    b.close();
  }
}
