// The stored Verse manifest, never the recipe name, owns CP-04 exposure.
export function declaresControl(capabilities, id) {
  return (capabilities?.operationalControls || []).some(group =>
    (group.commandIds || []).includes(id));
}

export function declaresReports(capabilities) {
  return capabilities?.moderation === true && (capabilities.sections || []).some(section =>
    section.key === 'moderation' && section.status === 'available');
}

// Retain stored declarations, while routing superseded governance surfaces to
// their existing task owners. No capability or endpoint is invented here.
export function adaptGovernanceControls(controls) {
  const tasks = new Set(['owner:access-requests', 'moderation:queue', 'moderation:restricted-channels']);
  return controls.map(control => ({ ...control, surfaces: (control.surfaces || []).filter(surface => !tasks.has(surface.commandId)).map(surface =>
    surface.commandId === 'access:invite-links' ? { ...surface, rows: { ...surface.rows,
      summaryPaths: (surface.rows?.summaryPaths || []).filter(field => ['status', 'expires_at', 'use_count'].includes(field.path)),
    } } : surface.commandId === 'comms:request-access' ? { ...surface,
      description: 'The owner can review your request in Channel access. This does not send a notification.',
      onSuccess: { ...surface.onSuccess, message: 'Request submitted. The owner can review it in Channel access.' },
    } : surface) }));
}
