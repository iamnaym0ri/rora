async page => {
  const result = { noJavaScript: [], javascript: [], externalRequests: [] };
  const allowLocal = async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    result.externalRequests.push(url.origin);
    return route.abort();
  };
  await page.context().route('**/*', allowLocal);
  const nojs = await page.context().browser().newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 760 } });
  await nojs.route('**/*', allowLocal);
  try {
    const reader = await nojs.newPage();
    for (const path of ['/terms', '/privacy', '/contact', '/delete-account', '/child-safety', '/community-guidelines', '/legal/history', '/legal/upcoming']) {
      const response = await reader.goto(`http://127.0.0.1:4193${path}`);
      const html = await response.text();
      const details = await reader.evaluate(() => ({
        title: document.querySelector('h1')?.textContent,
        sections: document.querySelectorAll('.public-document section').length,
        hiddenSections: [...document.querySelectorAll('.public-document section')].filter(el => getComputedStyle(el).display === 'none').length,
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        hasContact: document.body.textContent.includes('rora-contact@rorasocial.com'),
        hasAppReader: !!document.querySelector('.info-page'),
      }));
      if (response.status() !== 200 || !html.includes('<main class="public-document">') || !details.sections || details.hiddenSections || details.overflow || details.hasAppReader) throw new Error(`No-JS failure ${path}: ${JSON.stringify(details)}`);
      result.noJavaScript.push({ path, status: response.status(), ...details });
      if (path === '/community-guidelines') await reader.screenshot({ path: 'C:/rw/main-b4/output/playwright/platform-sweep-public/guidelines-no-js-320.png', fullPage: true });
    }
    const selectedLink = await reader.locator('a[href*="/legal/upcoming?document="]').first().getAttribute('href');
    await reader.goto(`http://127.0.0.1:4193${selectedLink}`);
    if (!(await reader.locator('h1').innerText()).includes('Terms')) throw new Error('Selected upcoming reader missing');
    result.selectedUpcomingNoJs = { title: await reader.locator('h1').innerText(), sections: await reader.locator('section').count() };
    await reader.setViewportSize({ width: 1280, height: 800 });
    await reader.goto('http://127.0.0.1:4193/community-guidelines');
    if (await reader.locator('section').filter({ visible: true }).count() !== 4) throw new Error('Desktop no-JS sections hidden');
    await reader.screenshot({ path: 'C:/rw/main-b4/output/playwright/platform-sweep-public/guidelines-no-js-desktop.png', fullPage: true });
  } finally { await nojs.close(); }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/community-guidelines', '/child-safety', '/delete-account']) {
    await page.goto(`http://127.0.0.1:4193${path}`);
    await page.locator('.info-page h1').waitFor();
    const details = await page.evaluate(() => ({
      title: document.querySelector('h1')?.textContent,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      staticReaderRemaining: !!document.querySelector('.public-document'),
      sections: [...document.querySelectorAll('.legal-section')].filter(el => getComputedStyle(el).display !== 'none').length,
    }));
    if (details.overflow || details.staticReaderRemaining || !details.sections) throw new Error(`JS failure ${path}`);
    result.javascript.push({ path, ...details });
  }
  await page.goto('http://127.0.0.1:4193/community-guidelines');
  await page.locator('.info-page h1').waitFor();
  await page.screenshot({ path: 'C:/rw/main-b4/output/playwright/platform-sweep-public/guidelines-js-390.png', fullPage: true });
  if (result.externalRequests.length) throw new Error(`External request attempted: ${JSON.stringify(result.externalRequests)}`);
  return result;
}
