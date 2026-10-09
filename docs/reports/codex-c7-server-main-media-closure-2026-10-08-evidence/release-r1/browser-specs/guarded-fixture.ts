import { test as base } from "@playwright/test";
export * from "@playwright/test";
export const test = base.extend({
  context: async ({ context }, use) => {
    // Page-level case mocks take precedence. Unmocked API calls never reach production.
    await context.route("**/*", async route => {
      const u = new URL(route.request().url());
      const staticWebsite = ["https://rorasocial.com", "https://app.rorasocial.com"].includes(u.origin)
        && ["GET", "HEAD"].includes(route.request().method())
        && !/^\/(rora|verses|media|auth|api)\//.test(u.pathname);
      if (staticWebsite) return route.continue();
      return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
    });
    await use(context);
  },
});
