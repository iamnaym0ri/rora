async (page) => {
  // Fully mocked origin and synthetic localStorage only. No live Rora requests.
  const context = page.context();
  await context.route('**/*', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><button id="open">Open synthetic resource</button>' }));
  await page.goto('https://sweep.invalid');
  await page.evaluate(() => {
    localStorage.setItem('sweep-proof', 'unchanged');
    document.querySelector('#open').addEventListener('click', () => {
      // Same window.open call as RecipeResourceMaterials.jsx:63.
      window.open('javascript:localStorage.setItem("sweep-proof","executed")', '_blank', 'noopener,noreferrer');
    });
  });
  // Context creation is local fixture setup. Interaction follows a fresh snapshot.
  return { fixture: 'ready', body: await page.locator('body').innerText() };
}
