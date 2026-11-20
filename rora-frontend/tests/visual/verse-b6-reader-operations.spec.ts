import {expect,test} from '@playwright/test';
import {openReader,VERSE_ID,SLUG} from './reader-stabilization.fixture';

test.use({isMobile:true,hasTouch:true});
test.beforeEach(async({page})=>page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort()));
for(const layout of ['ink_archive','reading_room','broadsheet']) for(const role of ['owner','member','custom'] as const) {
  test(`${layout} ${role}: authority, discussion, saved work and profile`,async({page})=>{
    await openReader(page,{width:384,height:832},role,{layoutKey:`reader.layout.${layout}.v1`});
    await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
    if(role==='owner') await page.locator('[data-role="command-panel-input"]').fill('Publish a new work');
    await expect(page.locator('[data-command-id="reader:new-work"]')).toHaveCount(role==='owner'?1:0);
    // A custom role is not an owner. The server's capabilities, not its label,
    // govern work management; it retains its own persona and participation.
    let discussion:any[]=[];const writes:any[]=[];
    await page.route(`**/verses/${VERSE_ID}/reader/works/9001/discussion**`,async route=>{
      if(route.request().method()==='POST'){
        const body=route.request().postDataJSON();writes.push(body);
        discussion=[{id:'7011',text:body.text,author:{subaccountId:role==='owner'?'9001':'9002',displayName:'Fixture persona'},replies:[],createdAt:'2026-10-21T00:00:00Z'}];
        return route.fulfill({json:{ok:true,comment:discussion[0]}});
      }
      return route.fulfill({json:{ok:true,threads:discussion,nextCursor:null,capabilities:{canComment:true,canReply:true}}});
    });
    await page.goto(`/verse/${SLUG}/feed?work=9001`);
    await expect(page.locator('.rd-readerview h1')).toHaveText('Open Methods in Quiet Systems');
    await page.getByRole('button',{name:'More',exact:true}).click();
    await expect(page.getByRole('button',{name:'Edit work',exact:true})).toHaveCount(role==='owner'?1:0);
    await expect(page.getByRole('button',{name:'Delete work',exact:true})).toHaveCount(role==='owner'?1:0);
    // 2.2.19k (C3/C6): the save stat carries its count in its name.
    await page.getByRole('button',{name:/^Save work/}).click();
    await expect(page.getByRole('button',{name:/^Remove from Saved/})).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'Close Reading options',exact:true}).click();
    await page.getByRole('button',{name:'Discuss',exact:true}).click();
    await page.getByLabel('Add to the discussion',{exact:true}).fill('An isolated response.');
    await page.getByRole('button',{name:'Send discussion entry',exact:true}).click();
    await expect(page.locator('.rd-discussion')).toContainText('An isolated response.');expect(writes).toHaveLength(1);
    await page.getByRole('button',{name:'Fixture persona',exact:true}).click();
    const dialog=page.getByRole('dialog');await expect(dialog).toContainText('Saved works');
    if(role!=='owner'){
      await dialog.getByRole('button',{name:'Edit profile',exact:true}).click();
      await dialog.getByLabel('Display name',{exact:true}).fill('Changed Reader persona');
      await dialog.getByRole('button',{name:'Save profile',exact:true}).click();
      await expect(page.getByRole('dialog',{name:'Changed Reader persona'})).toBeVisible();
    }
  });
}

for(const layout of ['ink_archive','reading_room','broadsheet']) test(`${layout}: failed save retains unsaved state, work conflict retains draft`,async({page})=>{
  await openReader(page,{width:384,height:832},'owner',{layoutKey:`reader.layout.${layout}.v1`,mutationStatus:409});
  let saves=0;
  await page.route(`**/verses/${VERSE_ID}/reader/works/9001/save`,route=>{saves++;return route.fulfill({status:503,json:{error:'Saved works are temporarily unavailable.'}});});
  await page.goto(`/verse/${SLUG}/feed?work=9001`);
  await page.getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('button',{name:'Save work',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save work',exact:true})).toHaveAttribute('aria-pressed','false');expect(saves).toBe(1);
  await page.getByRole('button',{name:'Edit work',exact:true}).click();
  await page.getByLabel('Title',{exact:true}).fill('Kept local correction');
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Kept local correction');
  // 2.2.19h: the Reader composer's error is a 5-second Rora toast.
  await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: 'changed', visible: true }).first()).toBeVisible();
});

