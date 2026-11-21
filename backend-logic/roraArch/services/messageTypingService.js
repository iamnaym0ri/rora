// REFINEMENT List 01 S2: the Main DM typing indicator's transport.
//
//   POST /rora/main/messages/threads/:threadId/typing   { "typing": true|false }   -> 204
//
// Ephemeral: nothing is written. A ping from a current participant publishes
// `messages.typing` on `messages.typing:<threadId>` to each other participant
// with no block either way (realtimeContract.js). Answers:
//   400 a thread id that is not a positive integer, or a body without a boolean `typing`;
//   404 the caller is not a participant (or the thread does not exist: the same answer);
//   204 everything else, including a ping over the limit (dropped) and a failure to
//       publish: typing is best-effort, so the client never has an error to show.
// Limit (the repo's keyed limiter): one accepted start ping and one accepted stop ping
// per user per thread per 2 s. Start and stop count apart, so a stop right after a
// start still reaches the other side instead of leaving "typing" up until it expires.
import { logger } from "../../shared/logger.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import * as messagingModel from "../models/messagingModel.js";
import * as blockModel from "../models/blockModel.js";
import * as verseHubModel from "../models/verseHubModel.js";
import { emitMainThreadTyping } from "../../realtimeArch/realtimeEmit.js";

export const TYPING_PING_WINDOW_SECONDS = 2;
const THREAD_ID = /^[1-9][0-9]{0,15}$/;

export async function postThreadTyping(req, res) {
  const userId = Number(req.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) return res.status(401).json({ message: "Unauthorized" });
  const rawThreadId = String(req.params?.threadId ?? "");
  if (!THREAD_ID.test(rawThreadId) || !Number.isSafeInteger(Number(rawThreadId))) {
    return res.status(400).json({ code: "invalid_thread_id", message: "Invalid thread id" });
  }
  const typing = req.body?.typing;
  if (typeof typing !== "boolean") return res.status(400).json({ code: "validation_error", message: "typing must be true or false" });
  const threadId = Number(rawThreadId);

  try {
    // Before any database read: an over-limit ping costs one counter and nothing else.
    const limit = await rateLimitKeyed({
      key: `msg-typing:${userId}:${threadId}:${typing ? "start" : "stop"}`,
      windowSec: TYPING_PING_WINDOW_SECONDS,
      limit: 1,
    });
    if (!limit?.allowed) return res.status(204).end();

    const seats = await messagingModel.listSeats(threadId);
    if (!seats.some((seat) => Number(seat.user_id) === userId)) {
      return res.status(404).json({ code: "thread_not_found", message: "Thread not found" });
    }
    const others = seats.map((seat) => Number(seat.user_id)).filter((id) => id !== userId);
    if (!others.length) return res.status(204).end();

    // Either direction: someone who blocked the sender, or whom the sender blocked, sees nothing.
    const blocked = new Set((await blockModel.getBidirectionalBlockedIds(userId)).map(Number));
    const recipientUserIds = others.filter((id) => !blocked.has(id));
    if (!recipientUserIds.length) return res.status(204).end();

    // The name DMs show (enrichThreadsWithUsers: `name`), never the username or email.
    const [sender] = await verseHubModel.getUsersByIds([userId]);
    emitMainThreadTyping({ threadId, userId, displayName: sender?.name ?? null, typing, recipientUserIds });
    return res.status(204).end();
  } catch (error) {
    logger.warn({ err: error, context: "messaging.typing" }, "Typing ping not published");
    return res.status(204).end();
  }
}
