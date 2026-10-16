async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  await page.setViewportSize({width: 390, height: 844});
  const origin = 'http://127.0.0.1:4197';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAAA8CAIAAAAiz+n/AAAAn0lEQVR4nO3QAQnEABAEsZNel5XzL2O2EIiC3N3zOb/3PufyNdG78jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE32z/o0z20HWMEMtAAAAAElFTkSuQmCC', 'base64');
  const requests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (!['b4-media.invalid', 'b4-external.invalid'].includes(url.hostname)) return route.abort();
    requests.push(url.href);
    return route.fulfill({ status: url.pathname.includes('denied') ? 403 : url.pathname.includes('missing') ? 404 : 200,
      contentType: 'image/png', body: url.pathname.includes('corrupt') ? 'not image bytes' : png,
      headers: {'access-control-allow-origin':origin, 'access-control-allow-credentials':'true'} });
  });
  await page.addInitScript(() => {
    if (window.__bytes) return;
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL), original = fetch.bind(window);
    window.__bytes = {created: [], revoked: [], fetches: []};
    URL.createObjectURL = blob => { const url = create(blob); window.__bytes.created.push(url); return url; };
    URL.revokeObjectURL = url => { window.__bytes.revoked.push(url); return revoke(url); };
    window.fetch = (url, options) => { window.__bytes.fetches.push({url:String(url),credentials:options?.credentials,cache:options?.cache}); return original(url, options); };
  });
  await page.goto(`${origin}/output/playwright/main-batch4-native-avatars/index.html`);
  await page.waitForFunction(() => window.__avatars?.open);
  const results = [];
  for (const mode of ['look', 'feed']) for (const recipe of ['reader', 'showcase_wall']) {
    await page.evaluate(({mode,recipe}) => window.__avatars.open(mode,recipe), {mode,recipe});
    const selector = mode === 'look' ? '.main-native-message .main-chat-row-avatar' : recipe === 'reader' ? '.main-comments-sheet .rd-comment-avatar' : '.main-comments-sheet .sw-cmt .who .av';
    await page.waitForFunction(selector => document.querySelectorAll(selector).length === 9, selector);
    await page.waitForFunction(selector => [...document.querySelectorAll(selector)].every(node => {
      const img = node.matches('img') ? node : node.querySelector('img');
      return !img || img.complete && img.naturalWidth > 0;
    }), selector);
    const observed = await page.locator(selector).evaluateAll(nodes => nodes.map(node => {
      const img = node.matches('img') ? node : node.querySelector('img'), box = node.getBoundingClientRect();
      const row = node.closest('.main-native-message,.rd-thread-content,.sw-cmt');
      return {kind:row?.textContent.match(/entry ([a-z-]+)/)?.[1],src:img?.getAttribute('src') || null, decodedWidth:img?.naturalWidth || 0, text:node.textContent, width:box.width, height:box.height};
    }));
    const avatars = ['allowed','denied','missing','corrupt','external','external-corrupt','none','former','malformed'].map(kind=>observed.find(row=>row.kind===kind));
    assert(avatars.every(Boolean), 'each native author is bound to the matching row');
    assert(avatars[0].src.startsWith('blob:') && avatars[0].decodedWidth === 120, 'permitted native persona decode');
    assert(avatars[1].src === '/brand/default-avatar.png' && avatars[2].src === '/brand/default-avatar.png', 'HTTP avatar fallbacks');
    assert(avatars[4].src === 'https://b4-external.invalid/media/external.png', 'external identity unchanged');
    assert([3,5,6,7,8].every(index => !avatars[index].src && avatars[index].text.trim()), 'decode/null/former/malformed initials');
    const size = mode === 'look' ? 44 : 40;
    assert(avatars.every(row => Math.abs(row.width-size)<.1 && Math.abs(row.height-size)<.1), 'unchanged avatar layout: '+JSON.stringify(avatars));
    if (mode === 'look') {
      assert(avatars[6].text === 'Y', 'self persona without picture uses You initial');
      assert(await page.locator('.main-chat-row-name').nth(0).textContent() === 'Persona allowed', 'native author name preserved');
      // Source changes on an existing row must clear its previous decode error.
      await page.evaluate(() => window.__avatars.replaceSource());
      await page.waitForFunction(() => document.querySelectorAll('.main-native-message .main-chat-row-avatar')[3]?.naturalWidth === 120);
    }
    results.push({mode,recipe,avatars});
    await page.evaluate(() => window.__avatars.close());
    await page.waitForFunction(() => !document.querySelector('.main-native-conversation,.main-comments-sheet'));
    await page.evaluate(() => window.__avatars.resetAccount());
    await page.waitForFunction(() => window.__bytes.created.every(url => window.__bytes.revoked.includes(url)));
  }
  assert(!requests.some(url=>url.includes('MAIN-IDENTITY')), 'no Main identity substituted for a native persona');
  const proof = await page.evaluate(() => ({bytes:window.__bytes,reads:window.__avatars.reads}));
  assert(proof.bytes.fetches.every(row=>row.credentials==='include' && row.cache==='no-store'), 'protected reads credentialed and no-store');
  const discussions = proof.reads.filter(row => row.path.endsWith('/discussion'));
  assert(discussions.length===4 && discussions.every(row=>row.method==='get' && /^\/verses\/920\/(reader|showcase)\/works\/930\/discussion$/.test(row.path)), 'canonical native GETs');
  assert(proof.reads.every(row => row.method === 'get' && (row.path.endsWith('/discussion') || row.path === '/verses/920/recipeState')), 'safe native reads only');
  const protectedRequests = requests.filter(url => new URL(url).hostname === 'b4-media.invalid');
  const externalRequests = requests.filter(url => new URL(url).hostname === 'b4-external.invalid');
  assert(protectedRequests.length === 18 && externalRequests.length >= 2 && externalRequests.length <= 8,
    'bounded requests (external successes may be cached), no decode retry loop: '+JSON.stringify(requests));
  return {isolatedBrowserOnly:true,syntheticNativeMode:true,results,requests,proof,phoneDecodeUnverified:true};
}
