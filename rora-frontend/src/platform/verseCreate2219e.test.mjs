// Release 2.2.19e (owner, 15 Nov): Create Verse drafts, the assembly progress screen and its timings.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { draftContents, draftHasContent, draftLabel, groupDraftsByDay, newDraftId } from '../pages/verseDrafts/verseDraftLogic.js';
import { draftRecord, restoredFile } from '../pages/verseDrafts/verseDraftStore.js';
import { ASSEMBLY_STEPS, assemblyClock, assemblyProgress, assemblyStatus, uploadAmount } from '../pages/verseAssembly/assemblyProgress.js';

const image = (name) => ({ data: new ArrayBuffer(4), name, type: 'image/png' });

test('a draft starts once the person has put something of their own in', () => {
  assert.equal(draftHasContent({}), false);
  assert.equal(draftHasContent({ privacy: 'public' }), false, 'the privacy choice alone is not a draft');
  assert.equal(draftHasContent({ slug: 'auto-from-name', slugManual: false }), false);
  assert.equal(draftHasContent({ name: '  ' }), false);
  assert.equal(draftHasContent({ name: 'The Salt Line' }), true);
  assert.equal(draftHasContent({ slug: 'salt', slugManual: true }), true);
  assert.equal(draftHasContent({ description: 'An archive' }), true);
  assert.equal(draftHasContent({ images: { background: { file: {} } } }), true);
});

test('a draft row is titled by name, else address, else description, else image file name', () => {
  assert.equal(draftLabel({ name: 'The Salt Line', slug: 'the-salt-line', description: 'x' }), 'The Salt Line');
  assert.equal(draftLabel({ slug: 'salt', slugManual: true, description: 'x' }), '/verse/salt');
  assert.equal(draftLabel({ description: 'A quiet   archive\nfor essays' }), 'A quiet archive for essays');
  const long = 'word '.repeat(40);
  assert.ok(draftLabel({ description: long }).endsWith('…'));
  assert.ok(draftLabel({ description: long }).length <= 65);
  assert.equal(draftLabel({ images: { background: image('shore.png') } }), 'shore.png');
  assert.equal(draftLabel({ images: { hero: image('hero.jpg'), search: image('banner.gif') } }), 'hero.jpg');
  assert.equal(draftLabel({ images: { search: image('') } }), 'Verse banner');
  assert.equal(draftLabel({}), 'Untitled draft');
});

test('the line under a draft says what else it holds, without repeating its title', () => {
  assert.equal(draftContents({ name: 'Salt', description: 'An archive', images: { hero: image('a.png'), search: image('b.png') } }), 'Description and 2 images');
  assert.equal(draftContents({ description: 'An archive' }), 'No name or images yet');
  assert.equal(draftContents({ description: 'An archive', images: { hero: image('a.png') } }), '1 image');
  assert.equal(draftContents({ name: 'Salt', slug: 'salt-archive', slugManual: true }), 'Its own address');
  assert.equal(draftContents({ name: 'Salt' }), 'No description or images yet');
  assert.equal(draftContents({ images: { hero: image('a.png') } }), 'Just an image so far');
  assert.equal(draftContents({ images: { hero: image('a.png'), background: image('b.png') } }), '2 images');
});

test('drafts are newest first and separated by the day they were last changed', () => {
  const now = new Date(2026, 10, 15, 12, 0).getTime();
  const at = (day, hour) => new Date(2026, 10, day, hour, 30).getTime();
  const groups = groupDraftsByDay([
    { id: 'a', updatedAt: at(13, 9) },
    { id: 'b', updatedAt: at(15, 8) },
    { id: 'c', updatedAt: at(14, 22) },
    { id: 'd', updatedAt: at(15, 11) },
  ], now);
  assert.deepEqual(groups.map((group) => group.drafts.map(({ draft }) => draft.id)), [['d', 'b'], ['c'], ['a']]);
  assert.equal(groups[0].label, 'Today');
  assert.equal(groups[1].label, 'Yesterday');
  assert.match(groups[2].label, /2026/);
  assert.ok(groups[0].drafts[0].time);
});

test('draft ids are local and distinct', () => {
  assert.match(newDraftId(() => 0.5, 1), /^vd-/);
  assert.notEqual(newDraftId(), newDraftId());
});

test('a draft keeps images as bytes with their name, type and position, and gives them back as files', async () => {
  const file = new File([new Uint8Array([1, 2, 3])], 'shore.png', { type: 'image/png', lastModified: 1700000000000 });
  const record = await draftRecord({
    id: 'vd-1', createdAt: 5, now: 10,
    fields: { name: 'Salt', slug: 'salt', slugManual: false, privacy: 'public', description: 'An archive' },
    visuals: { hero: { file, url: 'blob:x', position: { x: 20, y: 70 } }, background: null, search: null },
  });
  assert.equal(record.createdAt, 5);
  assert.equal(record.updatedAt, 10);
  assert.equal(record.privacy, 'public');
  assert.equal(record.images.background, null);
  assert.ok(record.images.hero.data instanceof ArrayBuffer, 'bytes, not a Blob');
  assert.deepEqual(record.images.hero.position, { x: 20, y: 70 });
  const back = restoredFile(record.images.hero);
  assert.equal(back.name, 'shore.png');
  assert.equal(back.type, 'image/png');
  assert.equal(back.lastModified, 1700000000000);
  assert.deepEqual([...new Uint8Array(await back.arrayBuffer())], [1, 2, 3]);
  assert.equal(restoredFile(null), null);
});

