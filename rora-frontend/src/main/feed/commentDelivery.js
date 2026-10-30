import { ACTION_MAX_AGE, ACTION_MAX_ATTEMPTS } from '../../platform/reliableActions.js';

// Presentation policy only. The journal still performs the status-first,
// exact-body, same-operation-ID retry; this must never mint an alternate send.
export function commentDeliveryState(row, { canSend = true, now = Date.now() } = {}) {
  if (!row) return null;
  if (row.failureCode === 'held_text_outcome_unknown') return { retry: false, recover: true, label: 'Delivery could not be confirmed. Check the discussion before sending again.' };
  if (row.noReceipt) return { retry: false, recover: row.state === 'confirmed', label: row.state === 'confirmed'
    ? 'Submission received. Its outcome is being restored.' : row.state === 'failed'
      ? row.message || 'This submission was refused. Your draft is kept.'
      : 'This comment may already be sent. Its original text is kept; sending again is paused.' };
  // Stop forbids another POST, not an account-scoped receipt read. Even an
  // expired/access-refused attempt may later become readable and reconcile.
  if (row.stopped) return { retry: false, recover: row.state !== 'failed', label: row.state === 'failed'
    ? 'This submission was not sent. Your draft is kept.' : row.state === 'confirmed'
      ? 'Submission received. Further attempts cancelled on this device.' : 'Further attempts cancelled. This may already have been sent.' };
  if (row.committedUnavailable) return { retry: false, recover: false, label: 'Sent, but this discussion is no longer available.' };
  if (row.state === 'confirmed') return { retry: false, recover: true, label: 'Submission received. Its outcome could not be refreshed yet.' };
  if (!canSend || [401, 403, 404].includes(row.failureStatus)) return { retry: false, recover: false, label: 'You can no longer send to this discussion. Your text is kept.' };
  if (row.removal || ['operation_expired', 'operation_cancelled', 'idempotency_conflict', 'operation_committed_unavailable'].includes(row.failureCode)
    || now - row.at > ACTION_MAX_AGE || row.attempts >= ACTION_MAX_ATTEMPTS) {
    return { retry: false, recover: false, label: 'This saved submission cannot be retried safely. Your text is kept.' };
  }
  if (row.state === 'failed') return { retry: false, recover: false, label: 'This submission was refused. Your text is kept.' };
  return { retry: true, recover: true, label: 'Not confirmed.' };
}
