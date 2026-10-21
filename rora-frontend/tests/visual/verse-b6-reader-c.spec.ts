import { expect, test } from '@playwright/test';
import { openReader, work } from './reader-stabilization.fixture';
import { READER_PRESETS_V2, resolveReaderPresentationV2 } from '../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs';
const phone = { width: 384, height: 832 };
const works = Array.from({ length: 18 }, (_, i) => work(9001 + i, `A place for thought ${i + 1}`, i < 14 ? 'Essays' : 'Notes', { featured: i === 0, discussionEnabled: true,
  body: Array.from({ length: 30 }, () => 'An archive remembers each question and gives its reader room to think.').join('\n\n') }));
test.use({ isMobile: true, hasTouch: true });
test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
for (const layout of ['reading_room', 'broadsheet']) for (const preset of [0, 1]) {
  test(`${layout} palette ${preset}: distinct home, shelf/work return and Menu`, async ({ page }) => {
    await openReader(page, phone, 'owner', { layoutKey: `reader.layout.${layout}.v1`, worksOverride: works,
      presentationSurfaces: resolveReaderPresentationV2(READER_PRESETS_V2[preset]) });
    await page.addStyleTag({ content: '.rora-verse-runtime { --verse-safe-top: 36px; --verse-safe-bottom: 48px; }' });
    await expect(page.locator('.rd-reader-phone')).toHaveAttribute('data-reader-layout', layout);
    await expect(page.locator('.rora-cmd-launcher')).toBeHidden();
    if (layout === 'reading_room') {
      await expect(page.getByRole('heading', { name: 'Rooms', exact: true })).toBeVisible();
      await expect(page.locator('.rd-edition-lead')).toHaveCount(0);
      await page.locator('.rd-room-topics button').filter({ hasText: 'Essays' }).click();
      await expect(page.getByRole('heading', { name: 'Essays', exact: true })).toBeVisible();
    } else {
      await expect(page.locator('.rd-edition-lead h1')).toHaveText('A place for thought 1');
      await expect(page.getByRole('button', { name: 'Begin reading', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Also in this edition', exact: true })).toBeVisible();
      await page.locator('.rd-topics button[title="Essays"]').click();
    }
    const scroller = page.locator('.rd-reader-phone .rd-scroll');
    await scroller.evaluate(el => { el.scrollTop = 580; });
    const target = page.locator('.rd-work-open').nth(3);
    await target.scrollIntoViewIfNeeded();
    const before = await scroller.evaluate(el => el.scrollTop);
    await target.click();
    await expect(page.locator('.rd-continuous')).toBeVisible();
    await expect.poll(() => scroller.evaluate(el => el.scrollTop)).toBe(0);
    await page.locator('[data-role="reader-back"]').click();
    await expect.poll(() => scroller.evaluate((el, saved) => Math.abs(el.scrollTop - saved), before)).toBeLessThan(2);
    await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
    await expect(page.locator('.v-command-panel-index-exit')).toHaveText('Exit Verse');
    await page.locator('.v-command-panel-section-btn[data-section="recipe"]').click();
    await expect(page.getByRole('button', { name: /Publish a new work/ })).toBeVisible();
    await page.getByRole('button', { name: /Publish a new work/ }).click();
    await expect(page.getByLabel('Title', { exact: true })).toBeVisible();
  });
  test(`${layout} palette ${preset}: member, large text and new input containment`, async ({ page }) => {
    await openReader(page, phone, 'member', { layoutKey: `reader.layout.${layout}.v1`, worksOverride: works,
      presentationSurfaces: resolveReaderPresentationV2(READER_PRESETS_V2[preset]) });
    await page.evaluate(() => { document.documentElement.style.webkitTextSizeAdjust = '200%'; });
    const bounds = await page.locator('.rd-phone-page').evaluate(el => {
      const r = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll('h1,h2,button')).filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.left < r.left - 1 || b.right > r.right + 1); }).map(e => e.textContent);
    });
    expect(bounds).toEqual([]);
    await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
    await expect(page.locator('[data-command-id="reader:new-work"]')).toHaveCount(0);
    await expect(page.locator('.v-command-panel-index-exit')).toBeVisible();
  });
}

