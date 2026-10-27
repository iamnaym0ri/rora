import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction, operationHarness } from './cpSourceHarness.mjs';
import { reportStatusMessage, canDecideReport } from '../../src/commands/governanceContract.js';
import { commandOutcome } from '../../src/commands/commandOutcome.js';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/verse-cp-s2-16/report-recovery.json', import.meta.url)));
for (const sample of fixture.cases) test(`RC-REC-01 production recovery: ${sample.name}`, async () => {
  const pending = { id: 1, fromStatus: 'open', status: sample.status, resolution_note: 'Original' };
  const row = { id: 1, status: sample.status, resolved_by: sample.resolved_by, resolution_note: sample.note };
  const journal = operationHarness(); await journal.begin(pending);
  const effects = [], states = []; let notes = { 1: 'Original' };
  // Execute the real component's hooks/effect with captured closure dependencies.
  // Skip the JSX return: these are recovery proofs, not layout or authority proofs.
  const Page = sourceFunction('commands/pages/ModerationReportsPage.jsx', 'ModerationReportsPage', {
    useVerse: () => ({ verseId: 71, userId: 30, rawPayload: { verse: { owner_user_id: 28 } } }),
    VERSE_ROLE: { OWNER: 'owner' }, VERSE_CAPABILITY: {}, can: () => false,
    useState: initial => { const index = states.push(initial) - 1; return [initial, value => { states[index] = value; }]; },
    useRef: current => ({ current }), useEffect: fn => effects.push(fn), useCommandDecision: () => {}, useCommandPageBack: () => {}, canDecideReport,
    useDurableDraft: () => [notes, fn => { notes = fn(notes); }, {}], useCommandOperation: () => journal,
    useCommandRead: () => ({ state: 'ready', data: { recovered: { pending, row } } }), reportStatusMessage,
  });
  assert.equal(Page({ actor: { role: 'mod' } }), null);
  effects.at(-1)(); await Promise.resolve(); await Promise.resolve();
  assert.equal(journal.current(), null);
  assert.equal(states[5], sample.confirmed ? 'The report’s current decision is confirmed.' : `${sample.message} Your note has been kept.`);
  assert.deepEqual(notes, sample.confirmed ? {} : { 1: 'Original' });
  assert.equal(reportStatusMessage(row, { actorId: 30, ownerId: 28 }), sample.message);
});

test('actor takes precedence when the deciding actor is also the owner; non-final status never attributes', () => {
  assert.equal(reportStatusMessage({ status: 'resolved', resolved_by: 30 }, { actorId: 30, ownerId: 30 }), 'Already resolved by you.');
  assert.equal(reportStatusMessage({ status: 'reviewing', resolved_by: 30 }, { actorId: 30 }), 'The report is now being reviewed.');
});

test('SR-S214-01 exact server refusal is not saved, not an uncertain decision', () => {
  const sample = JSON.parse(readFileSync(new URL('../../../shared/contracts/verseCommandPanel/v1/fixtures/reports.refused.decision-unavailable.json', import.meta.url)));
  const outcome = commandOutcome({ error: { response: { status: sample.status, data: sample.body } } });
  assert.equal(outcome.outcomeState, 'unavailable');
  assert.match(outcome.message, /Not saved/);
});
