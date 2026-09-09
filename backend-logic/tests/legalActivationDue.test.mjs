import { expect, test } from 'vitest';
import { decideActivation } from '../scripts/checkLegalActivationDue.mjs';

const PAIR = { terms_id: 'terms:2026-09-08.r5:d8976c930f732319', privacy_id: 'privacy:2026-09-09.r6:6c07fc4c65bec7d8' };
const notice = (over = {}) => ({ ...PAIR, published_at: '2026-09-09T18:00:00Z', notified_at: '2026-09-09T18:00:00Z', effective_date: '2026-10-10', ...over });

// The whole point of this gate is that nobody has to remember a date thirty
// days out, so the branches that only happen weeks from now are tested with a
// supplied "today" rather than waited for.

test('before its transition there is nothing to be due', () => {
  expect(decideActivation({ notice: null, today: '2026-09-09' }).state).toBe('no_upcoming_notice_recorded');
});

test('a recorded pair with no events yet has no date, and that is not a fault', () => {
  const d = decideActivation({ notice: notice({ published_at: null, notified_at: null, effective_date: null }), today: '2026-09-09' });
  expect(d.state).toBe('awaiting_notice_events');
  expect(d.effectiveDate).toBeUndefined();
});

test('a future date reports the days remaining and never claims readiness', () => {
  const d = decideActivation({ notice: notice(), today: '2026-09-09' });
  expect(d.state).toBe('not_yet_due');
  expect(d.daysRemaining).toBe(31);
});

test('the day before is still not due; the day itself is', () => {
  expect(decideActivation({ notice: notice(), today: '2026-10-09' }).state).toBe('not_yet_due');
  expect(decideActivation({ notice: notice(), today: '2026-10-10' }).state).toBe('due_and_ready');
  expect(decideActivation({ notice: notice(), today: '2026-10-11' }).state).toBe('due_and_ready');
});

test('being due does not override an unmet prerequisite', () => {
  const d = decideActivation({ notice: notice(), today: '2026-10-10', blockers: ['requirement:advance_notice', 'transition_pending:2026-09-06_legal_catalog_seed.sql'] });
  expect(d.state).toBe('due_but_blocked');
  expect(d.blockers).toContain('requirement:advance_notice');
});

test('once the database already selects the pair, the answer is active, not due', () => {
  const d = decideActivation({ notice: notice(), selected: { ...PAIR }, today: '2026-10-10', blockers: ['requirement:advance_notice'] });
  expect(d.state).toBe('already_active');
  expect(d.blockers).toEqual([]);
});

test('a different current selection is not mistaken for the upcoming one', () => {
  const d = decideActivation({ notice: notice(), selected: { terms_id: 'terms:2026-03-12:0fd2e027afe65b6a', privacy_id: 'privacy:2026-09-05:067c5d437baa43d7' }, today: '2026-09-09' });
  expect(d.state).toBe('not_yet_due');
});
