import { CommandPanelRecipeControlsSection } from '../../src/blocks/features/commandPanelOperationalSections.jsx';
import { useState } from 'react';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import ModerationReportsPage from '../../src/commands/pages/ModerationReportsPage.jsx';
import { resolveVerseActor } from '../../src/commands/verseAuthority.js';
import cases from './verse-cp-s2-16/report-recovery.json';

export function FixtureReportRecovery() {
  const [sampleIndex, setSampleIndex] = useState(0);
  const [version, setVersion] = useState(0);
  const prepare = async () => {
    const sample = cases.cases[sampleIndex];
    window.__CP02_FIXTURE__.stored.recoveryReport = { id: 1, status: sample.status,
      resolved_by: sample.resolved_by === 30 ? 999071 : sample.resolved_by,
      resolution_note: sample.note, reason: 'spam', target_type: 'resource' };
    recoveryStore.put(999071, 'command:verse:71:report-decision', {
      operationId: `fixture-attribution-${version}`, phase: 'uncertain', id: 1,
      fromStatus: 'open', status: sample.status, resolution_note: 'Original',
    }, 'action');
    await recoveryStore.flush(); setVersion(value => value + 1);
  };
  return <><label>Recovery example<select aria-label="Recovery example" value={sampleIndex} onChange={event => setSampleIndex(Number(event.target.value))}>
    {cases.cases.map((sample, index) => <option key={sample.name} value={index}>{sample.name}</option>)}
  </select></label><button type="button" onClick={prepare}>Load recovery example</button>
    {version > 0 && <ModerationReportsPage key={version} actor={resolveVerseActor({ role: 'owner' })} />}</>;
}

// Synthetic declaration, real production mount site. The parent intercepts
// every HTTP call; these rows cannot reach an account or production backend.
export function FixtureControlRecovery({ variant }) {
  const surface = { commandId: 'owner:create-room', kind: 'form', submitLabel: 'Create room',
    fields: [{ key: 'name', type: 'text', label: 'Room name', default: 'Recovery study', required: true },
      { key: 'topic', type: 'text', label: 'Topic', default: 'Original topic' }],
    submit: { via: 'http', method: 'POST', endpoint: '/verses/{verseId}/rooms', body: { name: { field: 'name' }, topic: { field: 'topic' } } },
  };
  return <CommandPanelRecipeControlsSection phonePage={variant !== 'embedded'} focusCommandId="owner:create-room"
    controls={[{ key: 'room', label: 'Rooms', commandIds: ['owner:create-room'], surfaces: [surface] }]}
    commands={[{ id: 'owner:create-room', label: 'Create room', enabled: true }]} />;
}
