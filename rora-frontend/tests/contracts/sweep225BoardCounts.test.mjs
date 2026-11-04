import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { boardItemCount, boardIsEmpty, boardCountLabel, adjustBoardItemCount, preserveBoardCount, preserveBoardCounts } from '../../src/verses/boardCounts.js';

const helpers = { boardItemCount, boardIsEmpty, boardCountLabel, adjustBoardItemCount, preserveBoardCount, preserveBoardCounts };
const items = [{ id: 1 }, { id: 2 }];
for (const value of [null, undefined, false, '', '2', -1, 1.5, NaN, Infinity]) {
  test(`explicit unavailable or invalid board total ${String(value)} never becomes preview length`, () => {
    assert.equal(boardItemCount({ itemCount: value, items }), null);
    assert.equal(boardCountLabel({ itemCount: value, items }), '—');
  });
}

for (const [path, name] of [
  ['verses/aestheticPhone/AestheticPhoneBoards.jsx', 'BoardDetail'],
  ['blocks/features/grunge/aestheticProfileSharedView.jsx', 'BoardFocusPane'],
  ['blocks/features/grunge/AestheticProfileExpandedBlock.jsx', 'BoardFocusPane'],
]) for (const value of [null, 0, 17]) test(`actual rendered ${name} in ${path}, total ${value}`, () => {
  const Component = sourceFunction(path, name, {
    ...helpers, React, formatCount: String, Share2: () => null, MoreHorizontal: () => null, Lock: () => null,
  });
  const board = { id: 41, itemCount: value, countsUnavailable: value == null, items: [], raw: { items: [] } };
  const markup = renderToStaticMarkup(React.createElement(Component, { board, loading: false, error: '', readOnly: true }));
  assert.ok(markup.includes(value == null ? '—' : String(value)));
  assert.equal(markup.includes('This board is empty.'), value === 0);
});

for (const value of [null, 0]) test(`actual rendered ProfileBoards total ${value}`, () => {
  const Component = sourceFunction('verses/aestheticPhone/AestheticPhoneProfile.jsx', 'ProfileBoards', {
    ...helpers, React, formatCount: value => String(value || 0), AestheticPhoneBoardCover: () => null,
  });
  const markup = renderToStaticMarkup(React.createElement(Component, { boards: [{ id: 41, itemCount: value, title: 'Shapes' }], loading: false, error: '' }));
  assert.ok(markup.includes(`<em>${value == null ? '—' : '0'} items</em>`));
});
test('zero, exact total, legacy absent-field fallback and unavailable-only response are distinct', () => {
  assert.equal(boardItemCount({ itemCount: 0, items }), 0);
  assert.equal(boardItemCount({ itemCount: 51, items }), 51);
  assert.equal(boardItemCount({ items }), 2);
  assert.equal(boardItemCount({ countsUnavailable: true, items }), null);
  assert.equal(boardItemCount({ itemCount: null, item_count: 18, items }), null);
});
test('refresh retains only the count for the same board, with new visibility and items', () => {
  const previous = [{ id: 1, itemCount: 81, isPrivate: false, items: [{ id: 'old' }] }, { id: 2, itemCount: 9 }];
  const next = [{ id: 1, itemCount: null, countsUnavailable: true, isPrivate: true, items: [] }, { id: 3, itemCount: null, items }];
  const result = preserveBoardCounts(next, previous);
  assert.equal(result.length, 2);
  assert.equal(result[0].itemCount, 81);
  assert.equal(result[0].countsUnavailable, true);
  assert.equal(result[0].isPrivate, true);
  assert.deepEqual(result[0].items, []);
  assert.equal(result[1].itemCount, null);
  assert.equal(preserveBoardCounts(next, [])[0].itemCount, null, 'new viewer scope has no remembered count');
  assert.equal(preserveBoardCount({ id: 1, itemCount: 0 }, previous[0]).itemCount, 0);
  assert.equal(preserveBoardCount(null, previous[0]), null);
});
test('successful adjustment does not invent an unavailable count', () => {
  assert.equal(adjustBoardItemCount({ itemCount: null, items }, 1), null);
  assert.equal(adjustBoardItemCount({ itemCount: null, items }, -1), null);
  assert.equal(adjustBoardItemCount({ itemCount: 4 }, -1), 3);
});

const normalizeBoard = sourceFunction('verses/aestheticPhone/aestheticPhoneUtils.js', 'normalizeBoard', {
  boardItemCount, asText: v => String(v ?? ''), safeUrl: v => v, getBoardItemMedia: () => '',
});
for (const [value, expected] of [[null, null], [0, 0], [17, 17]]) {
  test(`actual phone board normalization ${value}`, () => {
    const result = normalizeBoard({ id: 41, itemCount: value, countsUnavailable: value == null, items });
    assert.equal(result.itemCount, expected);
    assert.equal(result.items, items);
  });
}
for (const path of ['blocks/features/grunge/postFocusBlock.jsx', 'blocks/features/grunge/aestheticTabletBoardBlock.jsx']) {
  for (const [value, expected] of [[null, null], [0, 0], [17, 17]]) test(`actual ${path} count ${value}`, () => {
    const read = sourceFunction(path, 'getBoardItemCount', helpers);
    assert.equal(read({ itemCount: value, countsUnavailable: value == null, items }), expected);
  });
}
for (const [value, expected] of [[null, '—'], [0, '0'], [17, '17']]) test(`actual Main Overview board count ${value}`, () => {
  const read = sourceFunction('main/sections/OverviewSection.jsx', 'boardItemCount', { boardCountLabel });
  assert.equal(String(read({ itemCount: value, items })), expected);
});

