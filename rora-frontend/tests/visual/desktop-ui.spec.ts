import { expect, test, type Page, type Locator } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';

const evidence = process.env.RORA_DESKTOP_EVIDENCE_DIR || 'test-results/desktop-ui';
const art = (color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${color}"/><circle cx="530" cy="190" r="180" fill="#ffffff20"/></svg>`)}`;
const rows = [
  { verse_id: 1, slug: 'aesthetics', name: 'Aesthetic Verse', is_predefined: false, library_section: 'public', library_shelves: ['public'], hero: art('#75304b') },
  ...['tech', 'anime', 'car'].map((slug, i) => ({ verse_id: i + 2, slug, name: `${slug[0].toUpperCase()}${slug.slice(1)} Verse`, is_predefined: true, library_section: 'predefined', library_shelves: ['predefined'], hero: art(['#22586b', '#6b4922', '#544870'][i]) })),
  { verse_id: 101, slug: 'quiet-reader', name: 'Quiet Reader', recipe_key: 'reader', is_predefined: false, library_section: 'public', library_shelves: ['public'], hero: art('#3c4940') },
  { verse_id: 102, slug: 'studio', name: 'Studio', recipe_key: 'showcase_wall', is_predefined: false, library_section: 'public', library_shelves: ['public'], hero: art('#33435c') },
].map(row => ({ ...row, template_key: row.slug, description: 'A space for discovery, shared ideas, and the things that inspire us.', catalog_section: row.is_predefined ? 'predefined' : 'public', join_mode: 'public', showcase: { heroImageUrl: row.hero } }));
const definitions = [{ key: 'predefined', title: 'Predefined' }, { key: 'public', title: 'Public' }];

async function prepare(page: Page) {
  // Every API response is synthetic, including writes. Never contact hosted data.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort();
    if (/^\/(api|uploads|media)\//.test(url.pathname)) return route.fulfill({ status: 200, json: {} });
    return route.continue();
  });
  await mockAuthenticatedApi(page, { useDefaultTabletFeed: true });
  await page.route('**/verses/discover**', route => {
    const url = new URL(route.request().url()), q = url.searchParams.get('q') || '';
    const all = rows.filter(row => row.name.toLowerCase().includes(q.toLowerCase()));
    const offset = Number(url.searchParams.get('offset'));
    return route.fulfill({ json: { catalogVersion: 1, verses: all.slice(offset, offset + 4), offset, total: all.length, nextOffset: offset + 4 < all.length ? offset + 4 : null, libraryShelves: definitions } });
  });
  await page.route('**/rora/main/verses/metadata', route => route.fulfill({ json: { metadata: Object.fromEntries(rows.map(row => [row.slug, { heroImageUrl: row.hero, heroBackgroundUrl: row.hero }])) } }));
  await page.route('**/rora/main/verses/hub', route => route.fulfill({ json: {
    joined: [{ ...rows[0], verseId: 1, verseType: 'aesthetics', title: 'Aesthetic Verse', isPredefined: true, isFavourite: false, image: rows[0].hero }], settingsContext: {},
  } }));
  const liked = new Set<string>();
  await page.route('**/rora/main/verses/engagement**', route => {
    const ids = new URL(route.request().url()).searchParams.get('ids')?.split(',') || [];
    return route.fulfill({ json: { items: ids.map(id => ({ verseId: Number(id), name: rows.find(row => row.verse_id === Number(id))?.name || 'Profile Verse',
      stats: { viewerLiked: liked.has(id), likeCount: liked.has(id) ? 13 : 12, commentCount: 2, shareCount: 3, memberCount: 5 }, viewer: { canLike: true } })) } });
  });
  await page.route(/\/rora\/main\/verses\/\d+\/like$/, route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2)!;
    if (liked.has(id)) liked.delete(id); else liked.add(id);
    return route.fulfill({ json: { liked: liked.has(id), likeCount: liked.has(id) ? 13 : 12 } });
  });
  await page.route(/\/rora\/main\/(profile\/)?verses\/\d+\/comments$/, route => {
    const verseId = Number(new URL(route.request().url()).pathname.split('/').at(-2));
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      return route.fulfill({ json: { comment: { id: 999, verseId, userId: 1001, body: body.body, parentCommentId: body.parentCommentId, createdAt: '2026-11-10T12:00:00Z' } } });
    }
    return route.fulfill({ json: { commentAccess: 'read_write', comments: [{ id: 40, verseId, userId: 2000, displayName: 'Morgan', username: 'morgan', body: 'A place worth returning to.', createdAt: '2026-11-10T12:00:00Z' }] } });
  });
  await page.route('**/rora/main/held-text**', route => route.fulfill({ json: { ok: true, items: [], nextCursor: null } }));
  await page.route('**/rora/main/feed/share/recipients**', route => route.fulfill({ json: { friends: [], query: '', hasMore: false, nextCursor: null } }));
  await page.route(/\/rora\/main\/verses\/\d+\/share-card$/, route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').at(-2));
    return route.fulfill({ json: { card: { ...rows.find(row => row.verse_id === id), verseId: id, stats: {}, author: { kind: 'rora' } } } });
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { (window as any).__copied = text; } } }));
  await page.addInitScript(() => localStorage.setItem('rora.tutorial.dismissed', 'true'));
}

