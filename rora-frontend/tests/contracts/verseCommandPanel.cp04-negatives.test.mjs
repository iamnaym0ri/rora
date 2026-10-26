import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sourceFunction} from './cpSourceHarness.mjs';
import {COMMAND_SOURCE} from '../../src/commands/commandTypes.js';
import {GROUP_KEYS} from '../../src/commands/commandGroups.js';
import {VERSE_CAPABILITY,can,resolveVerseActor,resolveActorCapabilities} from '../../src/commands/verseAuthority.js';
import {declaresControl} from '../../src/commands/governanceDeclaration.js';
import {buildDeclaredInviteCommands} from '../../src/commands/providers/inviteCommands.js';
const manifests=JSON.parse(readFileSync(new URL('../fixtures/verse-cp04-manifests.json',import.meta.url)));
function provider(recipe,role){const actor=resolveVerseActor({role});const fn=sourceFunction(`commands/providers/${recipe==='reader'?'readerCommands':'showcaseCommands'}.js`,'buildCommands',{COMMAND_SOURCE,GROUP_KEYS,VERSE_CAPABILITY,can,declaresControl,buildDeclaredInviteCommands,isLegacyRecipeDesignRetired:()=>false,ARCHIVE:action=>({intent:'READER_RUNTIME_ACTION',payload:{action}}),WALL:action=>({intent:'SHOWCASE_RUNTIME_ACTION',payload:{action}})});return fn({recipeKey:recipe,actor,actorCapabilities:resolveActorCapabilities(actor),capabilities:manifests[recipe].runtime.commandPanel.capabilities});}
for(const recipe of ['reader','showcase_wall'])test(`CP04 negative before: ${recipe} supplies exact declared invite ids`,()=>{const rows=provider(recipe,'owner');assert.ok(rows.some(r=>r.id==='comms:invite'));assert.ok(rows.some(r=>r.id==='access:invite-links'));});
test('CP04 negative before: Showcase member has declared report intake',()=>assert.ok(provider('showcase_wall','member').some(r=>r.id==='showcase:report-wall')));
test('CP04 negative before: visitor cannot report Reader',()=>assert.equal(provider('reader','guest').some(r=>r.id==='reader:report-archive'),false));
