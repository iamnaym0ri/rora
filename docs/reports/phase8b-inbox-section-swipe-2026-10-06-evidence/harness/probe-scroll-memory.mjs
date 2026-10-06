// Side check (not a swipe cause): is a section's scroll place kept when you
// go to a shorter section and back? All (8 rows) scrolled, tap Unread (3
// rows, landed), tap All again.
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "../cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const b = await launch(9370);
try {
  await b.send("Page.enable");
  await b.send("Page.navigate", { url: pathToFileURL(join(here, "dist", "fixed.html")).href });
  await b.sleep(1500);
  const tab = (i) => b.evaluate(`document.querySelectorAll('.main-inbox-tabs [role="tab"]')[${i}].click()`);
  const top = () => b.evaluate(`Math.round(document.querySelector('.main-inbox-list').scrollTop)`);
  await b.evaluate(`document.querySelector('.main-inbox-list').scrollTop = 200`);
  const before = await top();
  await tab(1);
  await b.sleep(300);
  await b.evaluate(`land("unread")`);
  await b.sleep(400);
  await tab(0);
  await b.sleep(600);
  console.log(JSON.stringify({ allBefore: before, allAfterReturn: await top(), rowsShown: await b.evaluate(`document.querySelectorAll('.main-inbox-row').length`) }));
} finally {
  b.close();
}
