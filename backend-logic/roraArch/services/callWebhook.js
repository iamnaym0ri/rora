import crypto from 'node:crypto';
import { supabase } from '../../shared/db.js';

function unavailable() {
  return Object.assign(new Error('Webhook processing unavailable'), { code: 'webhook_processing_unavailable' });
}

// Called only after LiveKit signature verification. A duplicate never replaces
// the first verified payload. Receipt and completion are separate transactions.
export async function acceptCallWebhook(event, db = supabase) {
  const eventId = event.id || `sha256:${crypto.createHash('sha256').update(JSON.stringify(event)).digest('hex')}`;
  const receipt = await db.from('call_webhook_events').insert({
    provider: 'livekit', event_id: eventId, event_type: event.event || 'unknown',
    payload: event, processed: false,
  });
  if (receipt.error && receipt.error.code !== '23505') throw unavailable();
  const result = await db.rpc('process_call_webhook_v2', { p_event_id: eventId });
  if (result.error || result.data !== true) throw unavailable();
}

// Pending receipts survive process restarts and do not depend on redelivery.
export async function drainCallWebhooks(db = supabase) {
  const result = await db.rpc('drain_call_webhooks_v2');
  if (result.error || !Number.isInteger(result.data) || result.data < 0) throw unavailable();
  return result.data;
}