test('no step claims to be building before a refused description can still arrive (7 s)', () => {
  const building = ASSEMBLY_STEPS.filter((step) => ['designing', 'writing', 'building', 'attaching', 'finishing'].includes(step.key));
  assert.ok(building.every((step) => step.start >= 7000));
  const at6 = assemblyProgress({ serverMs: 6900 });
  assert.equal(at6.steps.find((step) => step.key === 'choosing').state, 'active');
  assert.ok(at6.steps.filter((step) => step.start >= 7000).every((step) => step.state === 'pending'));
});

test('paced: each step fills its own bar; the last one and the whole never finish before the server answers', () => {
  const start = assemblyProgress({ serverMs: 0 });
  assert.equal(start.steps[0].state, 'active');
  assert.equal(start.overall, 0);
  assert.ok(!start.steps.some((step) => step.key === 'attaching'), 'no image step without images');
  const mid = assemblyProgress({ serverMs: 10_000 });
  assert.deepEqual(mid.steps.map((step) => step.state), ['done', 'done', 'active', 'pending', 'pending', 'pending']);
  const late = assemblyProgress({ serverMs: 600_000 });
  assert.ok(late.steps.at(-1).progress <= 0.92);
  assert.ok(late.overall <= 0.97);
  assert.equal(late.health, 'slow');
  const done = assemblyProgress({ serverMs: 3000, phase: 'done' });
  assert.equal(done.overall, 1);
  assert.equal(done.health, 'done');
  let previous = -1;
  for (let ms = 0; ms <= 120_000; ms += 500) {
    const { overall } = assemblyProgress({ serverMs: ms });
    assert.ok(overall >= previous, `overall never goes backwards (${ms} ms)`);
    previous = overall;
  }
});

test('with images, sending them is the first, measured step, and attaching them is its own step', () => {
  const sending = assemblyProgress({ serverMs: 0, uploadFraction: 0.4, hasImages: true });
  assert.equal(sending.steps[0].key, 'upload');
  assert.equal(sending.steps[0].progress, 0.4);
  assert.ok(sending.steps.slice(1).every((step) => step.state === 'pending'));
  assert.ok(sending.steps.some((step) => step.key === 'attaching'));
  assert.equal(uploadAmount(2.2 * 1024 * 1024, 4.8 * 1024 * 1024), '2.2 MB of 4.8 MB');
});

test('reported: the server says which step is running and what it is doing for this Verse', () => {
  const now = 50_000;
  const server = { health: 'ok', steps: [
    { key: 'understanding', state: 'done', detail: 'Understood: a quiet archive of coastal field notes.' },
    { key: 'choosing', state: 'done', detail: 'Chose a reading archive.' },
    { key: 'designing', state: 'active', startedAt: now - 3000, detail: 'Designing a Reading Room layout for The Salt Line.' },
  ] };
  const out = assemblyProgress({ serverMs: 4000, server, now, context: { name: 'The Salt Line', slug: 'salt' } });
  const designing = out.steps.find((step) => step.key === 'designing');
  assert.equal(designing.state, 'active');
  assert.equal(designing.detailText, 'Designing a Reading Room layout for The Salt Line.');
  assert.ok(designing.progress > 0 && designing.progress < 0.92);
  assert.equal(out.steps.find((step) => step.key === 'writing').state, 'pending');
  assert.equal(out.steps[0].detailText, 'Understood: a quiet archive of coastal field notes.');
  const retrying = assemblyProgress({ server: { health: 'retrying', steps: [{ key: 'understanding', state: 'retrying', startedAt: now }] }, now });
  assert.equal(retrying.health, 'retrying');
});

test('failed: the step it stopped at is marked, later steps never started, and the bar says so', () => {
  const out = assemblyProgress({ serverMs: 20_000, phase: 'failed', failedKey: 'building' });
  assert.equal(out.health, 'failed');
  assert.equal(out.steps.find((step) => step.key === 'building').state, 'failed');
  assert.equal(out.steps.find((step) => step.key === 'finishing').state, 'pending');
  const unknown = assemblyProgress({ serverMs: 9000, phase: 'failed' });
  assert.equal(unknown.steps.find((step) => step.key === 'designing').state, 'failed', 'the running step when the server did not say');
});

test('the status line is plain and honest about how the run is going', () => {
  assert.equal(assemblyStatus({ health: 'ok' }).title, "Everything's going well");
  assert.match(assemblyStatus({ health: 'slow', serverMs: 50_000 }).title, /longer/);
  assert.match(assemblyStatus({ health: 'retrying' }).text, /trying it again/);
  assert.equal(assemblyStatus({ health: 'failed' }).tone, 'failed');
  assert.match(assemblyStatus({ health: 'ok', checking: true }).text, /connection dropped/);
  assert.match(assemblyStatus({ health: 'ok', uploading: true }).title, /images/);
  assert.equal(assemblyClock(92_400), '1:32');
});
