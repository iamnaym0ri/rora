import { test, expect, type Page, type Route } from '@playwright/test';
import { mockAuthenticatedApi, waitForAppReady } from './helpers';
test.use({ actionTimeout: 15000 });
const json=(route:Route,body:unknown,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
const verse=(id:number,name:string,date:string|null)=>({verse_id:id,slug:`fixture-${id}`,template_key:'aesthetic_club',name,created_at:date,status:'active',visibility:'public',description:'Synthetic test Verse',showcase:{title:name,description:'Synthetic test Verse',stats:[]}});

async function hubFixture(page:Page) {
  await mockAuthenticatedApi(page);
  const data={owned:[verse(701,'Older favourite','2020-01-01'),verse(702,'New ordinary','2026-09-01')],favs:new Set<number>([701]),reads:0,fail:false,failCreate:false,nextId:705};
  await page.route('**/verses/mine**',route=>{data.reads++;return json(route,{owned:data.owned});});
  await page.route('**/rora/main/verses/hub',route=>json(route,{joined:[],directory:[],recommended:[],settingsContext:{favouriteVerseIds:[...data.favs]},buckets:{}}));
  await page.route('**/rora/main/verses/favourite',route=>{
    const body=route.request().postDataJSON();
    if(data.fail)return json(route,{message:'Fixture write failure'},500);
    if(body.favourited)data.favs.add(body.verseId);else data.favs.delete(body.verseId);
    return json(route,{favourited:body.favourited,favouriteVerseIds:[...data.favs],favouriteVerseOrder:[]});
  });
  await page.route('**/verses/resolve/**',route=>json(route,{},404));
  await page.route('**/verses/generate',route=>{
    const body=route.request().postDataJSON();
    if(data.failCreate)return json(route,{code:'generation_unavailable'},503);
    const id=data.nextId++;
    if(body.replacesVerseId)data.owned=data.owned.filter(row=>row.verse_id!==body.replacesVerseId);
    data.owned.push(verse(id,body.name,'2026-09-12'));
    return json(route,{verseId:id,slug:`fixture-${id}`,navigateTo:`/verse/fixture-${id}`,recipeId:'editorial_journal.reader',recipeKey:'reader',recipeLabel:'Reader',choices:{},summary:{name:body.name,scaffold:[]}});
  });
  return data;
}

test('cached My Verses updates after real assembly UI; favourite rollback, persistence and chronology',async({page},info)=>{
  await page.setViewportSize({width:1440,height:1000});const data=await hubFixture(page);
  await page.goto('/main/verses');await waitForAppReady(page,'.main-verses-section');
  await page.getByRole('button',{name:'My Verses',exact:true}).click();
  const title=page.locator('.main-myverses-showcaseHeroTitleWrap h3');
  await expect(title).toHaveText('Older favourite');
  await page.getByRole('button',{name:'Unfavourite Older favourite',exact:true}).click();
  await expect(title).toHaveText('New ordinary');
  data.fail=true;await page.getByRole('button',{name:'Favourite New ordinary',exact:true}).click();
  await expect(page.getByRole('button',{name:'Favourite New ordinary',exact:true})).toHaveAttribute('aria-pressed','false');
  data.fail=false;
  await page.getByRole('button',{name:'Create a Verse',exact:true}).click();
  const panel=page.getByTestId('verse-generate');await expect(panel).toBeVisible();
  await panel.locator('.vg-row input').first().fill('Fresh durable Verse');
  await panel.locator('textarea').fill('A quiet archive for field notes, essays and letters about the changing coast.');
  await expect(panel.locator('.vg-hint .is-ok')).toHaveText('Available');
  data.failCreate=true;await panel.getByRole('button',{name:'Assemble my Verse',exact:true}).click();
  await expect(panel.getByText('Verse assembly is not available right now. Try again in a moment.')).toBeVisible();
  expect(data.owned).toHaveLength(2);data.failCreate=false;
  await panel.getByRole('button',{name:'Assemble my Verse',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Assemble a different version'})).toBeVisible();
  const firstId=data.owned.at(-1)!.verse_id;
  await panel.getByRole('button',{name:'Assemble a different version'}).click();
  await expect.poll(()=>data.owned.at(-1)!.verse_id).not.toBe(firstId);
  await expect(panel.getByRole('button',{name:'Assemble a different version'})).toBeVisible({timeout:15000});
  expect(data.owned).toHaveLength(3);
  await panel.getByRole('button',{name:'Close',exact:true}).click();
  await expect(title).toHaveText('Fresh durable Verse');
  await page.getByRole('button',{name:'Favourite Fresh durable Verse',exact:true}).click();
  await expect(page.getByRole('button',{name:'Unfavourite Fresh durable Verse',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.reload();await page.getByRole('button',{name:'My Verses',exact:true}).click();
  await expect(title).toHaveText('Fresh durable Verse');expect(data.reads).toBeGreaterThan(2);
  await expect(page.locator('.main-verses-section')).not.toHaveClass(/is-tab-transitioning/);
  await expect(page.getByRole('button',{name:'Unfavourite Fresh durable Verse',exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('hub-after.png'),animations:'disabled'});
});

test('an older in-flight owned response cannot remove a new durable Verse',async({page})=>{
  const data=await hubFixture(page);let release:()=>void=()=>{};let began:()=>void=()=>{};
  const started=new Promise<void>(r=>{began=r;});const pending=new Promise<void>(r=>{release=r;});let first=true;
  await page.route('**/verses/mine**',async route=>{
    if(first){first=false;const old=[...data.owned];began();await pending;return json(route,{owned:old});}
    return json(route,{owned:data.owned});
  });
  await page.goto('/main/verses');await page.getByRole('button',{name:'My Verses',exact:true}).click();await started;
  data.favs.clear();data.owned.push(verse(999,'Race winner','2026-09-12'));
  await page.evaluate(()=>window.dispatchEvent(new Event('rora:verse-hub-changed')));
  await expect(page.locator('.main-myverses-showcaseHeroTitleWrap h3')).toHaveText('Race winner');release();
  await expect(page.locator('.main-myverses-showcaseHeroTitleWrap h3')).toHaveText('Race winner');
});

test('Discord redirect refetch wins over old hydration; refresh and disconnect agree with durable API',async({page},info)=>{
  await mockAuthenticatedApi(page);let linked=true,reads=0;let release:()=>void=()=>{};
  const pending=new Promise<void>(r=>{release=r;});
  const providers=()=>({google:{connected:false},discord:{connected:linked,connectedAt:'2026-09-12',accountId:'111111111111111111'}});
  await page.route('**/rora/main/auth/connect/status',async route=>{
    reads++;if(reads===1){await pending;return json(route,{providers:{google:{connected:false},discord:{connected:false}}});}
    return json(route,{providers:providers()});
  });
  await page.route('**/rora/main/auth/connect/discord/disconnect',route=>{linked=false;return json(route,{provider:'discord',message:'Discord disconnected.'});});
  await page.goto('/settings?connected=discord');
  const card=page.locator('#settings-connected-accounts');
  const discord=card.locator('.main-settings-row').filter({has:page.getByText('Discord',{exact:true})});
  await expect(discord.getByRole('button',{name:'Disconnect',exact:true})).toBeVisible();release();
  await expect(discord.locator('.main-settings-connected-status')).toHaveText('Connected');
  await expect(page).not.toHaveURL(/connected=/);
  await page.reload();await expect(discord.locator('.main-settings-connected-status')).toHaveText('Connected');
  await discord.getByRole('button',{name:'Disconnect',exact:true}).click();
  await discord.getByLabel('Enter your password to disconnect Discord').fill('fixture-only');
  await discord.getByRole('button',{name:'Disconnect Discord',exact:true}).click();
  await expect(discord.locator('.main-settings-connected-status')).toHaveText('Not connected');
  await page.route('**/rora/main/auth/connect/discord/start',async route=>{linked=true;return route.fulfill({status:302,headers:{location:'http://127.0.0.1:4173/settings?connected=discord'},body:''});});
  await discord.getByRole('button',{name:'Connect',exact:true}).click();
  await expect(discord.locator('.main-settings-connected-status')).toHaveText('Connected');
  await card.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('discord-after.png')});
});

test('unverified callback and status failure do not claim a saved connection',async({page})=>{
  await mockAuthenticatedApi(page);let fail=false;
  await page.route('**/rora/main/auth/connect/status',route=>json(route,fail?{message:'Fixture unavailable'}:{providers:{google:{connected:false},discord:{connected:false}}},fail?503:200));
  await page.goto('/settings?connected=discord');
  await expect(page.getByText('The connection was not saved. Connect again to retry.')).toBeVisible();
  fail=true;await page.reload();
  await expect(page.locator('#settings-connected-accounts').getByText('Unavailable',{exact:true})).toHaveCount(2);
});

test('phone My and Joined lists share chronology, pins, private favourites and search',async({page},info)=>{
 await page.setViewportSize({width:390,height:844});const data=await hubFixture(page);
 const joined=[{verseId:801,verseType:'aesthetics',title:'System default',isPredefined:true,joinedAt:'2020-01-01'},
 {verseId:802,verseType:'joined-old',title:'Old joined favourite',isPredefined:false,joinedAt:'2020-01-01'},
 {verseId:803,verseType:'joined-new',title:'Newest joined',isPredefined:false,joinedAt:'2026-09-12'}];
 await page.route('**/rora/main/verses/hub',route=>json(route,{joined,directory:[],recommended:[],buckets:{},settingsContext:{defaultVerse:'aesthetics',favouriteVerseIds:[701,802]}}));
 await page.goto('/main/verses');await waitForAppReady(page,'.main-verses-mobile-list');
 await expect(page.locator('.main-verses-mobile-card-copy strong')).toHaveText(['✨ Aesthetics Verse ✨','Old joined favourite','Newest joined']);
 await page.getByRole('tab',{name:'Owned',exact:true}).click();
 await expect(page.locator('.main-verses-mobile-card-copy strong')).toHaveText(['Older favourite','New ordinary']);
 await page.screenshot({path:info.outputPath('hub-phone.png'),animations:'disabled'});
 expect(data.owned).toHaveLength(2);
 await page.getByRole('tab',{name:'Create',exact:true}).click();
 const panel=page.getByTestId('verse-generate');await expect(panel).toBeVisible();
 await panel.locator('.vg-row input').first().fill('Phone creation');
 await panel.locator('textarea').fill('A quiet archive for field notes, essays and letters about the changing coast.');
 await expect(panel.locator('.vg-hint .is-ok')).toHaveText('Available');
 await panel.getByRole('button',{name:'Assemble my Verse',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Assemble a different version'})).toBeVisible();
 await panel.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('tab',{name:'Owned',exact:true}).click();
 await expect(page.locator('.main-verses-mobile-card-copy strong')).toHaveText(['Older favourite','Phone creation','New ordinary']);
});

test('new browser session hydrates only the current account and restores its own persisted state',async({page})=>{
 await mockAuthenticatedApi(page);let userId=1001;
 await page.route('**/rora/main/me',route=>json(route,{user:{id:userId,username:`fixture_${userId}`,display_name:'Synthetic account'}}));
 await page.route('**/rora/main/auth/connect/status',route=>json(route,{providers:{google:{connected:false},discord:{connected:userId===1001,accountId:userId===1001?'111111111111111111':null}}}));
 await page.route('**/verses/mine**',route=>json(route,{owned:[verse(userId,userId===1001?'Account one Verse':'Account two Verse','2026-09-12')]}));
 await page.route('**/rora/main/verses/hub',route=>json(route,{joined:[],directory:[],recommended:[],buckets:{},settingsContext:{favouriteVerseIds:userId===1001?[1001]:[]}}));
 await page.goto('/settings');const card=page.locator('#settings-connected-accounts');
 const discord=card.locator('.main-settings-row').filter({has:page.getByText('Discord',{exact:true})});
 await expect(discord.locator('.main-settings-connected-status')).toHaveText('Connected');
 await page.context().clearCookies();userId=1002;await page.reload();
 await expect(discord.locator('.main-settings-connected-status')).toHaveText('Not connected');
 await page.goto('/main/verses');await page.getByRole('button',{name:'My Verses',exact:true}).click();
 await expect(page.locator('.main-myverses-showcaseHeroTitleWrap h3')).toHaveText('Account two Verse');
 await page.context().clearCookies();userId=1001;await page.reload();await page.getByRole('button',{name:'My Verses',exact:true}).click();
 await expect(page.getByRole('button',{name:'Unfavourite Account one Verse',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.goto('/settings');await expect(discord.locator('.main-settings-connected-status')).toHaveText('Connected');
});
