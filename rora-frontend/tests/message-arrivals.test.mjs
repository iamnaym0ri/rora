import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceMessageArrivals, messageArrivalRows } from '../src/main/messages/lib/messageArrivals.js';
const row = (key, time, mine = false) => ({ key, time, mine });
const base = () => advanceMessageArrivals(null, [row('1', 100), row('2', 200)]).boundary;
test('initial history and refresh count nothing; incoming batch counts each ID once', () => {
  assert.equal(advanceMessageArrivals(null, [row('1', 100)]).incoming, 0);
  assert.equal(advanceMessageArrivals(base(), [row('1', 100), row('2', 200)]).incoming, 0);
  const next = advanceMessageArrivals(base(), [row('2', 200), row('3', 300), row('3', 300), row('4', 400)]);
  assert.equal(next.incoming, 2);
  assert.equal(advanceMessageArrivals(next.boundary, [row('3', 300), row('4', 400)]).incoming, 0);
});
test('history prepend, edits, removals and reappearing older rows do not count', () => {
  const removed = advanceMessageArrivals(base(), [row('0', 50), row('1', 100)]);
  assert.equal(removed.incoming, 0);
  assert.equal(advanceMessageArrivals(removed.boundary, [row('2', 200)]).incoming, 0);
});
test('bounded window and missing old tail still count only newer arrivals', () => {
  assert.equal(advanceMessageArrivals(base(), [row('8', 800), row('9', 900)]).incoming, 2);
});
test('own pending, canonical ACK and own remote rows are not incoming', () => {
  const pending = advanceMessageArrivals(base(), [row('temp', 300, true)]);
  assert.equal(pending.incoming, 0);
  const ack = advanceMessageArrivals(pending.boundary, [row('canonical', 310, true), row('other', 320)]);
  assert.equal(ack.incoming, 1);
});
test('same timestamp IDs count once, invalid dates and IDs fail quiet', () => {
  const first = advanceMessageArrivals(base(), [row('new', 200), row('', 999), row('invalid', NaN)]);
  assert.equal(first.incoming, 1);
  assert.equal(advanceMessageArrivals(first.boundary, [row('new', 200), row('2', 200)]).incoming, 0);
});
test('empty history can receive its first arrival; own identity namespaces stay distinct', () => {
  const empty = advanceMessageArrivals(null, []).boundary;
  assert.equal(advanceMessageArrivals(empty, [row('first', 100)]).incoming, 1);
  const messages = [{ id: 1, senderId: 30, senderSubaccountId: 12, createdAt: '2026-11-03T00:00:00Z' }];
  assert.equal(messageArrivalRows(messages, { mainUserId: 30 })[0].mine, true);
  assert.equal(messageArrivalRows(messages, { subaccountId: 30 })[0].mine, false);
  assert.equal(messageArrivalRows(messages, { subaccountId: 12 })[0].mine, true);
});
test('a local pending timestamp never hides a later server arrival', () => {
  const pending = messageArrivalRows([{ id: 'local', pending: true, createdAt: '2099-01-01T00:00:00Z' }]);
  const next = advanceMessageArrivals(base(), pending);
  assert.equal(next.boundary.time, 200);
  assert.equal(advanceMessageArrivals(next.boundary, [row('server', 300)]).incoming, 1);
});
