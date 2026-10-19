import { validatePatch } from '../roraArch/contracts/mainSettingsSchema.js';
import { beforeEach, expect, test, vi } from 'vitest';
import { resetMediaReferenceKeys } from '../mediaArch/mediaReference.js';
import { orderVerseCollection } from '../roraArch/contracts/verseCollectionOrder.js';
import { containedVerseIds } from '../verseSupportArch/verseContainmentGate.js';
import { ACCESS_CLASS, blockStatesFor } from '../verseSupportArch/verseAccessRegistry.js';
import { logger } from '../shared/logger.js';
const h = vi.hoisted(() => ({ rows: {}, excluded: new Set(), reads: [], fail: null }));
vi.mock('../shared/db.js', () => ({ supabase: { from(table) {
  const filters = []; let max = Infinity; let min = 0; let sort = null;
  h.reads.push(table);
  const q = { select() { return q; }, eq(k,v) { filters.push(r => r[k] === v); return q; },
    in(k,values) { filters.push(r => values.map(String).includes(String(r[k]))); return q; },
    range(a,b) { min = a; max = b + 1; return q; },
    neq(k,v) { filters.push(r => r[k] !== v); return q; },
    gt(k,v) { filters.push(r => Number(r[k]) > v); return q; }, not() { return q; },
    order(k) { sort = k; return q; }, limit(n) { max = n; return q; },
    then(resolve) { const rows = (h.rows[table] || []).filter(r => filters.every(f => f(r)));
      if (sort) rows.sort((a,b) => a[sort] - b[sort]);
      return Promise.resolve({ data: rows.slice(min,max), count: rows.length, error: h.fail === table ? new Error('fixture dependency failure') : null }).then(resolve); },
  }; return q;
} } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
vi.mock('../verseArch/designStudio/designStudioService.js', () => ({ designStudioService: {} }));
vi.mock('../verseArch/outreach/outreachDraftGuardInstance.js', () => ({ outreachDraftGuard: {
  filterRows: async rows => rows.filter(r => !h.excluded.has(r.verse_id)),
} }));
import { fetchDiscoverUserVerses } from '../verseArch/verseModel.js';
import { buildMembershipPayload } from '../roraArch/services/verseMembershipPayloadService.js';
import { projectShowcaseWork } from '../verseArch/recipes/showcaseRuntimeService.js';
const catalogRow = (id, over = {}) => ({ verse_id: id, slug: `verse-${id}`, status: 'active', visibility: 'public',
  template_key: 'aesthetic_club', compiled_payload: { name: `Verse ${id}`, manifest: { recipe: { key: 'reader' } } }, ...over });
beforeEach(() => { h.rows = {}; h.excluded = new Set(); h.reads = []; h.fail = null;
  vi.stubEnv('SUPABASE_URL','https://fixture.invalid');
  vi.stubEnv('RORA_TRUSTED_STORAGE_ORIGINS','https://tsghhaohnxlbdsrawsbc.supabase.co');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET','batch4-fixture-media-signing-key');
  resetMediaReferenceKeys();
  vi.stubEnv('RORA_PUBLIC_MEDIA_ORIGIN','https://api.rorasocial.com');
});
test('default then favourites earliest first, ties/unknown alphabetical, ID tie, unique, owned has no default bucket', () => {
  const rows = [{verseId:1,name:'z default'},{verseId:2,name:'B new'}, {verseId:3,name:'Z old'},
    {verseId:4,name:'a legacy'},{verseId:5,name:'Écho'}, {verseId:6,name:'echo'}, {verseId:7,name:'alpha'}, {verseId:1,name:'duplicate'}];
  const settings = {defaultVerseId:1,favouriteVerseIds:[1,2,3,4], favouriteVerseTimestamps:{'verse:2':'2026-01-02','verse:3':'2026-01-01'}};
  const joined = orderVerseCollection(rows,settings);
  expect(joined.map(r=>r.verseId)).toEqual([1,3,2,4,7,5,6]);
  expect(joined[3].favouritedAt).toBeNull();
  expect(orderVerseCollection(rows,settings,{owned:true}).map(r=>r.verseId)).toEqual([3,2,4,1,7,5,6]);
});
test('default/favourite never leaks across two instances with one template', () => {
  const rows = [1,2].map(verseId=>({verseId,verseType:'aesthetic_club',name:'Same'}));
  expect(orderVerseCollection(rows,{defaultVerseId:2,defaultVerse:'aesthetic_club',favouriteVerseIds:[1],favouriteVerses:['aesthetic_club']})
    .map(r=>[r.verseId,r.isDefault,r.isFavourite])).toEqual([[2,true,false],[1,false,true]]);
});
test('predefined keys use their own timestamp namespace', () => {
  const rows = [{verseId:1,isPredefined:true,verseKey:'aesthetics',name:'A'},{verseId:2,isPredefined:true,verseKey:'tech',name:'T'}];
  expect(orderVerseCollection(rows,{favouriteVerseIds:[2],favouriteVerseTimestamps:{'verse:2':'2026-01-01'}})[0]).toMatchObject({verseId:2,isFavourite:true});
  expect(orderVerseCollection(rows,{favouriteVerses:['aesthetics','tech'],favouriteVerseTimestamps:{'predefined:tech':'2026-01-01'}})
    .map(r=>r.verseId)).toEqual([2,1]);
});
test('catalog scans beyond 5000, filters before alphabetical pagination, no joined exclusion', async () => {
  h.rows.verses=Array.from({length:5101},(_,i)=>catalogRow(i+1000));
  h.rows.verses.push(catalogRow(8000,{compiled_payload:{name:'AAA last physical row',manifest:{recipe:{key:'reader'}}}}));
  const page=await fetchDiscoverUserVerses({limit:2,returnPage:true});
  expect(page.total).toBe(5102); expect(page.verses[0].verse_id).toBe(8000); expect(page.nextOffset).toBe(2);
  const searched=await fetchDiscoverUserVerses({query:'AAA last',returnPage:true});
  expect(searched.total).toBe(1);expect(searched.nextOffset).toBeNull();
  const second=await fetchDiscoverUserVerses({limit:2,offset:2,returnPage:true});
  expect(new Set([...page.verses,...second.verses].map(v=>v.verse_id)).size).toBe(4);
});
test('recipe shelves include invite-only/unlisted; terminal/draft/contained stay excluded and private metrics absent', async () => {
  h.rows.verses=[catalogRow(1),catalogRow(2,{visibility:'invite_only'}),catalogRow(3,{visibility:'unlisted'}),
    catalogRow(4,{status:'discarded'}),catalogRow(5),catalogRow(6)]; h.excluded.add(5);
  h.rows.verse_platform_containment=[{verse_id:6,state:'restricted'}];
  const page=await fetchDiscoverUserVerses({recipeKey:'reader',returnPage:true});
  expect(page.verses.map(r=>r.verse_id)).toEqual([1,2,3]); expect(page.verses[1].member_count).toBeNull();
  expect(page.verses[2]).toMatchObject({visibility:"unlisted",catalog_section:"public",join_mode:"link",member_count:null});
  expect((await fetchDiscoverUserVerses({section:'invite_only'})).map(r=>r.verse_id)).toEqual([2]);
});
test('positive legacy mapping only, recipe registry overrides missing manifest, duplicate names keep IDs', async () => {
  h.rows.verses=[catalogRow(145,{slug:'spiders',compiled_payload:{name:'Same'}}),catalogRow(900,{compiled_payload:{name:'Same'}}),
    catalogRow(901,{compiled_payload:{name:'Same'}})];
  h.rows.verse_recipe_instances=[{verse_id:901,recipe_key:'showcase_wall',status:'active'}];
  const page=await fetchDiscoverUserVerses({returnPage:true});
  expect(page.verses.map(r=>[r.verse_id,r.catalog_generation,r.recipe_key])).toEqual([[145,'first_generation',null],[900,'unknown',null],[901,'recipe','showcase_wall']]);
  expect((await fetchDiscoverUserVerses({section:'first_generation'})).map(r=>r.verse_id)).toEqual([145]);
});
test('recipe catalog dependency failure never claims a complete empty catalog', async () => {
  h.rows.verses=[catalogRow(1)];h.fail='verse_recipe_instances';
  await expect(fetchDiscoverUserVerses({returnPage:true})).rejects.toThrow('fixture dependency failure');
});

test('real containment helper string IDs exclude both states before catalog totals, search, sections and pagination', async () => {
  h.rows.verses = [
    ...[101,102,103,'104'].map(id => catalogRow(id, {
      visibility: Number(id) > 102 ? 'invite_only' : 'public',
      compiled_payload: {name:'Blocked needle',manifest:{recipe:{key:'reader'}}},
    })),
    catalogRow(105), catalogRow(106,{visibility:'invite_only'}),
    catalogRow(145,{slug:'spiders',compiled_payload:{name:'Blocked legacy'}}),
  ];
  h.rows.verse_platform_containment = [
    {verse_id:101,state:'restricted'}, {verse_id:'102',state:'quarantined'},
    {verse_id:'103',state:'restricted'}, {verse_id:104,state:'quarantined'},
    {verse_id:145,state:'restricted'},
  ];
  // Exercise the production helper; only its database boundary is replaced.
  expect(await containedVerseIds({states:blockStatesFor(ACCESS_CLASS.DISCOVERY)}))
    .toEqual(new Set(['101','102','103','104','145']));
  const first = await fetchDiscoverUserVerses({limit:1,returnPage:true});
  expect(first).toMatchObject({total:2,nextOffset:1});
  expect(first.verses.map(row=>row.verse_id)).toEqual([105]);
  const second = await fetchDiscoverUserVerses({limit:1,offset:1,returnPage:true});
  expect(second).toMatchObject({total:2,nextOffset:null});
  expect(second.verses.map(row=>row.verse_id)).toEqual([106]);
  for (const [section,id] of [['public',105],['invite_only',106]]) {
    const page = await fetchDiscoverUserVerses({section,recipeKey:'reader',limit:1,returnPage:true});
    expect(page).toMatchObject({total:1,nextOffset:null});
    expect(page.verses.map(row=>row.verse_id)).toEqual([id]);
  }
  for (const filters of [{query:'Blocked'}, {query:'verse-104'}, {section:'first_generation'}]) {
    expect(await fetchDiscoverUserVerses({...filters,limit:1,returnPage:true}))
      .toMatchObject({verses:[],total:0,nextOffset:null});
  }
});

test('containment-store read error retains the inherited logged fail-open exception', async () => {
  h.rows.verses = [catalogRow(101)];
  h.rows.verse_platform_containment = [{verse_id:101,state:'quarantined'}];
  h.fail = 'verse_platform_containment';
  const logged = vi.spyOn(logger,'error').mockImplementation(()=>{});
  try {
    const page = await fetchDiscoverUserVerses({returnPage:true});
    expect(page).toMatchObject({total:1,nextOffset:null});
    expect(page.verses.map(row=>row.verse_id)).toEqual([101]);
    expect(logged).toHaveBeenCalledWith(expect.objectContaining({context:'containment'}),
      'containment list unreadable — no Verse is being withheld from discovery');
  } finally { logged.mockRestore(); }
});
const counters = Object.fromEntries(['members','rooms','channels','posts','reports','accessRequests'].map(k=>[k,new Map()]));
const membership = (verse) => buildMembershipPayload({membership:{verse_id:91,role:'member'},
  verse:{verse_id:91,slug:'fixture',status:'active',template_key:'aesthetic_club',...verse},subaccount:{id:7},counters,
  verseMeta:{heroImageUrl:'https://template.invalid/template.jpg'}});
test('projected Overview banner preserves GIF and canonical surface outranks frozen builder', () => {
  const result=membership({surfaceAuthority:'canonical',builderSurface:{showcase:{browseAnimationUrl:'https://fixture.invalid/current.gif'}},
    builder_config:{showcase:{browseAnimationUrl:'https://fixture.invalid/stale.gif'}},heroUi:{browseAnimationUrl:'https://fixture.invalid/current.gif'}});
  expect(result.identity.carouselBackground).toEqual({kind:'banner',src:'https://fixture.invalid/current.gif'});
});
test('projected compiled UI supplies banner; hero fallback and black never borrow another Verse template', () => {
  expect(membership({heroUi:{browseAnimationUrl:'https://fixture.invalid/ui.gif'}}).identity.browseAnimationUrl).toBe('https://fixture.invalid/ui.gif');
  expect(membership({heroUi:{heroImageUrl:'https://fixture.invalid/hero.png'}}).identity.carouselBackground).toEqual({kind:'hero',src:'https://fixture.invalid/hero.png'});
  expect(membership({}).identity.carouselBackground).toEqual({kind:'black',src:null});
});
test('Showcase public legacy media projects trusted storage; protected legacy stays unavailable', () => {
  const row={id:91,user_id:7,visibility:'public',media:[{url:'https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/verse/self_verse/posts/7/fixture.png'}],metadata:{showcase:{kind:'work',title:'Fixture'}}};
  const ctx={verseId:90,userId:7,verse:{verse_id:90},viewerScope:'member'};
  const publicWork=projectShowcaseWork(ctx,row,null,null);
  expect(publicWork.image.kind).toBe('legacy_public');expect(publicWork.image.src).toMatch(/^https:\/\/api\.rorasocial\.com\/media\//);
  expect(projectShowcaseWork(ctx,{...row,visibility:'private'},null,null).image).toEqual({kind:'unavailable',reason:'legacy_protected'});
});

test('alphabetical page boundary stays deterministic across a 1005-row membership collection', () => {
  const rows=Array.from({length:1005},(_,i)=>({verseId:i+1,name:`Same name`,isPinned:i===500}));
  const ordered=orderVerseCollection(rows.reverse(),{defaultVerseId:1005,favouriteVerseIds:[1004],favouriteVerseTimestamps:{'verse:1004':'2026-01-01'}});
  expect(ordered.slice(0,4).map(r=>r.verseId)).toEqual([1005,1004,1,2]);
  expect(new Set(ordered.map(r=>r.verseId)).size).toBe(1005);
});

test('persisted drafts excluded even with creation flag off; unavailable draft catalog fails closed', async () => {
  vi.stubEnv('RORA_OUTREACH_DRAFTS_ENABLED','0');
  h.rows.verses=[catalogRow(1),catalogRow(2),catalogRow(3)];
  h.rows.verse_outreach_drafts=[{id:1,verse_id:1,status:'active'},{id:2,verse_id:null,verse_slug:'verse-2',status:'discarded'}];
  expect((await fetchDiscoverUserVerses({returnPage:true})).verses.map(r=>r.verse_id)).toEqual([3]);
  h.fail='verse_outreach_drafts';await expect(fetchDiscoverUserVerses({returnPage:true})).rejects.toThrow('fixture dependency failure');
});

test('ordinary settings patches cannot forge favourite chronology', () => {
  expect(validatePatch('verses',{favouriteVerseTimestamps:{'verse:1':'1990-01-01'}}).valid).toBe(false);
});


test('unlisted catalog metadata is narrow and first-generation overrides access section before pagination', async () => {
  h.rows.verses=[catalogRow(139,{slug:'music-verse',visibility:'unlisted',compiled_payload:{name:'Music'}}),
    catalogRow(219,{visibility:'unlisted',builder_config:{tagline:'hidden phrase',description:'private description',showcase:{heroImageUrl:'https://fixture.invalid/hero.png',browseAnimationUrl:'https://fixture.invalid/banner.gif',stats:[{value:999}],authorDescription:'not catalog',secret:'never'}}}),
    catalogRow(13,{slug:'phase8-public-1775434347968',compiled_payload:{name:'Old public'}})];
  const all=await fetchDiscoverUserVerses({returnPage:true});
  expect(all.total).toBe(3);
  const unlisted=all.verses.find(v=>v.verse_id===219);
  expect(unlisted).toMatchObject({visibility:'unlisted',catalog_section:'public',join_mode:'link',tagline:null,description:null,member_count:null,content_count:null,view_count:null});
  expect(unlisted.showcase).toEqual({heroImageUrl:'https://fixture.invalid/hero.png',browseAnimationUrl:'https://fixture.invalid/banner.gif'});
  expect((await fetchDiscoverUserVerses({query:'hidden phrase',returnPage:true})).total).toBe(0);
  const first=await fetchDiscoverUserVerses({section:'first_generation',limit:1,returnPage:true});
  expect(first).toMatchObject({total:2,nextOffset:1});
  expect(first.verses[0]).toMatchObject({catalog_section:'invite_only',join_mode:'invite_only'});
  // MAIN-B5 C5-12: `section` selects one exclusive Library shelf, so the two
  // first-generation rows are on the First generation shelf, not also Invite-only.
  expect((await fetchDiscoverUserVerses({section:'invite_only',returnPage:true})).total).toBe(0);
  expect((await fetchDiscoverUserVerses({section:'first_generation',returnPage:true})).verses.map(v=>v.library_section)).toEqual(['first_generation','first_generation']);
  expect((await fetchDiscoverUserVerses({section:'public',recipeKey:'reader',returnPage:true})).verses.map(v=>v.verse_id)).toEqual([219]);
});


test('catalog does not drop an active Verse for another visibility mode; unknown access stays narrow', async () => {
  vi.stubEnv('RORA_FOUNDING_ENABLED','1');
  h.rows.verses=[catalogRow(990,{visibility:'private',founding_at:'2026-01-01T00:00:00Z',builder_config:{description:'not catalog',showcase:{stats:['not catalog']}}})];
  const page=await fetchDiscoverUserVerses({section:'invite_only',returnPage:true});
  expect(page).toMatchObject({total:1,nextOffset:null});
  expect(page.verses[0]).toMatchObject({verse_id:990,visibility:'private',join_mode:'invite_only',description:null,founding_at:null,member_count:null,showcase:{}});
});


// B4-S18-R2: the operator data change (139 unlisted -> invite_only) keeps the
// owner's catalog-only presentation and search boundary.
test('formerly unlisted 139 stays catalog-only through the invite-only data change', async () => {
  vi.stubEnv('RORA_FOUNDING_ENABLED','1');
  const restricted={tagline:'restricted-tagline',description:'restricted-description',privacy:'unlisted',
    showcase:{heroImageUrl:'https://fixture.invalid/hero.png',browseAnimationUrl:'https://fixture.invalid/banner.gif',secret:'restricted-detail'}};
  const fixture=(visibility,privacy)=>[catalogRow(139,{slug:'music-verse',visibility,founding_at:'2026-01-01T00:00:00Z',
    compiled_payload:{name:'Music'},builder_config:{...restricted,privacy}}),
    catalogRow(13,{slug:'phase8-public-1775434347968',visibility:'invite_only',compiled_payload:{name:'Old public'},
      builder_config:{tagline:'listed tagline',description:'listed description'}})];
  for (const [visibility,privacy] of [['unlisted','unlisted'],['invite_only','invite_only']]) {
    h.rows.verses=fixture(visibility,privacy);
    const page=await fetchDiscoverUserVerses({returnPage:true});
    const music=page.verses.find(v=>v.verse_id===139);
    expect(music,visibility).toMatchObject({name:'Music',catalog_generation:'first_generation',catalog_section:'invite_only',
      join_mode:'invite_only',tagline:null,description:null,founding_at:null,member_count:null});
    expect(music.showcase,visibility).toEqual({heroImageUrl:'https://fixture.invalid/hero.png',browseAnimationUrl:'https://fixture.invalid/banner.gif'});
    expect((await fetchDiscoverUserVerses({query:'restricted-tagline',returnPage:true})).total,visibility).toBe(0);
    expect((await fetchDiscoverUserVerses({query:'music',returnPage:true})).verses.map(v=>v.verse_id),visibility).toEqual([139]);
    // MAIN-B5 C5-12: exclusive shelves (first-generation rows are not also Invite-only).
    expect((await fetchDiscoverUserVerses({section:'first_generation',returnPage:true})).verses.map(v=>v.verse_id).sort(),visibility).toEqual([13,139]);
    expect((await fetchDiscoverUserVerses({section:'invite_only',returnPage:true})).total,visibility).toBe(0);
  }
  // An already-listed invite-only Verse keeps its existing catalog presentation.
  expect(h.rows.verses[1] && (await fetchDiscoverUserVerses({query:'listed tagline',returnPage:true})).verses[0])
    .toMatchObject({verse_id:13,tagline:'listed tagline',description:'listed description'});
});

// MAIN-B5 C5-12 (B5-12.2–12.4): Library shelves Predefined → Public →
// Invite-only → First generation, A–Z within each; Car/Tech/Anime on
// Predefined; Aesthetic public once its row is public.
test('C5-12: library_section places every Verse on exactly one shelf, in the owner\'s order', async () => {
  const predefined = (id, slug, name, visibility = 'invite_only') => catalogRow(id, { slug, template_key: slug, is_predefined: true, visibility,
    compiled_payload: { name } });
  const fixture = (aestheticVisibility) => [
    predefined(1, 'aesthetics', 'Aesthetics Verse', aestheticVisibility),
    predefined(2, 'tech', 'Tech Verse'), predefined(3, 'anime', 'Anime Verse'), predefined(4, 'car', 'Car Verse'),
    catalogRow(216, { slug: 'food-medicine', compiled_payload: { name: 'Food & Medicine', manifest: { recipe: { key: 'reader' } } } }),
    catalogRow(303, { slug: 'my-liblary', compiled_payload: { name: 'My Library', manifest: { recipe: { key: 'reader' } } } }),
    catalogRow(195, { slug: 'caser', visibility: 'invite_only', compiled_payload: { name: 'Caser', manifest: { recipe: { key: 'showcase_wall' } } } }),
    catalogRow(145, { slug: 'spiders', visibility: 'invite_only', compiled_payload: { name: 'Spiders' } }),
  ];
  h.rows.verses = fixture('public');
  const page = await fetchDiscoverUserVerses({ returnPage: true, limit: 50 });
  expect(page.librarySections).toEqual(['predefined', 'public', 'invite_only', 'first_generation']);
  const shelf = Object.fromEntries(page.verses.map((v) => [v.slug, v.library_section]));
  expect(shelf).toEqual({ aesthetics: 'public', tech: 'predefined', anime: 'predefined', car: 'predefined', 'food-medicine': 'public',
    'my-liblary': 'public', caser: 'invite_only', spiders: 'first_generation' });
  expect(page.verses.find((v) => v.slug === 'aesthetics')).toMatchObject({ catalog_section: 'public', join_mode: 'public' });
  expect(page.verses.find((v) => v.slug === 'tech')).toMatchObject({ join_mode: 'invite_only' });
  expect((await fetchDiscoverUserVerses({ section: 'predefined', returnPage: true })).verses.map((v) => v.slug)).toEqual(['anime', 'car', 'tech']);
  expect((await fetchDiscoverUserVerses({ section: 'public', returnPage: true })).verses.map((v) => v.slug)).toEqual(['aesthetics', 'food-medicine', 'my-liblary']);
  // MAIN-B5 C5-2.10: every shelf a Verse is on; recipe shelves filter like any other.
  const shelves = Object.fromEntries(page.verses.map((v) => [v.slug, v.library_shelves]));
  expect(shelves).toEqual({ aesthetics: ['public'], tech: ['predefined'], anime: ['predefined'], car: ['predefined'],
    'food-medicine': ['public', 'recipe:reader'], 'my-liblary': ['public', 'recipe:reader'], caser: ['invite_only', 'recipe:showcase_wall'],
    spiders: ['first_generation'] });
  expect(page.libraryShelves.map((shelf) => shelf.key)).toEqual(['predefined', 'public', 'invite_only', 'recipe:channel_hub',
    'recipe:collection_atlas', 'recipe:discovery_loop', 'recipe:hearth', 'recipe:open_hours', 'recipe:reader', 'recipe:showcase_wall', 'first_generation']);
  expect((await fetchDiscoverUserVerses({ section: 'recipe:reader', returnPage: true })).verses.map((v) => v.slug)).toEqual(['food-medicine', 'my-liblary']);
  expect((await fetchDiscoverUserVerses({ section: 'recipe:hearth', returnPage: true })).total).toBe(0);
  // Before the operator's data change Aesthetic is still invite_only: B4's first-generation placement stands.
  h.rows.verses = fixture('invite_only');
  const before = (await fetchDiscoverUserVerses({ returnPage: true })).verses.find((v) => v.slug === 'aesthetics');
  expect(before).toMatchObject({ library_section: 'first_generation', catalog_section: 'invite_only', join_mode: 'invite_only' });
});
