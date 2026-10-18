import test from 'node:test';
import assert from 'node:assert/strict';
import { pinchFrame, pinchTransform } from '../feed/pinchGeometry.js';
import { reorderAttachments } from '../messages/lib/reorderAttachments.js';
import { buildDiscoverShelves, catalogPage } from '../utils/verseCatalog.js';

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
test('attachment reorder preserves the exact file objects and fails closed for missing IDs', () => {
  const files = [{id:'a', file:{}}, {id:'b', file:{}}, {id:'c', file:{}}];
  const next = reorderAttachments(files, 'a', 'c');
  assert.deepEqual(next.map(file=>file.id), ['b','c','a']);
  assert.equal(next[2], files[0]); assert.equal(next[2].file, files[0].file);
  assert.deepEqual(files.map(file=>file.id), ['a','b','c']);
  assert.equal(reorderAttachments(files,'missing','a'), files);
});
test('catalog sections are exclusive and alphabetic without inventing new admission', () => {
  const rows = [
    {verse_id:1,slug:'zeta',catalog_section:'public',join_mode:'public'},
    {verse_id:2,slug:'Alpha',catalog_section:'public',join_mode:'public'},
    {verse_id:3,slug:'old',catalog_section:'invite_only',catalog_generation:'first_generation',join_mode:'invite_only'},
    {verse_id:4,slug:'preset',catalog_section:'predefined',join_mode:'public'},
    {verse_id:5,slug:'invite',catalog_section:'invite_only',join_mode:'invite_only'},
  ];
  const shelves = buildDiscoverShelves(rows);
  assert.deepEqual(shelves.map(s=>s.label), ['Predefined','Public','Invite-only','First generation']);
  assert.deepEqual(shelves[1].rows.map(r=>r.verse_id), [2,1]);
  assert.equal(shelves.flatMap(s=>s.rows).length, rows.length);
  assert.equal(rows[2].join_mode, 'invite_only');
  assert.equal(catalogPage({catalogVersion:1,verses:rows,offset:0,total:5,nextOffset:null},0).rows, rows);
});