for (const [id, search, selector] of [
  ['reader:edit-profile','Edit archive identity','#rd-identity-title'],
  ['reader:edit-curator','Edit curator profile','[role="dialog"]'],
  ['reader:open-references','Reference Shelf','.rd-phone-heading h1'],
  ['reader:add-reference','Add a reference','[data-role="resource-create-link-form"]'],
  ['reader:open-curator','Curator page','[data-role="curator-profile"]'],
  ['reader:feature-work','Choose a featured work','.rd-phone-heading h1'],
  ['reader:view-setup','setup checklist','[data-section="setup"].v-command-panel-content'],
  ['reader:stats','archive analytics','[data-section="analytics"].v-command-panel-content'],
] as const) test(`Reader task destination ${id}`, async ({ page }) => {
  await openReader(page, phone, 'owner', { layoutKey: 'reader.layout.reading_room.v1' });
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.getByRole('textbox', { name: /Search/i }).fill(search);
  await page.locator(`[data-command-id="${id}"]`).first().click();
  await expect(page.locator(selector).first()).toBeVisible();
  if(id === 'reader:feature-work') await expect(page.locator(selector).first()).toHaveText('All works');
  if(id === 'reader:stats') {
    await expect(page.locator('[data-role="telemetry-read-unavailable"]').first()).toContainText('This information could not be loaded');
    await expect(page.locator('[data-role="telemetry-read-unavailable"]').first()).not.toContainText('Telemetry returned');
  }
});

for (const code of ['invalid_media_bytes', 'unsupported_media_type', 'file_too_large']) test(`Q10 group avatar ${code}: definite refusal clears only local file`, async ({ page }) => {
  await openReader(page, phone, 'owner');
  const writes: string[] = []; let reads=0;
  await page.route('**/rora/main/messages/threads/fixture-group/group', async route => {
    if (route.request().method() === 'PATCH') {
      writes.push(route.request().postData() || '');
      return route.fulfill({status:400,json:{code,reason:'content_inspection'}});
    }
    reads++; return route.fulfill({json:{thread:{title:writes.length?'Saved name':'Fixture group',description:'Preserved description',viewerRole:'owner',members:[]}}});
  });
  await page.evaluate(async () => {
    const {default: React} = await import('/node_modules/.vite/deps/react.js');
    const {default: {createRoot}} = await import('/node_modules/.vite/deps/react-dom_client.js');
    const {default: Group} = await import('/src/main/messages/components/GroupManageModal.jsx');
    const nativeModule = await (await fetch('/src/platform/NativeFileInput.jsx')).text();
    const routerUrl = nativeModule.match(/from "([^"]*\/react-router\.js[^"]*)"/)[1];
    const {MemoryRouter} = await import(routerUrl);
    createRoot(document.body.appendChild(document.createElement('div'))).render(React.createElement(MemoryRouter,null,React.createElement(Group,{open:true,threadId:'fixture-group',viewerId:1001,onClose:()=>{}})));
  });
  await page.getByRole('button',{name:'Edit group details'}).click();
  await page.locator('.main-group-modal input[type="file"]').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid fixture bytes')});
  await page.getByLabel('Group name').fill('Saved name');
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await expect(page.getByText("this file can't be used",{exact:true})).toBeVisible();
  await expect(page.getByLabel('Group name')).toHaveValue('Saved name'); expect(reads).toBe(2);
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  expect(writes).toHaveLength(2);
  expect(writes[0]).toContain('filename="bad.png"');
  expect(writes[1]).not.toContain('filename=');
});

