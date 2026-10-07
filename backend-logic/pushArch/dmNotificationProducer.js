import { randomUUID } from 'node:crypto';
import { supabase } from '../shared/db.js';
import { logger } from '../shared/logger.js';
import { createInboxEvent } from '../roraArch/models/inboxModel.js';
import { checkCurrentEvent, checked, subjectVisible } from './pushEligibility.js';
import { columnAvailableOr } from '../shared/schemaCapabilities.js';
import { deliveredAtOf, isHeldRow } from '../roraArch/contracts/deliveryOrder.js';

/**
 * Is this message still held from its recipients (media admission)? A held
 * message has no visible_at, or a moderation state other than visible. This
 * gate sits in the producer itself — not only in the injectable eligibility
 * check — so no call path (an old-shaped send, a recovery sweep, a manual
 * notifyCommittedMessage) can write a recipient inbox event or arm a push for
 * a held message. Release re-arms the job; the outbox drainer claims it then.
 */
export async function messageHeldFromRecipients(message, { db = supabase, visible = subjectVisible } = {}) {
  if (!message) return true;
  if (isHeldRow(message, 'main_messages')) return true;
  return !(await visible('main_dm_message', message.id, db));
}

// One leased producer record is committed by the message INSERT trigger. Both
// the low-latency path and worker claim it; neither synthesizes history.
export async function recoverDmNotifications({ messageId = null, limit = 25, db = supabase,
  emit = createInboxEvent, eligibility = checkCurrentEvent, now = () => Date.now(), visible = subjectVisible } = {}) {
  const owner = randomUUID();
  const jobs = await checked(db.rpc('claim_main_message_notifications_v1', {
    p_owner: owner, p_limit: limit, p_message_id: messageId,
  }));
  let emitted = 0, retried = 0, held = 0;
  const columns = (await columnAvailableOr('main_messages', 'visible_at', false, { db }))
    ? 'id,thread_id,sender_id,created_at,visible_at,meta' : 'id,thread_id,sender_id,created_at';
  for (const job of jobs || []) {
    let success = false;
    try {
      const message = await checked(db.from('main_messages').select(columns).eq('id', job.message_id).maybeSingle());
      if (message && await messageHeldFromRecipients(message, { db, visible })) {
        // No recipient event while held. Finishing the job is correct: the
        // release path re-arms it (contract §3.4) and the drainer claims it.
        held += 1;
      } else if (message) {
        const deliveredAt = deliveredAtOf(message, 'main_messages') || message.created_at;
        const thread = await checked(db.from('main_message_threads').select('kind').eq('id',message.thread_id).maybeSingle());
        if (thread && ['dm','group'].includes(thread.kind)) {
          const seats = await checked(db.from('main_message_participants').select('user_id').eq('thread_id',message.thread_id).neq('user_id',message.sender_id));
          for (const seat of seats || []) {
            const event = { user_id: seat.user_id, actor_id: message.sender_id, event_type: 'direct_message_received',
              status: 'read', target_type: 'main_message', target_id: String(message.id), created_at: deliveredAt,
              nav_target: { route: 'messages', threadId: String(message.thread_id) } };
            const verdict = await eligibility(event, { db, now: now(), mode: 'emission' });
            if (verdict.retry) throw new Error('DM authority unavailable');
            if (!verdict.ok) continue;
            await emit({ userId: seat.user_id, actorId: message.sender_id, eventType: event.event_type,
              // Delivery carrier, never an additional unread counter. Main's
              // persisted seat last_read_at remains the message-read authority.
              status: 'read', message: 'You have a new message.', targetType: 'main_message', targetId: message.id,
              navTarget: event.nav_target, createdAt: deliveredAt,
              idempotencyKey: `dm:${message.id}:${seat.user_id}` });
            emitted += 1;
          }
        }
      }
      success = true;
    } catch (error) {
      retried += 1;
      logger.warn({ context: 'push.dmProducer', messageId: job.message_id, code: error?.code }, 'DM notification will retry within its budget');
    }
    await checked(db.rpc('finish_main_message_notification_v1', { p_message_id: job.message_id, p_owner: owner, p_success: success }));
  }
  return { claimed: jobs?.length || 0, emitted, retried, held };
}

export function notifyCommittedMessage(messageId) {
  void recoverDmNotifications({ messageId }).catch(error => {
    logger.warn({ context: 'push.dmProducer', messageId, code: error?.code }, 'Committed message notification awaits worker recovery');
  });
}
