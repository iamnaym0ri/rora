import { withPostMutationCounts } from "../services/postMutationCounts.js";
import { projectVerseComments } from '../services/verseCommentProjection.js';
import { reliableCommentAccess } from './reliableCommentAccess.js';
import {
  OPERATION_TABLES, CANCELLABLE_OPERATION_KINDS, readOperationResult, operationError, operationTombstoned, cancelOperation,
} from './operationIdentity.js';
import * as messagingModel from '../models/messagingModel.js';
import { isBlocked } from '../models/blockModel.js';
import { accessiblePostReference } from '../services/mainPostAccess.js';
import { ownerMainMessageView } from '../services/messagingService.js';
import { toMainContentRow, toInteractionRow } from '../contracts/mainContentContract.js';
import { subjectVisible } from '../../pushArch/pushEligibility.js';
import { logger } from '../../shared/logger.js';
import { ownerProfileVerseComment } from '../services/profileVerseLibraryService.js';
import { heldOperationStatus, cancelHeldOperation, supersedeHeldOperation } from '../../moderationArch/textSafety/heldTextService.js';

// MAIN-B5 C5-1.4: comment edits (main_comment_edit) and Profile Verse
// comments (profile_verse_comment, profile_verse_comment_edit) have receipts
// too; their status reads exactly like a create's.
// Only the opt-in operations have receipts. These endpoints cannot
// execute, queue or replay any mutation; they return the authoritative outcome
// (IMPLEMENTATION-CONTRACTS §4.2, CLIENT-CONTRACT-C6 §1.2–1.3):
//   GET  200 {state:'committed', committed:true, result}  — including the
//            owner's held or removed message (owner view with _moderation and
//            the additive admission state; no 410 for the owner);
//        404 {code:'operation_not_found'}                  — exactly, for C5;
//        404 {code:'operation_cancelled', state:'cancelled'} — tombstoned.
//   POST …/cancel 200 {state:'cancelled'} | 200 {state:'committed', result}.
const OPERATION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UNAVAILABLE = Object.freeze({ status: 410, body: { code: 'operation_committed_unavailable', committed: true } });

function operationTarget(req) {
  const userId = Number(req.user?.id || req.session?.user?.id), kind = String(req.params.kind), id = String(req.params.operationId).toLowerCase();
  if (!userId) return { error: { status: 401, body: { code: 'unauthenticated' } } };
  if (!OPERATION_TABLES[kind] || !OPERATION_ID.test(id)) return { error: { status: 400, body: { code: 'invalid_operation_identity' } } };
  return { userId, kind, id };
}

/**
 * The committed result as its owner sees it, or `null` when even the owner can
 * no longer see it (deleted, left the thread, blocked).
 */
async function ownerResult(req, { userId, kind }, row) {
  if (kind === 'main_message') {
    const thread = await messagingModel.getThreadForUser(userId, row.thread_id, { limit: 1 });
    if (!thread) return null;
    if (thread.thread?.kind === 'dm') {
      const peer = (thread.thread.participants || []).find(person => Number(person.userId) !== userId);
      if (peer && await isBlocked(userId, peer.userId)) return null;
    }
    const message = await messagingModel.findMessageForParticipant({ userId, threadId: row.thread_id, messageId: row.id });
    const payload = message ? await ownerMainMessageView(userId, message) : null;
    return payload ? { message: 'Message sent', threadId: row.thread_id, payload } : null;
  }
  if (kind === 'profile_verse_comment' || kind === 'profile_verse_comment_edit') {
    return ownerProfileVerseComment(row, userId);
  }
  const postId = kind === 'main_post' ? row.id : row.post_id;
  const post = await accessiblePostReference(postId, userId);
  if (!post || !await subjectVisible(kind === 'main_post' ? 'post' : 'comment', row.id)) return null;
  if ((kind === 'main_comment' || kind === 'main_comment_edit') && post.verse_type != null) {
    await reliableCommentAccess(req, post, userId, { compatibility: false });
    const [projected] = await projectVerseComments({ post, rows: [row], viewerId: userId });
    return withPostMutationCounts({ interaction: { ...toInteractionRow(row, {
      userId, username: projected.username, displayName: projected.author?.displayName || projected.username,
      pfp: projected.pfp, profileVisibility: 'verse',
    }), ...projected } }, postId, userId, req.viewerEligibility);
  }
  const user = req.session?.user || req.user;
  const author = { userId, username: user.username, displayName: user.name, pfp: user.pfp };
  return kind === 'main_post' ? toMainContentRow(row, author, false) : withPostMutationCounts({ interaction: { ...toInteractionRow(row, author), postId: row.post_id } }, postId, userId, req.viewerEligibility);
}

