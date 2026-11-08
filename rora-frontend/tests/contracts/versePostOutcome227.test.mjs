import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { sourceFunction } from './cpSourceHarness.mjs';
import { auditDisplay } from '../../src/commands/commandInformation.js';
import { can, resolveVerseActor, VERSE_CAPABILITY } from '../../src/commands/verseAuthority.js';

const contract = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/verse-post-outcome-log-2026-11-08.1.json', import.meta.url)));
const box = ({ children, title }) => React.createElement('section', null, title, children);

function fixture(role = 'owner') {
  let readEnabled, load;
  const reads = [];
  const actor = resolveVerseActor({ viewerUserId: role === 'owner' ? 30 : 28, ownerUserId: 30, membership: { role, status: 'active' } });
  const component = sourceFunction('blocks/features/commandPanelInsightsSection.jsx', 'CommandPanelVerseLogsSection', {
    React, useVerse: () => ({ verseId: 77, verseActor: actor, rawPayload: {} }),
    useState: initial => [initial, () => {}], useCommandPageBack() {}, can, VERSE_CAPABILITY,
    useVersePostOutcomes: () => ({ state: 'denied', entries: [] }),
    useCommandRead: (_key, fn, enabled) => { readEnabled = enabled; load = enabled ? fn : null; return { state: 'ready', data: contract.fixtures.audit }; },
    axios: { get: async (url, config) => { reads.push({ url, config }); return { data: { audit: contract.fixtures.audit } }; } },
    auditDisplay, formatAuditTime: value => value, CommandTaskPage: box, CommandTaskState: box,
    CommandRefreshButton: () => null, CommandTaskRow: () => null,
  });
  return { html: renderToStaticMarkup(React.createElement(component)), allowed: () => readEnabled, read: () => load?.({ signal: undefined }), reads };
}

test('122 published writer fixtures render all three generic outcomes in the authored Verse Logs page', async () => {
  const f = fixture(); assert.equal(f.allowed(), true); await f.read();
  assert.equal(f.reads[0].url, '/verses/77/admin/audit'); assert.deepEqual(f.reads[0].config.params, { limit: 100 });
  for (const entry of contract.fixtures.audit.entries) {
    const display = auditDisplay(entry);
    assert.equal(display.authored, true); assert.equal(display.action, entry.summary);
    assert.ok(f.html.includes(entry.summary.replaceAll("'", '&#x27;')));
  }
  assert.match(f.html, /up to 100/); assert.match(f.html, /showcase work/);
  assert.doesNotMatch(f.html, /matcher|hash|score|verse\.post\.|reasonCode/);
});

test('122 members and moderators cannot start the owner audit read', async () => {
  for (const role of ['member', 'mod']) {
    const f = fixture(role); assert.equal(f.allowed(), false); await f.read(); assert.equal(f.reads.length, 0);
    assert.match(f.html, /Only the owner/); assert.doesNotMatch(f.html, /A post/);
  }
});
