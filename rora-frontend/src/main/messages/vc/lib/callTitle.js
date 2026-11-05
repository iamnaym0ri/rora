export const CALL_TITLE_LIMIT = 20;

// Conversation identity, not current participant count, chooses the default.
export function defaultCallTitle({ kind = 'group', groupName = 'Rora', initiatorUsername = '' } = {}) {
  const name = String(kind === 'dm' ? initiatorUsername : groupName).trim().replace(/^@+/, '') || 'Rora';
  return `${name.slice(0, CALL_TITLE_LIMIT - 5).trimEnd()} call`;
}
