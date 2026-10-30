import test from 'node:test';
import assert from 'node:assert/strict';
import { pinchFrame, pinchTransform } from '../feed/pinchGeometry.js';
import { reorderAttachments } from '../messages/lib/reorderAttachments.js';
import { buildDiscoverShelves, catalogPage } from '../utils/verseCatalog.js';
import { canDeactivatePersona, isDormantPersona, personaControls, personaDormancyError } from '../utils/personaDormancy.js';
import { shareDeliveryState } from '../feed/shareDelivery.js';

const libraryShelves = ['Predefined', 'Public', 'Invite-only', 'First generation'].map((title, i) => ({ key: `shelf-${i}`, title }));

test('pinch keeps the image point under the moving midpoint, away from page origin', () => {
  const start = pinchFrame({clientX:80, clientY:240}, {clientX:180, clientY:240});
  const current = pinchFrame({clientX:60, clientY:260}, {clientX:260, clientY:260});
  const rect = {left:20, top:150};
  const t = pinchTransform(start, current, rect);
  assert.equal(t.scale, 2);
  assert.equal(rect.left + t.x + (start.x - rect.left) * t.scale, current.x);
  assert.equal(rect.top + t.y + (start.y - rect.top) * t.scale, current.y);
  assert.equal(pinchTransform(start, {...current, distance: 9000}, rect).scale, 5);
  assert.equal(pinchTransform(start, {...current, distance: 5}, rect).scale, 1);
});

test('authoritative library shelf wins over generation and admission remains unchanged', () => {
  const rows = [{verse_id:1, slug:'aesthetic', library_shelves:['shelf-1'], library_section:'public', catalog_section:'public', catalog_generation:'first_generation', join_mode:'public'},
    {verse_id:2, slug:'tech', library_shelves:['shelf-0'], library_section:'predefined', catalog_section:'invite_only', catalog_generation:'first_generation', join_mode:'invite_only'}];
  const shelves = buildDiscoverShelves(rows, libraryShelves);
  assert.deepEqual(shelves.map(s => s.label), ['Predefined', 'Public']);
  assert.equal(shelves[0].rows[0].join_mode, 'invite_only');
  assert.deepEqual(buildDiscoverShelves(rows), [], 'missing server shelf definitions never invent sections');
});

test('owner and dormant controls fail closed and persona error codes stay friendly', () => {
  const payload = {controls:[{key:'deactivate'}, {key:'reactivate'}]};
  assert.equal(canDeactivatePersona({id:1, role:'owner'}), false);
  assert.equal(canDeactivatePersona({id:1, role:'member',state:'deactivated'}), false);
  assert.equal(canDeactivatePersona({id:1, role:'member'}), true);
  assert.deepEqual(personaControls(payload, {id:1,role:'owner'}).controls, []);
  for (const verseKey of ['tech', 'anime', 'car', 'reader']) {
    const row = {id:1,role:'member',verseKey,state:'deactivated',deactivationMeta:{mode:'dormant'}};
    assert.equal(isDormantPersona(row), true);
    assert.deepEqual(personaControls({controls:[]}, row).controls, [{key:'reactivate', label:'Reactivate'}]);
  }
  for (const mode of [undefined, 'left', 'banned']) {
    const row = {id:1,role:'member',state:'deactivated',deactivationMeta:{mode}};
    assert.equal(isDormantPersona(row), false);
    assert.deepEqual(personaControls(payload, row).controls, []);
  }
  assert.match(personaDormancyError({response:{data:{code:'verse_owner_cannot_deactivate'}}}), /own this Verse/);
  assert.match(personaDormancyError({response:{data:{code:'subaccount_not_found'}}}), /no longer available/);
  assert.match(personaDormancyError({response:{data:{code:'subaccount_already_left'}}}), /already left/);
  assert.match(personaDormancyError({response:{data:{code:'verse_membership_banned'}}}), /restricted/);
  assert.match(personaDormancyError({response:{data:{code:'deactivate_unavailable'}}}), /temporarily unavailable/);
});

test('private-author send refusal is explicit', () => {
  assert.deepEqual(shareDeliveryState({state:'failed',failureCode:'share_recipient_post_access_denied'}), {retry:false,label:'This person cannot access this post. It was not shared.'});
});
test('attachment reorder preserves the exact file objects and fails closed for missing IDs', () => {
  const files = [{id:'a', file:{}}, {id:'b', file:{}}, {id:'c', file:{}}];
  const next = reorderAttachments(files, 'a', 'c');
  assert.deepEqual(next.map(file=>file.id), ['b','c','a']);
  assert.equal(next[2], files[0]); assert.equal(next[2].file, files[0].file);
  assert.deepEqual(files.map(file=>file.id), ['a','b','c']);
  assert.equal(reorderAttachments(files,'missing','a'), files);
});
test('server-assigned catalog shelves are alphabetic without inventing placement or admission', () => {
  const rows = [
    {verse_id:1,slug:'zeta',library_shelves:['shelf-1'],catalog_section:'public',join_mode:'public'},
    {verse_id:2,slug:'Alpha',library_shelves:['shelf-1'],catalog_section:'public',join_mode:'public'},
    {verse_id:3,slug:'old',library_shelves:['shelf-3'],catalog_section:'invite_only',catalog_generation:'first_generation',join_mode:'invite_only'},
    {verse_id:4,slug:'preset',library_shelves:['shelf-0'],catalog_section:'predefined',join_mode:'public'},
    {verse_id:5,slug:'invite',library_shelves:['shelf-2'],catalog_section:'invite_only',join_mode:'invite_only'},
  ];
  const shelves = buildDiscoverShelves(rows, libraryShelves);
  assert.deepEqual(shelves.map(s=>s.label), ['Predefined','Public','Invite-only','First generation']);
  assert.deepEqual(shelves[1].rows.map(r=>r.verse_id), [2,1]);
  assert.equal(shelves.flatMap(s=>s.rows).length, rows.length);
  assert.equal(rows[2].join_mode, 'invite_only');
  assert.equal(catalogPage({catalogVersion:1,verses:rows,libraryShelves,offset:0,total:5,nextOffset:null},0).rows, rows);
  assert.throws(() => catalogPage({catalogVersion:1,verses:rows,offset:0,total:5,nextOffset:null},0), /could not be loaded completely/);
});