async function openLibrary(page: Page) {
  await page.goto('/main/verses');
  await page.getByRole('button', { name: 'Browse Library', exact: true }).first().click();
  await expect(page.locator('.desktop-library-card')).toHaveCount(6);
}
async function centered(page: Page, locator: Locator) {
  await expect(locator).toBeVisible();
  await expect.poll(async () => {
    const box = await locator.boundingBox(), viewport = page.viewportSize()!;
    return Math.max(Math.abs(box!.x + box!.width / 2 - viewport.width / 2), Math.abs(box!.y + box!.height / 2 - viewport.height / 2));
  }).toBeLessThan(3);
}

test('library: four equal core cards, wide public cards, overlaid copy and one action row', async ({ page }) => {
  await prepare(page); await openLibrary(page);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250); // Let card hover/route entry motion settle before geometry checks.
  await expect(page.locator('.main-top-left .desktop-library-title')).toHaveText('The Verse Library');
  await expect(page.locator('.main-top-left .main-brand-title')).toBeHidden();
  const core = page.locator('.desktop-library-row.is-predefined .desktop-library-card');
  await expect(core).toHaveCount(4);
  const boxes = await core.evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width }; }));
  expect(Math.max(...boxes.map(b => b.width)) - Math.min(...boxes.map(b => b.width))).toBeLessThan(2);
  expect(Math.max(...boxes.map(b => b.y)) - Math.min(...boxes.map(b => b.y))).toBeLessThan(2);
  for (const card of await page.locator('.desktop-library-card').all()) {
    const art = (await card.locator('.desktop-library-art').boundingBox())!;
    const copy = (await card.locator('.desktop-library-copy').boundingBox())!;
    const actions = (await card.locator('.desktop-library-actions').boundingBox())!;
    expect(copy.y + copy.height).toBeLessThanOrEqual(art.y + art.height + 1);
    expect(actions.y).toBeGreaterThanOrEqual(art.y + art.height - 1);
    const send = (await card.locator('.main-myverses-enterBtn').boundingBox())!;
    expect(send.x + send.width).toBeLessThanOrEqual(actions.x + actions.width);
  }
  const publicWidth = (await page.locator('[data-shelf="public"] .desktop-library-card').first().boundingBox())!.width;
  expect(publicWidth).toBeGreaterThanOrEqual(630);
  const controls = (await page.locator('.desktop-library-toolbar').boundingBox())!;
  const filter = (await page.locator('.desktop-library-toolbar select').boundingBox())!;
  expect(filter.x - controls.x).toBeLessThan(40);
  await page.screenshot({ path: `${evidence}/library-1440.png` });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: `${evidence}/library-1920.png` });
});

