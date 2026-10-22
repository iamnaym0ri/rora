import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => /^(http:\/\/127.0.0.1:5192\/|data:|blob:)/.test(route.request().url()) ? route.continue() : route.abort());
});
async function openLink(page, mode = 'success') {
  await page.goto('/tests/fixtures/batch5-links.html');
  await page.waitForFunction(() => window.links);
  await page.evaluate(mode => { window.mode = mode; window.postsDelay = 250; window.links.receive('https://rorasocial.com/s/post/42'); }, mode);
}
test('real aggregate Verse library plus separate posts: collision never opens the Verse as a post', async ({ page }) => {
  await openLink(page);
  await page.waitForURL('**/profile/fixture?post=42');
  await expect(page.locator('#pending')).toBeVisible();
  await expect(page.locator('.main-profile-focused-post-card[data-post-key="42"]:visible')).toBeVisible();
  await expect(page.locator('#pending')).toHaveCount(0);
  await expect(page.locator('.main-profile-focused-post-card:visible')).toContainText('Exact typed Main post 42');
  expect(await page.evaluate(() => window.calls.filter(c => c.url === '/rora/main/profile/880/posts').map(c => c.params))).toEqual([{ limit: 24 }]);
  expect(await page.evaluate(() => window.readyEvents.at(-1))).toMatchObject({ type: 'post', id: '42' });
  expect(await page.locator('.main-profile-focused-post-card:visible').textContent()).not.toContain('Verse 42');
});
test('empty posts page advances through typed before cursor, without paging Verse library', async ({ page }) => {
  await openLink(page, 'paged');
  await page.waitForFunction(() => !window.links.getSnapshot().pending);
  const calls = await page.evaluate(() => window.calls);
  expect(calls.filter(c => c.url === '/rora/main/profile/880/posts').map(c => c.params)).toEqual([{ limit: 24 }, { limit: 24, before: '2026-10-18T00:00:00Z|100' }]);
  expect(calls.filter(c => c.url === '/rora/main/profile/880')).toHaveLength(1);
  await expect(page.locator('.main-profile-focused-post-card:visible')).toContainText('Exact typed Main post 42');
});
for (const mode of ['missing', 'denied', 'not-found', 'restricted', 'held', 'posts-error', 'loop']) {
  test(`${mode}: error stays covered and colliding Verse is never rendered as a Main post`, async ({ page }) => {
    await openLink(page, mode);
    await page.waitForFunction(() => Boolean(window.links.getSnapshot().pending?.error));
    await expect(page.locator('#pending')).toBeVisible();
    await expect(page.locator('.main-profile-focused-post-card:visible')).toHaveCount(0);
    if (mode === 'loop') expect(await page.evaluate(() => window.calls.filter(c => c.url.endsWith('/posts')).length)).toBe(2);
    await page.evaluate(() => { window.mode = 'success'; window.links.retry(); });
    await page.waitForFunction(() => !window.links.getSnapshot().pending);
    await expect(page.locator('.main-profile-focused-post-card:visible')).toContainText('Exact typed Main post 42');
  });
}

async function mediaPage(page) {
  await page.goto('/tests/fixtures/batch5-media-sections.html');
  await page.locator('#zoom-video').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('#zoom-video')?.readyState >= 2);
  await page.evaluate(() => {
    const video = document.querySelector('#zoom-video');
    window.zoomTest = {
      send(type, points) {
        const rect = video.getBoundingClientRect();
        const touches = points.map(([x, y], identifier) => new Touch({ identifier, target: video, clientX: rect.left + x, clientY: rect.top + y }));
        const event = new TouchEvent(type, { bubbles: true, cancelable: true, touches, targetTouches: touches });
        video.dispatchEvent(event); return event.defaultPrevented;
      },
      start() { this.send('touchstart', [[70, 70], [170, 70]]); this.send('touchmove', [[20, 80], [260, 80]]); },
    };
  });
}
test('ordinary single-finger control input is never claimed or stripped', async ({ page }) => {
  await mediaPage(page);
  const outcomes = await page.evaluate(() => {
    const video = document.querySelector('#zoom-video'), out = [];
    for (const point of [[25, 185], [170, 185], [310, 185]]) {
      out.push([window.zoomTest.send('touchstart', [point]), video.controls]);
      out.push([window.zoomTest.send('touchmove', [[point[0] + 5, point[1]]]), video.controls]);
      out.push([window.zoomTest.send('touchend', []), video.controls]);
    }
    return out;
  });
  expect(outcomes).toEqual(Array.from({ length: 9 }, () => [false, true]));
});
for (const end of ['touchend', 'touchcancel', 'pointerup', 'pointercancel', 'visibilitychange', 'blur', 'watchdog']) {
  test(`paused pinch restores on ${end}, then trusted native Play/Pause taps work`, async ({ page }) => {
    await mediaPage(page);
    await page.evaluate(() => { document.querySelector('#zoom-video').pause(); window.zoomTest.start(); });
    await expect(page.locator('#zoom-video')).toHaveClass(/main-feed-zoom-media/);
    expect(await page.locator('#zoom-video').evaluate(v => v.paused)).toBe(true);
    await page.evaluate(end => {
      if (end.startsWith('touch')) window.zoomTest.send(end, []);
      else if (end.startsWith('pointer')) window.dispatchEvent(new PointerEvent(end, { pointerType: 'touch', bubbles: true }));
      else if (end === 'visibilitychange') document.dispatchEvent(new Event(end));
      else if (end === 'blur') window.dispatchEvent(new Event(end));
    }, end);
    await expect(page.locator('#zoom-video')).not.toHaveClass(/main-feed-zoom-media/, { timeout: 6000 });
    expect(await page.locator('#zoom-video').evaluate(v => v.controls && v.paused)).toBe(true);
    const box = await page.locator('#zoom-video').boundingBox();
    // Chromium's touch layout puts transport controls above its scrub track.
    await page.touchscreen.tap(box.x + 22, box.y + box.height - 48);
    await expect.poll(() => page.locator('#zoom-video').evaluate(v => v.paused)).toBe(false);
    await page.touchscreen.tap(box.x + 22, box.y + box.height - 48);
    await expect.poll(() => page.locator('#zoom-video').evaluate(v => v.paused)).toBe(true);
    expect(await page.locator('#zoom-video').evaluate(v => v.controls)).toBe(true);
  });
}
test('playing pinch keeps original node/playback and feed position; fresh touch recovers a lost release', async ({ page }) => {
  await mediaPage(page);
  const before = await page.evaluate(async () => {
    const v = document.querySelector('#zoom-video'); await v.play(); window.zoomNode = v;
    const scroll = document.querySelector('.main-shell-root').scrollTop;
    window.zoomTest.start(); return scroll;
  });
  expect(await page.locator('#zoom-video').evaluate(v => !v.paused)).toBe(true);
  await page.evaluate(() => window.zoomTest.send('touchstart', [[25, 185]]));
  await expect(page.locator('#zoom-video')).not.toHaveClass(/main-feed-zoom-media/);
  expect(await page.evaluate(() => window.zoomNode === document.querySelector('#zoom-video') && window.zoomNode.controls && !window.zoomNode.paused)).toBe(true);
  expect(await page.evaluate(() => document.querySelector('.main-shell-root').scrollTop)).toBe(before);
});

