// Does Chromium keep sending a touch's later events to the element it began on
// after that element leaves the page, so they never reach its old ancestors?
// Shaped like the inbox: surface > list (touch-action: pan-y) > loading rows.
import { launch } from "./cdp.mjs";

const html = `<!doctype html><meta name="viewport" content="width=device-width">
<style>body{margin:0} #surface{height:600px} #list{touch-action:pan-y;overflow-y:auto;max-height:420px;padding:10px;display:flex;flex-direction:column;gap:8px}
.sk{height:72px;background:#ccc} .row{height:87px;background:#9c9}</style>
<div id="surface"><div id="list"><div id="skeleton">${'<div class="sk"></div>'.repeat(5)}</div></div></div>
<script>
  window.log = [];
  const surface = document.getElementById('surface');
  for (const t of ['touchstart','touchmove','touchend','touchcancel']) {
    surface.addEventListener(t, (e) => log.push('surface ' + t), { passive: t !== 'touchmove' });
    document.addEventListener(t, (e) => log.push('document ' + t), { passive: true });
  }
  window.watchOrigin = () => {
    const origin = document.elementFromPoint(300, 216);
    window.origin = origin;
    for (const t of ['touchmove','touchend','touchcancel']) origin.addEventListener(t, () => log.push('origin ' + t + (origin.isConnected ? '' : ' (detached)')), { passive: true });
    return origin.className;
  };
  // The section's rows land: the loading rows are replaced (as React does).
  window.land = () => {
    const rows = document.createElement('div');
    rows.innerHTML = '<div class="row"></div><div class="row"></div><div class="row"></div>';
    document.getElementById('skeleton').replaceWith(...rows.children);
    return true;
  };
</script>`;

const b = await launch(9333);
try {
  await b.send("Page.enable");
  await b.send("Page.navigate", { url: "data:text/html," + encodeURIComponent(html) });
  await b.sleep(400);
  console.log("origin under the finger:", await b.evaluate("watchOrigin()"));
  await b.touch("touchStart", 300, 216);
  await b.touch("touchMove", 285, 216);
  await b.touch("touchMove", 260, 216);
  console.log("rows land:", await b.evaluate("land()"));
  await b.touch("touchMove", 200, 216);
  await b.touch("touchMove", 120, 216);
  await b.touch("touchEnd");
  await b.sleep(100);
  console.log(JSON.stringify(await b.evaluate("log"), null, 1));
} finally {
  b.close();
}
