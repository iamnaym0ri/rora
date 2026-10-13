import { test as base, expect } from '@playwright/test';
export { expect };
export const test = base.extend({ browser: async ({ browser }, use) => {
  const original = browser.newContext.bind(browser);
  browser.newContext = async (options = {}) => {
    const context = await original({ ...options, serviceWorkers: 'block' });
    await context.route('**/*', async route => {
      const u = new URL(route.request().url());
      if (u.origin === (process.env.WEBSITE_PROOF_URL || 'http://127.0.0.1:4197') && route.request().method() === 'GET' && !/^\/(rora|api|verses)\//.test(u.pathname)) return route.continue();
      return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"unmocked network blocked by website proof"}' });
    });
    await context.routeWebSocket('**/*', ws => ws.close());
    return context;
  };
  await use(browser);
  browser.newContext = original;
}, });
