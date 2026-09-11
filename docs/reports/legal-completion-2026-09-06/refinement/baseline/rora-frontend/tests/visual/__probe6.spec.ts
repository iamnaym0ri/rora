import { test } from "@playwright/test";

// Replicates the launcher spec's mock GUARD (path-prefix, not glob) so module
// scripts under /src/verses/** are served normally.
test("probe app boot on a verse route", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 300)); });

  await page.route("**/verses/**", (route) => {
    const p = new URL(route.request().url()).pathname;
    if (!p.startsWith("/verses/")) return route.continue();
    return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await page.goto("/verse/anything/feed");
  await page.waitForTimeout(5000);

  console.log("PAGE_ERRORS:", JSON.stringify(pageErrors.slice(0, 4), null, 1));
  console.log("CONSOLE_ERRORS:", JSON.stringify(consoleErrors.slice(0, 6), null, 1));
  const rootHtml = await page.locator("#root").innerHTML().catch(() => "<missing>");
  console.log("ROOT_LENGTH:", rootHtml.length);
  console.log("ROOT_SNIPPET:", rootHtml.slice(0, 200));
});