test('Verse actions like/unlike, centered comments, draft, send and exact share target', async ({ page }) => {
  await prepare(page); await openLibrary(page);
  const card = page.locator('.desktop-library-card[data-verse-id="1"]');
  const like = card.getByRole('button', { name: /^Like Verse/ });
  await expect(like).toBeEnabled(); await like.click();
  await expect(card.getByRole('button', { name: /^Unlike Verse/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(card.getByRole('button', { name: /^Unlike Verse/ })).toHaveCSS('color', 'rgb(255, 36, 0)');
  await card.getByRole('button', { name: /^Unlike Verse/ }).click();
  await expect(card.getByRole('button', { name: /^Like Verse/ })).toHaveAttribute('aria-pressed', 'false');
  const opener = card.getByRole('button', { name: /open Verse comments/ });
  await opener.click();
  const dialog = page.locator('.main-comments-sheet');
  await centered(page, dialog);
  await expect(dialog.getByRole('heading')).toContainText('Aesthetic Verse');
  await expect(dialog).toContainText('A place worth returning to.');
  await dialog.getByRole('textbox').fill('Desktop draft retained.');
  await page.keyboard.press('Escape'); await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused(); await opener.click();
  await expect(dialog.getByRole('textbox')).toHaveValue('Desktop draft retained.');
  const write = page.waitForRequest(request => request.url().endsWith('/verses/1/comments') && request.method() === 'POST');
  await dialog.getByRole('button', { name: 'Send comment', exact: true }).click();
  expect((await write).postDataJSON().body).toBe('Desktop draft retained.');
  await expect(dialog.getByRole('textbox')).toHaveValue('');
  await page.screenshot({ path: `${evidence}/verse-comments-1440.png` });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click(); await expect(dialog).toBeHidden();
  await card.getByRole('button', { name: /^Share Verse/ }).click();
  await centered(page, page.locator('.main-share-sheet-card'));
  await page.locator('.main-share-sheet-card').getByRole('button', { name: /Copy link/ }).click();
  // Release 2.2.19k: a public Verse with an address copies its short link (shareLinks.verseShareUrl).
  await expect.poll(() => page.evaluate(() => (window as any).__copied)).toBe('https://invite.rorasocial.com/aesthetics');
  await page.screenshot({ path: `${evidence}/verse-share-1440.png` });
});

test('hub actions align with favourite without a pill background', async ({ page }) => {
  await prepare(page); await page.goto('/main/verses');
  const favourite = page.locator('.main-hero-fav-btn').first(), actions = page.locator('.main-hero-box > .main-verse-engagement').first();
  await expect(favourite).toBeVisible(); await expect(actions).toBeVisible();
  // The hero animates in independently of its sibling favourite. Measure the
  // settled row instead of comparing two different frames during that entry.
  await expect.poll(() => page.evaluate(() => {
    const a = document.querySelector('.main-hero-box > .main-verse-engagement')!.getBoundingClientRect();
    const b = document.querySelector('.main-hero-fav-btn')!.getBoundingClientRect();
    return Math.abs(a.y + a.height / 2 - b.y - b.height / 2);
  })).toBeLessThan(3);
  const a = (await actions.boundingBox())!, b = (await favourite.boundingBox())!;
  expect(a.x + a.width).toBeLessThan(b.x);
  await expect(actions).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(actions.locator('button > span').first()).toHaveCSS('font-weight', '500');
  await actions.getByRole('button', { name: /^Like Verse/ }).click();
  await expect(actions.getByRole('button', { name: /^Unlike Verse/ })).toHaveCSS('color', 'rgb(255, 36, 0)');
  await page.screenshot({ path: `${evidence}/hub-scarlet-stats-1440.png` });
  await actions.getByRole('button', { name: /open Verse comments/ }).click();
  await centered(page, page.locator('.main-comments-sheet'));
});

test('feed loading centers in the feed column and comments open centrally', async ({ page }) => {
  await prepare(page);
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/rora/main/feed/joined-verses**', async route => { await hold; await route.fallback(); });
  await page.goto('/main/feed');
  const loading = page.locator('.main-feed-loading'); await expect(loading).toBeVisible();
  const l = (await loading.boundingBox())!, f = (await page.locator('.main-feed-stream').boundingBox())!;
  expect(Math.abs(l.x + l.width / 2 - f.x - f.width / 2)).toBeLessThan(2);
  expect(l.y).toBeGreaterThanOrEqual(f.y);
  await page.screenshot({ path: `${evidence}/feed-loading-1440.png` });
  release(); await expect(loading).toBeHidden();
  const comment = page.locator('.main-feed-stream').getByRole('button', { name: /comment/i }).first();
  await comment.click(); await centered(page, page.locator('.main-comments-sheet'));
});

test('profile expand comments uses central modal, hides carousel, restores expand focus', async ({ page }) => {
  await prepare(page);
  const item = { id: 101, verseId: 101, slug: 'quiet-reader', name: 'Quiet Reader', description: rows[4].description,
    recipeKey: 'reader', visibility: 'public', createdAt: '2026-11-10T12:00:00Z', heroImageUrl: rows[4].hero,
    stats: { likeCount: 12, commentCount: 2, shareCount: 3, memberCount: 5 },
    publication: { audience: 'public', followsVerseVisibility: true, status: 'published' },
    commentPreview: [{ displayName: 'Morgan', body: 'Hidden rotating comment.' }] };
  await page.route('**/rora/main/profile/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes('/verses/101/comments')) return route.fallback();
    if (path.includes('/resolve/')) return route.fulfill({ json: { userId: 1001, canonicalUsername: 'visual_user', isPrivate: false } });
    if (path.endsWith('/activity')) return route.fulfill({ json: { items: [] } });
    return route.fulfill({ json: { core: { userId: 1001, username: 'visual_user', name: 'Visual User', profileVisibility: 'public' }, banner: {}, presence: { status: 'offline' }, viewerRelation: 'self', friends: { totalCount: 0, friends: [] }, publicCounts: { contentCount: 1 }, subaccounts: [], content: { mode: 'content', contentModel: 'profile_verse_library_v1', items: [item], hasMore: false }, savedContent: { mode: 'saved', items: [] }, activity: {} } });
  });
  await page.goto('/profile/visual_user');
  const card = page.locator('[data-profile-verse-id="101"]'); await expect(card).toBeVisible();
  await expect(card.locator('.main-profile-verse-actions > div')).toHaveCSS('gap', '24px');
  await expect(card.locator('.main-profile-verse-actions button > span').first()).toHaveCSS('font-weight', '500');
  await card.getByRole('button', { name: /^Like Verse/ }).click();
  await expect(card.getByRole('button', { name: /^Unlike Verse/ })).toHaveCSS('color', 'rgb(255, 36, 0)');
  await page.screenshot({ path: `${evidence}/profile-scarlet-stats-1440.png` });
  await expect(card.locator('.main-profile-verse-comment-cycle')).toBeHidden();
  await card.getByRole('button', { name: '2 comments', exact: true }).click();
  const expand = card.getByRole('button', { name: /Expand .* comments/ }); await expand.click();
  await test.info().attach('profile-modal-ancestors', { contentType: 'application/json', body: JSON.stringify(await page.locator('.main-comments-sheet').evaluate(node => {
    const result = [];
    for (let el = node.parentElement; el; el = el.parentElement) {
      const style = getComputedStyle(el), b = el.getBoundingClientRect();
      result.push({ class: el.className, x: b.x, y: b.y, transform: style.transform, filter: style.filter, backdrop: style.backdropFilter, contain: style.contain, animation: style.animation, willChange: style.willChange });
    }
    return result;
  })) });
  await centered(page, page.locator('.main-comments-sheet'));
  await expect(page.locator('.main-comments-sheet')).toHaveCSS('opacity', '1');
  await page.locator('.main-comments-sheet').getByRole('textbox').click();
  await page.screenshot({ path: `${evidence}/profile-comments-1440.png` });
  await page.keyboard.press('Escape'); await expect(page.locator('.main-comments-sheet')).toBeHidden();
  await expect(expand).toBeFocused();
});

test('desktop library Create Verse validates, submits and displays the assembled result', async ({ page }) => {
  await prepare(page);
  await page.route('**/verses/outreach-drafts/capability', route => route.fulfill({ json: { enabled: false } }));
  await page.route('**/verses/resolve/desktop-reading-room', route => route.fulfill({ status: 404, json: { error: 'not_found' } }));
  await page.route('**/verses/generate', route => route.fulfill({ status: 201, json: {
    ok: true, verseId: 707, slug: 'desktop-reading-room', navigateTo: '/verse/desktop-reading-room',
    recipeId: 'self.reader', recipeLabel: 'Reader', summary: { name: 'Desktop Reading Room', scaffold: [{ label: 'Reading shelf' }] },
  } }));
  await openLibrary(page);
  const opener = page.getByRole('button', { name: 'Create a Verse', exact: true });
  await expect(opener).toBeEnabled(); await opener.click();
  const form = page.getByTestId('verse-generate');
  await expect(form).toBeVisible();
  const submit = form.getByRole('button', { name: 'Assemble my Verse', exact: true });
  await expect(submit).toBeDisabled();
  await form.getByPlaceholder('The Salt Line', { exact: true }).fill('Desktop Reading Room');
  await form.locator('textarea').fill('A reading room for my essays and short stories, with a shelf where readers can choose a work to open.');
  await expect(form).toContainText('Available');
  await expect(form.getByRole('radio', { name: /Invite only/ })).toHaveAttribute('aria-checked', 'true');
  await expect(submit).toBeEnabled();
  await page.screenshot({ path: `${evidence}/create-verse-form-1440.png` });
  const request = page.waitForRequest(req => req.url().endsWith('/verses/generate') && req.method() === 'POST');
  await submit.click();
  expect((await request).postDataJSON()).toMatchObject({ name: 'Desktop Reading Room', slug: 'desktop-reading-room', privacy: 'invite_only' });
  await expect(form).toContainText('Assembly complete');
  await expect(form).toContainText('Reading shelf');
  await expect(form.getByRole('button', { name: 'Enter Verse', exact: true })).toBeEnabled();
  await page.screenshot({ path: `${evidence}/create-verse-result-1440.png` });
  await form.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(form).toBeHidden(); await expect(opener).toBeFocused();
});

test('Create Verse keeps the description and allows retry when assembly is unavailable', async ({ page }) => {
  await prepare(page);
  await page.route('**/verses/outreach-drafts/capability', route => route.fulfill({ json: { enabled: false } }));
  await page.route('**/verses/resolve/desktop-reading-room', route => route.fulfill({ status: 404, json: { error: 'not_found' } }));
  await page.route('**/verses/generate', route => route.fulfill({ status: 503, json: { code: 'generation_unavailable', error: 'Generation unavailable' } }));
  await openLibrary(page);
  await page.getByRole('button', { name: 'Create a Verse', exact: true }).click();
  const form = page.getByTestId('verse-generate');
  await form.getByPlaceholder('The Salt Line', { exact: true }).fill('Desktop Reading Room');
  const description = 'A reading room for my essays and short stories, with a shelf where readers can choose a work to open.';
  await form.locator('textarea').fill(description);
  await expect(form).toContainText('Available');
  await form.getByRole('button', { name: 'Assemble my Verse', exact: true }).click();
  await expect(form.getByRole('alert')).toHaveText('Verse assembly is not available right now. Try again in a moment.');
  await expect(form.locator('textarea')).toHaveValue(description);
  await expect(form.getByRole('button', { name: 'Assemble my Verse', exact: true })).toBeEnabled();
});

test('desktop resize removes desktop style and renderer; growing restores it', async ({ page }) => {
  await prepare(page); await openLibrary(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('html')).not.toHaveAttribute('data-rora-desktop');
  await expect(page.locator('.desktop-verse-library')).toHaveCount(0);
  await expect(page.locator('.main-verses-section.is-phone-verses')).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('html')).toHaveAttribute('data-rora-desktop');
  await expect(page.locator('.desktop-library-card')).toHaveCount(6);
});

for (const viewport of [{ name: 'phone', width: 390, height: 844 }, { name: 'tablet', width: 1180, height: 820 }]) {
  test(`authenticated ${viewport.name} route never loads desktop modules`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const desktopRequests: string[] = [];
    page.on('request', request => { if (request.url().includes('/src/desktop/')) desktopRequests.push(request.url()); });
    await prepare(page); await page.goto('http://127.0.0.1:5173/main/verses');
    await expect(page.locator('.main-verses-section')).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-rora-desktop');
    await expect(page.locator('.desktop-verse-library')).toHaveCount(0);
    expect(desktopRequests).toEqual([]);
    await context.close();
  });
}

test('library server search, empty and failed reads retain retry behavior', async ({ page }) => {
  await prepare(page); await openLibrary(page);
  const search = page.getByRole('textbox', { name: 'Search the Verse Library' });
  await search.fill('Quiet Reader');
  await expect(page.locator('.desktop-library-card')).toHaveCount(1);
  await expect(page.locator('.desktop-library-card')).toContainText('Quiet Reader');
  await search.fill('no-such-verse');
  await expect(page.locator('.main-verse-library-empty')).toContainText('No verses match');
  let fail = true;
  await page.route('**/verses/discover**', route => fail
    ? route.fulfill({ status: 503, json: { message: 'Library temporarily unavailable.' } }) : route.fallback());
  await search.fill('');
  // The shared HTTP client translates a 503 into this existing service message.
  await expect(page.locator('.desktop-verse-library [role="alert"]')).toContainText('Rora is temporarily unavailable');
  fail = false;
  await page.locator('.desktop-verse-library').getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('.desktop-library-card')).toHaveCount(6);
});
