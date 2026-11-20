// 2.2.19n (owner, 17 Nov: errors are Rora toasts that close after 5 seconds; found by the iMac's N21 check): the error
// pill (`failRora`) lasted 4 s. It now takes the error toast's 5 s; a confirmation keeps 2.4 s.
// The DM ⋮ menu (N16) is pure black like every other Rora surface (#0b0b0d before).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the error pill lasts as long as every other error toast; a confirmation keeps 2.4 s', () => {
  const source = read('./confirmRora.js');
  assert.match(source, /import \{ ERROR_TOAST_MS \} from '\.\/ErrorToast\.jsx';/);
  assert.match(source, /export const CONFIRMATION_MS = 2400;/);
  assert.match(source, /duration: error \? ERROR_TOAST_MS : CONFIRMATION_MS/);
  assert.doesNotMatch(source, /error \? 4000/);
  assert.match(read('./ErrorToast.jsx'), /export const ERROR_TOAST_MS = 5_000;/);
});

test('the DM menu is pure black', () => {
  const css = read('../main/messages/components/conversationActions.css');
  const menu = css.match(/\n\.main-chat-menu \{[^}]*\}/);
  assert.ok(menu, 'the .main-chat-menu rule exists');
  assert.match(menu[0], /background: #000;/);
});