for (const response of [
  { board: { id: 41, itemCount: 0 }, added: true },
  { board: { id: 41, itemCount: null, countsUnavailable: true, items }, added: true },
  { board: null, boardUnavailable: true, added: true },
  { board: null, boardUnavailable: true, added: false },
  { board: { id: 99, itemCount: 0 }, added: true },
]) test(`actual phone save summary ${JSON.stringify(response)}`, async () => {
  const store = stateStore({ boards: [{ id: 41, itemCount: 7 }], saved: new Set(), busy: null, error: '' });
  const writes = [], deltas = [];
  const save = sourceFunction('verses/aestheticPhone/AestheticPhonePostFocus.jsx', 'toggleSave', {
    ...helpers, busyBoard: null, savedIds: store.state.saved, verseType: 'aesthetics', verseId: 1, postId: 7,
    setBoards: store.set('boards'), setSavedIds: store.set('saved'), setBusyBoard: store.set('busy'), setError: store.set('error'),
    axios: { post: async (...args) => { writes.push(args); return { data: response }; } },
    onSaveDelta: n => deltas.push(n), onBoardMutation: () => {}, toast: { success: () => {} },
  });
  await save(store.state.boards[0]);
  assert.equal(writes.length, 1);
  assert.equal(store.state.saved.has('41'), true);
  assert.equal(store.state.error, '');
  assert.equal(store.state.boards[0].itemCount, response.board?.id === 41 && response.board?.itemCount === 0 ? 0 : 7);
  assert.deepEqual(deltas, [response.added === false ? 0 : 1]);
});

for (const status of [200, 403, 503]) test(`actual phone list refresh ${status} retains count only under authority`, async () => {
  const store = stateStore({ boards: [{ id: '41', itemCount: 7 }], error: '', loading: false });
  const load = sourceFunction('verses/aestheticPhone/AestheticPhoneBoards.jsx', 'loadBoards', {
    ...helpers, normalizeBoard, readOnly: false, initialBoardId: null, boardsRequestRef: { current: 0 },
    boardsRef: { current: store.state.boards }, verseType: 'aesthetics', verseId: 1, ownerSubAccId: null,
    setBoards: store.set('boards'), setBoardsError: store.set('error'), setBoardsLoading: store.set('loading'),
    axios: { get: async () => {
      if (status !== 200) throw { response: { status } };
      return { data: { boards: [{ id: 41, itemCount: null, countsUnavailable: true, items: [] }] } };
    } },
  });
  await load();
  if (status === 403) assert.deepEqual(store.state.boards, []);
  else assert.equal(store.state.boards[0].itemCount, 7);
});

for (const summary of [{ id: 41, itemCount: null, countsUnavailable: true, items }, null, { id: 41, itemCount: 0 }, { id: 99, itemCount: 0 }]) {
  test(`actual legacy save partial summary ${JSON.stringify(summary)}`, async () => {
    const board = { id: 41, name: 'Shapes', itemCount: null, items };
    const store = stateStore({ boards: [board], post: { id: 7, saveCount: 1 }, saved: new Set(), error: '', busy: null });
    let writes = 0;
    const save = sourceFunction('blocks/features/grunge/postFocusBlock.jsx', 'savePostToBoard', {
      ...helpers, getBoardItemCount: boardItemCount, post: store.state.post, verseType: 'aesthetics', verseId: 1,
      savingBoardId: null, savedBoardIds: store.state.saved, setSavingBoardId: store.set('busy'), setBoardsError: store.set('error'),
      setSavedBoardIds: store.set('saved'), setPost: store.set('post'), setAvailableBoards: store.set('boards'),
      setSavesRefreshTick: () => {}, setBoardPickerOpen: () => {}, toast: Object.assign(() => {}, { success: () => {}, error: () => {} }),
      axios: { post: async () => { writes++; return { data: { added: true, board: summary, boardUnavailable: !summary, postSaveCount: 2 } }; } },
    });
    await save(board);
    assert.equal(writes, 1);
    assert.equal(store.state.saved.has('41'), true);
    assert.equal(store.state.post.saveCount, 2);
    assert.equal(store.state.boards[0].itemCount, summary?.id === 41 && summary?.itemCount === 0 ? 0 : null);
  });
}

for (const status of [200, 403, 503]) test(`actual phone detail refresh ${status} retains only authorized count`, async () => {
  const store = stateStore({ board: { id: 41, itemCount: 8, items: [{ id: 'old' }] }, error: '', loading: false });
  const load = sourceFunction('verses/aestheticPhone/AestheticPhoneBoards.jsx', 'loadBoardDetail', {
    ...helpers, selectedBoardId: 41, detailRequestRef: { current: 0 }, verseType: 'aesthetics', verseId: 1,
    setBoardDetail: store.set('board'), setDetailError: store.set('error'), setDetailLoading: store.set('loading'),
    axios: { get: async () => {
      if (status !== 200) throw { response: { status } };
      return { data: { board: { id: 41, itemCount: null, countsUnavailable: true, items: [] } } };
    } },
  });
  await load();
  if (status === 403) assert.equal(store.state.board, null);
  else assert.equal(store.state.board.itemCount, 8);
  if (status === 200) assert.deepEqual(store.state.board.items, []);
});