function failure(res, error, context) {
  const known = operationError(error);
  if (known) return res.status(known.status).json(known.body);
  logger.warn({ context, code: error?.code }, 'Submission outcome unavailable');
  res.set('Retry-After', '3');
  return res.status(503).json({ code: 'operation_status_unavailable' });
}

export async function getOperationResult(req, res) {
  const target = operationTarget(req);
  if (target.error) return res.status(target.error.status).json(target.error.body);
  const { userId, kind, id } = target;
  try {
    const row = await readOperationResult({ userId, kind, id });
    if (!row) {
      if (await operationTombstoned({ userId, kind, id })) return res.status(404).json({ code: 'operation_cancelled', state: 'cancelled' });
      // PS-SAFE-API-011: an operation the text filter held has no receipt yet;
      // its held record answers (202 held, 422 refused, 404 cancelled, 410
      // released, 409 held_text_outcome_unknown when a release's outcome could
      // not be established: do not resend).
      const held = await heldOperationStatus({ userId, kind, operationId: id });
      if (held) return res.status(held.status).json(held.body);
      return res.status(404).json({ code: 'operation_not_found' });
    }
    const result = await ownerResult(req, target, row);
    if (!result) return res.status(UNAVAILABLE.status).json(UNAVAILABLE.body);
    return res.json({ state: 'committed', committed: true, operationId: id, result });
  } catch (error) {
    return failure(res, error, 'reliableActions.resolve');
  }
}

export async function cancelOperationRequest(req, res) {
  const target = operationTarget(req);
  if (target.error) return res.status(target.error.status).json(target.error.body);
  const { userId, kind, id } = target;
  try {
    // PS-SAFE-API-011: a held operation is cancelled through cancelHeldWrite,
    // whatever its kind. A committed receipt always answers first.
    const committed = await readOperationResult({ userId, kind, id }).catch(error => {
      if (error?.code === 'operation_committed_unavailable') return true;
      throw error;
    });
    if (!committed) {
      // One truthful outcome across the receipt, the fence and the held record
      // (heldTextService.cancelHeldWrite; the iMac's review #1293, R1): the
      // fence runs first for main_message/main_comment, and its `committed`
      // answer is the answer.
      const held = await cancelHeldOperation({ userId, kind, operationId: id }, { fence: args => cancelOperation(args) });
      if (held?.committed) {
        const row = await readOperationResult({ userId, kind, id }).catch(error => {
          if (error?.code === 'operation_committed_unavailable') return null;
          throw error;
        });
        const result = row ? await ownerResult(req, target, row) : null;
        return res.json({ state: 'committed', committed: true, operationId: id, heldId: held.body.heldId, result });
      }
      if (held) return res.status(held.status).json(held.body);
    } else {
      // Committed: a held copy of the same operation can never be sent; close it (no notice).
      await supersedeHeldOperation({ userId, kind, operationId: id });
    }
  } catch (error) {
    if (error?.code === 'held_text_unavailable') {
      // Nothing was changed by this request (the fence did not answer, or the
      // held record could not be read or written): retry the cancel.
      logger.warn({ context: 'reliableActions.cancel', code: error.code }, 'Held operation cancel unavailable');
      res.set('Retry-After', '3');
      return res.status(503).json({ code: 'temporarily_unavailable' });
    }
    return failure(res, error, 'reliableActions.cancel');
  }
  if (!CANCELLABLE_OPERATION_KINDS.has(kind)) return res.status(400).json({ code: 'operation_cancel_unsupported' });
  try {
    const outcome = await cancelOperation({ userId, kind, id });
    if (outcome.state === 'cancelled') return res.json({ state: 'cancelled' });
    // Committed first: the answer is the real message, never "recalled". The
    // owner may delete it through the ordinary delete.
    const row = await readOperationResult({ userId, kind, id }).catch(error => {
      if (error?.code === 'operation_committed_unavailable') return null;
      throw error;
    });
    const result = row ? await ownerResult(req, target, row) : null;
    return res.json({ state: 'committed', committed: true, result });
  } catch (error) {
    if (error?.code === 'operation_cancel_unavailable') {
      logger.warn({ context: 'reliableActions.cancel', schemaMissing: Boolean(error.schemaMissing) }, 'Cancellation unavailable');
      res.set('Retry-After', '3');
      return res.status(503).json({ code: 'temporarily_unavailable' });
    }
    return failure(res, error, 'reliableActions.cancel');
  }
}