test('native scrub and fullscreen controls remain usable after pinch', async ({ page }) => {
  await mediaPage(page);
  await page.evaluate(() => { window.zoomTest.start(); window.zoomTest.send('touchend', []); });
  await expect(page.locator('#zoom-video')).not.toHaveClass(/main-feed-zoom-media/);
  const box = await page.locator('#zoom-video').boundingBox();
  await page.touchscreen.tap(box.x + box.width * .6, box.y + box.height - 24);
  await expect.poll(() => page.locator('#zoom-video').evaluate(v => v.currentTime)).toBeGreaterThan(1);
  expect(await page.locator('#zoom-video').evaluate(v => v.paused && v.controls)).toBe(true);
  await page.touchscreen.tap(box.x + box.width - 72, box.y + box.height - 48);
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.locator('#zoom-video')).not.toHaveClass(/main-feed-zoom-media/);
  expect(await page.locator('#zoom-video').evaluate(v => v.controls && v.paused)).toBe(true);
});

for (const kind of ['standard', 'reader', 'showcase_wall']) {
  test(`Q5 ${kind}: muted refresh closes composer, keeps draft and delete, fresh permission restores it`, async ({ page }) => {
    await page.goto(`/tests/fixtures/batch5-comments.html?kind=${kind}`);
    const composer = page.locator('.main-comments-compose textarea');
    await composer.fill('Kept through the mute');
    await page.evaluate(async () => { window.mutedUntil = '2027-01-01T12:00:00Z'; await window.fixtureModel.refresh(); });
    await expect(page.getByText(/^Muted in this Verse until/)).toBeVisible();
    await expect(composer).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Edit|Edit comment)$/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Delete|Delete comment)$/ })).toBeVisible();
    expect(await page.evaluate(() => window.fixtureModel.draft)).toBe('Kept through the mute');
    expect(await page.evaluate(() => window.calls.filter(c => ['post', 'patch', 'delete'].includes(c.method)))).toHaveLength(0);
    await page.evaluate(async () => { window.mutedUntil = null; await window.fixtureModel.refresh(); });
    await expect(composer).toHaveValue('Kept through the mute');
  });
  for (const editing of [false, true]) test(`Q5 ${kind}: 403 during ${editing ? 'edit' : 'send'} retains operation and forbids blind replay`, async ({ page }) => {
    await page.goto(`/tests/fixtures/batch5-comments.html?kind=${kind}`);
    if (editing) await page.getByRole('button', { name: /^(Edit|Edit comment)$/ }).click();
    await page.locator('.main-comments-compose textarea').fill('The original operation text');
    await page.evaluate(() => { window.mode = 'muted'; });
    await page.locator('.main-comments-compose button[type=submit]').click();
    await expect(page.getByText(/^Muted in this Verse until/).first()).toBeVisible();
    await expect(page.locator('.main-comments-compose')).toHaveCount(0);
    await page.evaluate(async editing => { if (editing) await window.fixtureModel.retryMutation('1'); else await window.fixtureModel.retry(); }, editing);
    const evidence = await page.evaluate(editing => ({ writes: window.calls.filter(c => ['post', 'patch'].includes(c.method)), kept: editing ? window.fixtureModel.localMutations['1']?.text : window.fixtureModel.action.pending?.snapshot?.fields?.text }), editing);
    expect(evidence.writes).toHaveLength(1);
    expect(evidence.kept).toBe('The original operation text');
  });
}
