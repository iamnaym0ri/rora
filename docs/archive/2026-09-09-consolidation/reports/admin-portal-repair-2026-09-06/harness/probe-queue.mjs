import { chromium } from "playwright";
import { installMock, TOKEN } from "./mock.mjs";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(String(e.message).slice(0,160)));
await installMock(p, { tier: "root" });
await p.goto(`http://127.0.0.1:4185/p/${TOKEN}/queue`, { waitUntil: "networkidle" });
await p.waitForTimeout(600);

const count = async () => p.evaluate(() => {
  const rows = Array.from(document.querySelectorAll(".data-table tbody tr"));
  const port = document.querySelector(".table-scroll");
  const pr = port.getBoundingClientRect();
  const fully = rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= pr.top - 1 && b.bottom <= pr.bottom + 1 && b.height > 10; });
  return {
    rowsFullyVisible: fully.length,
    rowHeight: rows[0] ? Math.round(rows[0].getBoundingClientRect().height) : null,
    interactiveControls: Array.from(document.querySelectorAll("button,a[href],input,select,textarea")).filter((e) => e.offsetParent !== null).length,
    scrollerScreens: +( (document.querySelector(".portal-main__scroll").scrollHeight) / (document.querySelector(".portal-main__scroll").clientHeight) ).toFixed(2),
    fontSize: rows[0] ? getComputedStyle(rows[0].querySelector("td")).fontSize : null,
    tablePortIsVerticalScroller: port.scrollHeight - port.clientHeight > 2,
  };
});
console.log("baseline:", JSON.stringify(await count()));

// Sticky header inside the scrollport.
console.log("sticky:", JSON.stringify(await p.evaluate(() => {
  const port = document.querySelector(".table-scroll");
  const th = document.querySelector(".data-table th");
  const before = Math.round(th.getBoundingClientRect().top);
  port.scrollTop = 600;
  return new Promise((r) => requestAnimationFrame(() => r({
    thTopBefore: before, thTopAfter: Math.round(th.getBoundingClientRect().top),
    stillOnScreen: th.getBoundingClientRect().bottom > port.getBoundingClientRect().top,
    stuckToPort: Math.abs(th.getBoundingClientRect().top - port.getBoundingClientRect().top) < 3,
  })));
})));

// Open the action panel: the row must not inflate.
const rowBefore = (await count()).rowHeight;
await p.locator(".data-table tbody tr").first().getByRole("button", { name: /Review/ }).click();
await p.waitForTimeout(400);
console.log("after Review:", JSON.stringify(await p.evaluate((rowBefore) => {
  const tr = document.querySelector(".data-table tbody tr");
  const panel = document.querySelector(".queue-panel");
  const scroll = panel?.querySelector(".queue-panel__scroll");
  return {
    rowHeightBefore: rowBefore,
    rowHeightAfter: Math.round(tr.getBoundingClientRect().height),
    panelOpen: !!panel,
    panelHasOwnScroller: scroll ? getComputedStyle(scroll).overflowY : null,
    panelWithinViewport: panel ? panel.getBoundingClientRect().bottom <= window.innerHeight + 2 : null,
  };
}, rowBefore)));

// Arm a Remove: still no row inflation, confirm reachable.
await p.locator(".queue-panel").getByRole("button", { name: /^Remove$/ }).click();
await p.waitForTimeout(400);
console.log("after arming Remove:", JSON.stringify(await p.evaluate(() => {
  const tr = document.querySelector(".data-table tbody tr");
  const panel = document.querySelector(".queue-panel");
  const confirm = Array.from(panel.querySelectorAll("button")).find((x) => /Confirm remove/i.test(x.textContent));
  const cb = confirm?.getBoundingClientRect();
  const scroll = panel.querySelector(".queue-panel__scroll");
  return {
    rowHeight: Math.round(tr.getBoundingClientRect().height),
    checkboxesInRow: tr.querySelectorAll('input[type="checkbox"]').length,
    checkboxesInPanel: panel.querySelectorAll('input[type="checkbox"]').length,
    confirmExists: !!confirm,
    confirmReachable: cb ? (cb.top >= 0 && cb.bottom <= window.innerHeight) || scroll.scrollHeight > scroll.clientHeight : null,
    panelScrollable: scroll.scrollHeight - scroll.clientHeight > 2,
  };
})));
await p.screenshot({ path: "shots-r2/queue-action-panel.png" });

// Batch: armed target binding must survive a filter change.
await p.goto(`http://127.0.0.1:4185/p/${TOKEN}/queue`, { waitUntil: "networkidle" });
await p.waitForTimeout(500);
await p.getByRole("button", { name: /^Select$/ }).click();
await p.waitForTimeout(200);
for (const cb of (await p.locator('.data-table tbody input[type="checkbox"]').all()).slice(0, 4)) await cb.check();
await p.waitForTimeout(200);
await p.locator(".queue-panel").getByRole("button", { name: /^Remove$/ }).click();
await p.waitForTimeout(300);
const armed = await p.evaluate(() => document.querySelector(".queue-panel").innerText.match(/Confirm on (\d+)/)?.[1]);
// Now change the filter under it.
await p.selectOption(".toolbar select", { index: 2 }).catch(() => {});
await p.waitForTimeout(500);
console.log("batch binding:", JSON.stringify(await p.evaluate((armed) => {
  const panel = document.querySelector(".queue-panel");
  const t = panel?.innerText || "";
  return {
    armedCount: armed,
    stillTargetsArmedSet: new RegExp(`Confirm on ${armed}`).test(t),
    warnsAboutDrift: /selection changed after you armed this/i.test(t),
  };
}, armed)));
await p.screenshot({ path: "shots-r2/queue-batch-binding.png" });
console.log("pageErrors:", errs);
await b.close();
