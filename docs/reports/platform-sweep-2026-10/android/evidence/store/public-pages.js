async (page) => {
  const rows = [];
  for (const path of ['/delete-account', '/child-safety', '/privacy', '/terms', '/contact', '/login', '/register']) {
    const response = await page.goto('https://app.rorasocial.com' + path, { waitUntil: 'domcontentloaded' });
    await page.locator('h1').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
    rows.push({ requestedPath: path, status: response.status(), ...await page.evaluate(() => ({
      path: location.pathname,
      headings: [...document.querySelectorAll('h1,h2,h3')].map(e => e.textContent.trim()),
      text: document.body.innerText.slice(0,24000),
      links: [...document.querySelectorAll('a')].map(e => ({ text: e.textContent.trim(), href: e.getAttribute('href') })),
      fields: [...document.querySelectorAll('input')].map(e => ({ type: e.type, name: e.name, required: e.required })),
    })) });
  }
  return { at: new Date().toISOString(), proof: 'live public unauthenticated browser GETs; no form submission', rows };
}