for(const layout of ['ink_archive','reading_room','broadsheet']) test(`${layout}: owner lifecycle uses versioned canonical operations`,async({page})=>{
  await openReader(page,{width:384,height:832},'owner',{layoutKey:`reader.layout.${layout}.v1`},'?work=9001');
  const mutations:any[]=[];
  page.on('request',r=>{if(r.method()!=='GET'&&/\/reader\/works\/\d+(?:\/(feature|archive|restore))?$/.test(new URL(r.url()).pathname))mutations.push({method:r.method(),path:new URL(r.url()).pathname,body:r.postDataJSON()});});
  const more=()=>page.getByRole('button',{name:'More',exact:true}).click();
  await more();await page.getByRole('button',{name:'Unfeature work',exact:true}).click();
  await expect(page.locator('[data-role="reader-notice"]')).toContainText('Work unfeatured.');
  await more();await page.getByRole('button',{name:'Edit work',exact:true}).click();
  await page.getByLabel('Title',{exact:true}).fill('Revised fixture title');
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await expect(page.locator('.rd-readerview h1')).toHaveText('Revised fixture title');
  await more();await page.getByRole('button',{name:'Archive work',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Archive work',exact:true}).click();
  await expect(page.locator('[data-role="reader-notice"]')).toContainText('Work archived. It can be restored from Archived.');
  await page.goto(`/verse/${SLUG}/feed?work=9101`);
  await more();await page.getByRole('button',{name:'Restore work',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Restore work',exact:true}).click();
  await expect(page.locator('[data-role="reader-notice"]')).toContainText('Work restored to the published archive.');
  await page.goto(`/verse/${SLUG}/feed?work=9001`);
  await more();await page.getByRole('button',{name:'Delete work',exact:true}).click();
  await page.getByRole('alertdialog').getByRole('button',{name:'Delete permanently',exact:true}).click();
  await expect(page.locator('[data-role="reader-notice"]')).toContainText('Work permanently deleted.');
  expect(mutations.map(x=>x.method)).toEqual(['POST','PATCH','POST','POST','DELETE']);
  for(const m of mutations)expect(m.body.expectedUpdatedAt).toBeTruthy();
  for(const m of mutations.filter(x=>x.method==='POST'))expect(m.body.idempotencyKey).toMatch(/^[a-f0-9-]{36}$/);
});

for(const layout of ['ink_archive','reading_room','broadsheet']) test(`${layout}: resource creation partial outcome, edit failure and removal remain truthful`,async({page})=>{
  await openReader(page,{width:384,height:832},'owner',{layoutKey:`reader.layout.${layout}.v1`});
  let item:any=null;let rejectEdit=true;const writes:string[]=[];const cleanup=layout==='ink_archive'?'cleanup_retry_required':layout==='reading_room'?'retained_current_reference':'deleted';
  await page.route(`**/verses/${VERSE_ID}/resources**`,async route=>{
    const method=route.request().method(), path=new URL(route.request().url()).pathname;
    if(method==='POST') {writes.push(method);item={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',title:route.request().postDataJSON().title,resourceType:'link',url:'https://example.test/source',status:'active',visibility:'members'};return route.fulfill({json:{resource:item,outcome:{state:'partially_applied',message:'Created in the library; placement could not be attached.',reason:'ATTACH_FAILED'}}});}
    if(method==='PATCH'){writes.push(method);if(rejectEdit)return route.fulfill({status:503,json:{error:'Resource changes could not be saved.'}});item={...item,...route.request().postDataJSON()};return route.fulfill({json:{resource:item}});}
    if(method==='DELETE'){writes.push(method);item=null;return route.fulfill({json:{removal:{state:'removed_from_library',storedBytes:cleanup,placementLinks:cleanup==='cleanup_retry_required'?cleanup:'deleted'}}});}
    return route.fulfill({json:path.endsWith('/links')?{links:[]}:path.endsWith('/resources')?{resources:item?[item]:[],viewer:{canCreate:true,canManage:true}}:{resource:item}});
  });
  await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();
  await page.locator('[data-section="resources"].v-command-panel-section-btn').click();
  await page.locator('[data-role="resource-create-link"]').click();
  await page.locator('[data-role="resource-title-input"]').fill('New reference');
  await page.locator('[data-role="resource-url-input"]').fill('https://example.test/source');
  await page.locator('[data-role="resource-form-submit"]').click();
  await expect(page.locator('.v-command-panel-resources')).toContainText('Created in the library; placement could not be attached.');
  await page.getByRole('button',{name:'Edit resource',exact:true}).click();
  await page.locator('[data-role="resource-edit-form"]').getByLabel('Title',{exact:true}).fill('Retained local edit');
  await page.getByRole('button',{name:'Save resource',exact:true}).click();
  await expect(page.locator('[data-role="resource-edit-form"]').getByLabel('Title',{exact:true})).toHaveValue('Retained local edit');
  expect(item.title).toBe('New reference');await page.getByRole('dialog',{name:'Rora is temporarily unavailable'}).getByRole('button',{name:'Close',exact:true}).click();rejectEdit=false;
  await page.getByRole('button',{name:'Save resource',exact:true}).click();
  await expect(page.locator('[data-role="resource-edit-form"]')).toHaveCount(0);expect(item.title).toBe('Retained local edit');
  await page.locator('[data-role="resource-delete"]').click();await page.getByRole('alertdialog').getByRole('button',{name:'Yes, do it',exact:true}).click();
  await expect(page.locator('.v-command-panel-resources')).toContainText(cleanup==='cleanup_retry_required'?'File and placement cleanup is still pending.':cleanup==='retained_current_reference'?'A file still used elsewhere was kept.':'Its stored file was deleted.');
  expect(writes).toEqual(['POST','PATCH','PATCH','DELETE']);
});
