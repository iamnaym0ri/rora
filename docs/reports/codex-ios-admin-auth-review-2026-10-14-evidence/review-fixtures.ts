import { test as base, expect } from '@playwright/test';
export { expect };
export const test = base.extend({
  context: async ({ context }, use) => {
    const blocked: string[] = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      blocked.push(url.origin);
      return route.abort('blockedbyclient');
    });
    await use(context);
    expect(blocked).toEqual([]);
  },
});
