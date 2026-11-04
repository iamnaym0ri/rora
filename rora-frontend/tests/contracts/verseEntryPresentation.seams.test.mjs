import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { verseEntryIdentity, verseEntryPresentation } from '../../src/verses/verseEntryPresentation.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { resolveVerseEntryPath } from '../../src/main/utils/verseEntryPath.js';
import { buildOverviewVerseEntryPath, overviewEntryState } from '../../src/main/utils/overviewEntry.js';
import { normalizeVerseKey } from '../../src/main/utils/verseVisuals.js';
const row = { verseId: 900010, slug: 'quiet', name: 'Quiet Archive', recipeKey: 'reader', identity: { nativeFontFamily: 'Georgia, serif' }, defaultSurface: 'feed' };
const check = call => {
  assert.equal(call[0], '/verse/quiet/feed');
  assert.equal(verseEntryPresentation({ slug: 'quiet', hint: call[1].state.verseEntry, accountId: 900001 }).kind, 'reader');
  assert.equal(call[1].state.verseEntry.name, row.name);
};
test('owned Verse navigation carries only presentation plus existing numeric ID', () => {
  nativeSessionBoundary.reset(900001);const calls=[];
  sourceFunction('main/sections/VersesSection.jsx', 'navigateToOwnedVerse', { resolveVerseEntryPath, verseEntryIdentity })((...args)=>calls.push(args), row);
  check(calls[0]);assert.equal(calls[0][1].state.verseId,900010);
});
test('Main shared entry preserves the destination, admission check and numeric ID', () => {
  nativeSessionBoundary.reset(900001);const calls=[];
  const enter=sourceFunction('main/MainShell.jsx','openVerseFromMain',{ normalizeVerseKey, isComingSoonVerse:()=>false, navigate:(...args)=>calls.push(args), verseEntryIdentity, SELF_VERSE_TEMPLATE_KEY:'aesthetic_club' });
  assert.equal(enter('aesthetic_club',{verseRow:row}),true);check(calls[0]);assert.equal(calls[0][1].state.verseId,900010);
});
test('Preview preserves resolver path and adds metadata only for its matching slug', () => {
  nativeSessionBoundary.reset(900001);const calls=[];
  const enter=sourceFunction('pages/VersePreviewPage.jsx','enterVerse',{navigate:(...args)=>calls.push(args),previewDefaultSurface:'feed',verseEntryIdentity,preview:{verse:{...row,recipe_key:'reader'},identity:row.identity}});
  enter('quiet');check(calls[0]);assert.equal(calls[0][1].state.verseId,undefined);
  enter('different');assert.equal(calls[1][1].state.verseEntry,null);
});
for (const matches of [true,false]) test(`Overview hint uses only the destination's selected payload (${matches}) and keeps return state`, () => {
  nativeSessionBoundary.reset(900001);const calls=[];
  const enter=sourceFunction('main/sections/OverviewSection.jsx','enterVerse',{
    normalizeVerseKey, normalizeVerseId:v=>Number(v)||null, buildOverviewVerseEntryPath, overviewEntryState,
    selectedPayload:{verseId:matches?900010:900011,identity:{name:'Quiet Archive',nativeFontFamily:'Georgia, serif'},recipeKey:'reader'},
    isTabletOverviewLayout:false,emitVerseEnter:async()=>{},selectedPanelKey:'activity',selectedSubId:2,location:{pathname:'/main/overview'},user:{id:900001},navigate:(...args)=>calls.push(args),
  });
  enter({verseId:900010,slug:'quiet',verseKey:'self',defaultSurface:'feed'});
  assert.equal(calls[0][1].state.verseId,900010);
  if(matches)check(calls[0]);else assert.equal(calls[0][1].state.verseEntry,undefined);
});

test('Overview predefined route without a selected payload keeps its original path', () => {
 const calls=[];
 const enter=sourceFunction('main/sections/OverviewSection.jsx','enterVerse',{
  normalizeVerseKey,normalizeVerseId:v=>Number(v)||null,buildOverviewVerseEntryPath,overviewEntryState,selectedPayload:null,
  isTabletOverviewLayout:false,emitVerseEnter:async()=>{},selectedPanelKey:'activity',selectedSubId:null,location:{pathname:'/main/overview'},user:{id:900001},navigate:(...args)=>calls.push(args),
 });
 enter('aesthetics');assert.equal(calls[0][0],'/verse/aesthetics?surface=activity');
});
