import { CommandPanelRecipeControlsSection } from '../../src/blocks/features/commandPanelOperationalSections.jsx';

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