test('Q10 profile media: refused selection cleared, existing profile retained', async ({ page }) => {
  const {mockAuthenticatedApi,waitForAppReady} = await import('./helpers');
  await page.setViewportSize(phone); await mockAuthenticatedApi(page);
  await page.route('**/rora/main/profile/**', route => route.fulfill({json: {
    userId:1001,canonicalUsername:'visual_user',isPrivate:false,
    core:{userId:1001,username:'visual_user',name:'Visual User',bio:'Retained biography',profileVisibility:'public'},
    banner:{},viewerRelation:'self',friends:{totalCount:0,friends:[]},publicCounts:{},subaccounts:[],content:{items:[],hasMore:false},savedContent:{items:[]},activity:{}
  }}));
  let writes=0;
  await page.route('**/rora/main/updateProfile', route => {writes++;return route.fulfill({status:400,json:{code:'invalid_media_bytes',reason:'content_inspection'}});});
  await page.goto('/profile/visual_user');await waitForAppReady(page,'.main-profile-section.is-phone-profile');
  await page.getByRole('button',{name:'Edit profile',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Edit profile visuals'});
  await dialog.locator('input[type="file"]').first().setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid fixture bytes')});
  await dialog.getByRole('button',{name:'Save changes',exact:true}).click();
  await expect(page.getByText("this file can't be used",{exact:true})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Save changes',exact:true})).toBeDisabled();
  expect(writes).toBe(1);
  await expect(dialog.getByText('Retained biography',{exact:true})).toBeAttached();
});



test('Reading Room failed works read stays a failed read on its index', async ({page}) => {
  await openReader(page, phone, 'owner', {layoutKey:'reader.layout.reading_room.v1',worksFail:true});
  await expect(page.getByText('The works index could not be loaded',{exact:true})).toBeVisible();
  await expect(page.getByText('Topics will appear here as works are published.')).toHaveCount(0);
});
test('Broadsheet featured-work command opens its catalogue list', async ({page}) => {
  await openReader(page, phone, 'owner', {layoutKey:'reader.layout.broadsheet.v1'});
  await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
  await page.getByRole('textbox',{name:/Search/i}).fill('Choose a featured work');
  await page.locator('[data-command-id="reader:feature-work"]').first().click();
  await expect(page.locator('.rd-phone-heading h1')).toHaveText('All works');
  await expect(page.locator('.rd-work-open').first()).toBeVisible();
});

test('Q10 group created with refused avatar: show refusal and hand off the created group once', async ({page}) => {
  await openReader(page,phone,'owner');let writes=0;
  await page.route('**/rora/main/messages/group',route=>{writes++;return route.fulfill({status:201,json:{threadId:77,avatar:{admission:{state:'refused',reasonCode:'invalid_media_bytes'}}}});});
  await page.evaluate(async()=>{
    const {default:React}=await import('/node_modules/.vite/deps/react.js');
    const {default:{createRoot}}=await import('/node_modules/.vite/deps/react-dom_client.js');
    const nativeModule=await(await fetch('/src/platform/NativeFileInput.jsx')).text();
    const {MemoryRouter}=await import(nativeModule.match(/from "([^"]*\/react-router\.js[^"]*)"/)[1]);
    const {default:Group}=await import('/src/main/messages/components/GroupCreateModal.jsx');
    (window as any).__created=[];
    createRoot(document.body.appendChild(document.createElement('div'))).render(React.createElement(MemoryRouter,null,React.createElement(Group,{open:true,contacts:[{id:2001,name:'Fixture friend'}],onClose:()=>{},onCreated:(id:number)=>(window as any).__created.push(id)})));
  });
  await page.getByLabel('Group name').fill('Fixture group');
  await page.locator('.main-group-picker-row').click();
  await page.locator('.main-group-modal input[type="file"]').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid fixture bytes')});
  await page.getByRole('button',{name:'Create group',exact:true}).click();
  await expect(page.getByText("this file can't be used",{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>(window as any).__created)).toEqual([77]);expect(writes).toBe(1);
});

test('Resources quietly refresh and retain an open draft; access loss removes retained rows', async ({ page }) => {
  await openReader(page, phone, 'owner', { layoutKey: 'reader.layout.reading_room.v1' });
  let reads = 0; let denied = false;
  await page.route('**/verses/**/resources**', route => {
    reads++;
    return denied ? route.fulfill({ status: 403, json: { code: 'FORBIDDEN', message: 'Access changed' } })
      : route.fulfill({ json: { resources: [{ id: 'fixture-ref', title: 'Retained reference', resourceType: 'link', status: 'active', visibility: 'members', url: 'https://example.test' }], viewer: { canCreate: true, canManage: true } } });
  });
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.locator('[data-section="resources"].v-command-panel-section-btn').click();
  await expect(page.locator('[data-role="resource-row"]')).toContainText('Retained reference');
  await expect(page.locator('[data-role="resource-refresh"]')).toHaveCount(0);
  const loaded = reads;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(() => reads).toBeGreaterThan(loaded);
  await page.locator('[data-role="resource-create-link"]').click();
  await page.locator('[data-role="resource-title-input"]').fill('Unsent reference');
  const editing = reads;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('[data-role="resource-title-input"]')).toHaveValue('Unsent reference');
  expect(reads).toBe(editing);
  await page.getByRole('button', { name: 'Close create form' }).click();
  denied = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('[data-role="resource-row"]')).toHaveCount(0);
  await expect(page.locator('[data-role="resource-create-link"]')).toHaveCount(0);
  await expect(page.locator('[data-role="resource-library-error"], [data-role="resource-library-unavailable"]')).toBeVisible();
});

for (const layout of ['reading_room', 'broadsheet']) test(`${layout}: enlarged composer contains visibility controls and native root exits`, async ({ page }) => {
  await openReader(page, phone, 'owner', { layoutKey: `reader.layout.${layout}.v1`, presentationSurfaces: resolveReaderPresentationV2(READER_PRESETS_V2[1]) });
  await page.evaluate(() => { document.documentElement.style.webkitTextSizeAdjust = '200%'; });
  const navOverflow = await page.locator('.rd-reader-phone .rd-nav button').evaluateAll(elements => elements.filter(el => el.getBoundingClientRect().right > innerWidth + 1).map(el => el.textContent));
  expect(navOverflow).toEqual([]);
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.locator('[data-section="recipe"].v-command-panel-section-btn').click();
  await page.locator('[data-command-id="reader:new-work"]').click();
  const overflow = await page.locator('.rd-compose').evaluate(el => {
    const parent = el.getBoundingClientRect();
    return [...el.querySelectorAll('button,input,textarea')].filter(e => { const r=e.getBoundingClientRect(); return r.width > 2 && (r.left < parent.left - 1 || r.right > parent.right + 1); }).map(e=>e.textContent);
  });
  expect(overflow).toEqual([]);
  await page.locator('.rd-cactions button').first().click();
  await page.evaluate(async () => { const { dismissNativeTop } = await import('/src/platform/backStack.js'); if (!dismissNativeTop()) throw new Error('Missing root Back layer'); });
  await expect(page).not.toHaveURL(/\/verse\//);
});

test('Reading Room enlarged ordinals keep one line and leave room for their labels', async ({ page }) => {
  await openReader(page, phone, 'owner', { layoutKey: 'reader.layout.reading_room.v1' });
  await page.evaluate(() => { document.documentElement.style.webkitTextSizeAdjust = '200%'; });
  const rows = await page.locator('.rd-room-number').evaluateAll(elements => elements.map(el => {
    const style = getComputedStyle(el); const number = el.getBoundingClientRect(); const label = el.nextElementSibling.getBoundingClientRect();
    return { lines: number.height / parseFloat(style.lineHeight), right: number.right, labelLeft: label.left };
  }));
  expect(rows).toHaveLength(3);
  for (const row of rows) { expect(row.lines).toBeLessThan(1.1); expect(row.right).toBeLessThan(row.labelLeft); }
});
