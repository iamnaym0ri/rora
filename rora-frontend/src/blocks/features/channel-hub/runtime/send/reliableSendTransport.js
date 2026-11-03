import { attachmentRules } from "../../../../../main/messages/lib/attachmentTypes.js";
import { HUB_PROVIDER_GIF_RELEASE, isProviderGifAttachment, providerGifAttachment } from '../../../../../main/messages/lib/hubProviderGif.js';
import { MESSAGE_UPLOAD_TIMEOUT_MS } from "../../../../../main/messages/lib/attachmentRelease.js";
import { HELD_TEXT_PATH, readHeldOperation, readHeldTextPages } from '../../../../../platform/heldText.js';
import { textScreeningOutcome } from '../../../../../platform/textScreeningOutcome.js';
import { unusableFileError } from '../../../../../platform/mediaRefusal.js';
import { hubReviewScope, hubReviewOperation, hubReviewReceipt, hubReviewItems } from './hubHeldReview.js';
import {
  HUB_MAX_STAGE_ORDINAL,
  parseHubAttachmentStageReceipt,
  parseHubReliableSendReceipt,
  validateHubSendAction,
} from "../../contracts/sendRetryContract.js";

const MAX_RETRY_AFTER_MS = 60_000;

export class ReliableSendTransportError extends Error {
  constructor(category, {
    status = 0,
    retryable = false,
    ambiguous = false,
    retryAfterMs = null,
  } = {}) {
    super(category);
    this.name = "ReliableSendTransportError";
    this.code = "reliable_send_transport_error";
    this.category = category;
    this.status = status;
    this.retryable = retryable;
    this.ambiguous = ambiguous;
    this.retryAfterMs = retryAfterMs;
  }
}

function retryAfterMs(value, now = Date.now()) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Math.min(Number(raw) * 1000, MAX_RETRY_AFTER_MS);
  const date = Date.parse(raw);
  if (!Number.isFinite(date)) return null;
  return Math.max(0, Math.min(date - now, MAX_RETRY_AFTER_MS));
}

function classifyFailure(error) {
  const status = Number(error?.response?.status || 0);
  const screening = textScreeningOutcome(error);
  if (screening) return new ReliableSendTransportError(screening.refused ? 'content_refused' : 'text_screening_unavailable', { status });
  const code = String(error?.response?.data?.code || "").trim().toUpperCase();
  if (status === 410 && code === 'CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE') {
    return new ReliableSendTransportError('committed_unavailable', { status });
  }
  if (error?.response?.data?.committed === true || code === 'HELD_TEXT_OUTCOME_UNKNOWN') {
    return new ReliableSendTransportError('network_ambiguous', { status, retryable: true, ambiguous: true });
  }
  const cancelled = error?.code === "ERR_CANCELED" || error?.name === "CanceledError";
  if (cancelled) {
    return new ReliableSendTransportError("cancelled_ambiguous", {
      retryable: true,
      ambiguous: true,
    });
  }
  if (!status) {
    return new ReliableSendTransportError("network_ambiguous", {
      retryable: true,
      ambiguous: true,
    });
  }
  if (status === 429) {
    return new ReliableSendTransportError("rate_limited", {
      status,
      retryable: true,
      ambiguous: false,
      retryAfterMs: retryAfterMs(error?.response?.headers?.["retry-after"]),
    });
  }
  if (status >= 500) {
    return new ReliableSendTransportError("temporary_unavailable", {
      status,
      retryable: true,
      ambiguous: true,
    });
  }
  if (code === "CHANNEL_HUB_IDEMPOTENCY_CONFLICT" || code === 'IDEMPOTENCY_CONFLICT') {
    return new ReliableSendTransportError("idempotency_conflict", { status, ambiguous: true });
  }
  if (code === "CHANNEL_HUB_ATTACHMENT_UNAVAILABLE") {
    return new ReliableSendTransportError("attachment_unavailable", { status });
  }
  if (code === "CSRF_INVALID") {
    return new ReliableSendTransportError("csrf_rejected", { status });
  }
  if (status === 401) return new ReliableSendTransportError("unauthenticated", { status });
  if (status === 403) return new ReliableSendTransportError("access_denied", { status });
  if (status === 404) return new ReliableSendTransportError("target_unavailable", { status });
  if (status === 409 || status === 410) return new ReliableSendTransportError('network_ambiguous', { status, retryable: true, ambiguous: true });
  return new ReliableSendTransportError("invalid_or_rejected", { status });
}

function classifyAttachmentFailure(error) {
  const status = Number(error?.response?.status || 0);
  const code = String(error?.response?.data?.code || "").trim().toUpperCase();
  if (unusableFileError(error)) return new ReliableSendTransportError(code.toLowerCase(), { status });
  const cancelled = error?.code === "ERR_CANCELED" || error?.name === "CanceledError";
  if (cancelled) return new ReliableSendTransportError("attachment_cancelled", { retryable: false });
  if (!status) return new ReliableSendTransportError("attachment_network_ambiguous", { retryable: true, ambiguous: true });
  if (status === 429) {
    return new ReliableSendTransportError("attachment_rate_limited", {
      status,
      retryable: true,
      retryAfterMs: retryAfterMs(error?.response?.headers?.["retry-after"]),
    });
  }
  if (status >= 500 || error?.response?.data?.retryable === true) {
    return new ReliableSendTransportError("attachment_storage_unavailable", { status, retryable: true, ambiguous: true });
  }
  if (code === "CHANNEL_HUB_ATTACHMENT_ACTION_CONFLICT") {
    return new ReliableSendTransportError("attachment_action_conflict", { status });
  }
  if (status === 401) return new ReliableSendTransportError("unauthenticated", { status });
  if (status === 403) return new ReliableSendTransportError("access_denied", { status });
  if (status === 404) return new ReliableSendTransportError("target_unavailable", { status });
  return new ReliableSendTransportError("attachment_rejected", { status });
}

export function createReliableSendTransport({ client, formDataFactory = () => new FormData(), providerGifEnabled = () => HUB_PROVIDER_GIF_RELEASE.enabled } = {}) {
  if (!client || typeof client.post !== "function") {
    throw new TypeError("Reliable send transport requires an HTTP client");
  }
  return Object.freeze({
    async send(action, { signal } = {}) {
      const validation = validateHubSendAction(action);
      if (!validation.ok) throw new ReliableSendTransportError("invalid_action");
      try {
        const response = await client.post(
          `/verses/${action.target.verseId}/channel-hub/messages/send`,
          action,
          { signal },
        );
        try {
          if (response?.status === 202 || response?.data?.code === 'content_held') {
            return { held: hubReviewReceipt(response, action) };
          }
          return parseHubReliableSendReceipt(response?.data, action);
        } catch {
          throw new ReliableSendTransportError("receipt_invalid", {
            status: Number(response?.status || 200),
            retryable: true,
            ambiguous: true,
          });
        }
      } catch (error) {
        if (error instanceof ReliableSendTransportError) throw error;
        throw classifyFailure(error);
      }
    },
    async readReview(action, { signal } = {}) {
      try {
        const item = await readHeldOperation(client, hubReviewOperation(action), hubReviewScope(action.target), { signal });
        if (item.kind !== 'create' || (action.replyToMessageId && item.context?.replyToMessageId !== action.replyToMessageId)) throw Error('Review target changed.');
        return item;
      } catch (error) {
        if (error?.response?.status === 404 && error.response.data?.code === 'held_operation_not_found') return null;
        throw error;
      }
    },
    async readReceipt(action, { signal } = {}) {
      if (!validateHubSendAction(action).ok) throw new ReliableSendTransportError('invalid_action');
      const { data } = await client.get(`/verses/${action.target.verseId}/channel-hub/messages/send-receipts/${action.actionKey}`, {
        signal, params: { roomId: action.target.roomId, channelId: action.target.channelId },
        timeout: 30000, headers: { 'Cache-Control': 'no-store' },
      });
      if (data?.contract !== 'cs6-hub-receipt-2026-11-01.3' || data.version !== 1 || data.actionKey !== action.actionKey
        || !['committed', 'committed_unavailable', 'held', 'cancelled', 'refused', 'unknown'].includes(data.state)
        || data.exactReplayAllowed !== false) throw new ReliableSendTransportError('receipt_invalid');
      if (data.state === 'committed') return { ...data, receipt: parseHubReliableSendReceipt(data.receipt, action) };
      return data;
    },
    async listReviews(target, { signal } = {}) {
      const scope = hubReviewScope(target);
      return hubReviewItems(await readHeldTextPages(client, {
        surface: scope.surface, targetType: scope.target.type, targetId: scope.target.id, ...scope.context,
      }, { signal }), target);
    },
    async withdrawReview(action, item, { signal } = {}) {
      // Re-validate the known identity before any mutation; never trust a UI id.
      const operation = hubReviewOperation(action);
      hubReviewItems({ ok: true, items: [item] }, action.target);
      if (item?.operation?.scope !== operation.scope || item?.operation?.id !== operation.id
        || !/^[0-9a-f-]{36}$/i.test(item?.heldId || '')) throw Error('Review operation changed.');
      const response = await client.post(`${HELD_TEXT_PATH}/${item.heldId}/withdraw`, {}, { signal });
      if (response?.status !== 200 || response.data?.ok !== true || response.data?.heldId !== item.heldId
        || response.data?.operationId !== action.actionKey || !['cancelled', 'committed'].includes(response.data?.state)) throw Error('Withdrawal could not be confirmed.');
      // A committed race is sent, never recalled. Read the durable .6 decision.
      return this.readReview(action, { signal });
    },
    async stageAttachment({ actionKey, target, ordinal = 0, file }, { signal, onProgress } = {}) {
      const expected = {
        actionKey,
        verseId: Number(target?.verseId),
        roomId: Number(target?.roomId),
        channelId: Number(target?.channelId),
        ordinal,
      };
      if (!/^[0-9a-f-]{36}$/i.test(String(actionKey || "")) || !file
        || !Number.isSafeInteger(ordinal) || ordinal < 0 || ordinal > HUB_MAX_STAGE_ORDINAL) {
        throw new ReliableSendTransportError("attachment_invalid");
      }
      const provider = isProviderGifAttachment(file);
      let body;
      if (provider) {
        if (!providerGifEnabled()) throw new ReliableSendTransportError('provider_gif_release_pending');
        let gif;
        try { gif = providerGifAttachment(file.gif).gif; } catch { throw new ReliableSendTransportError('attachment_invalid'); }
        body = { version: 1, actionKey, roomId: expected.roomId, channelId: expected.channelId, ordinal, gif };
      } else {
        const rule = attachmentRules("channelHub");
        if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > rule.maxBytes || !rule.mimes.includes(file.type)) {
          throw new ReliableSendTransportError("attachment_invalid");
        }
        body = formDataFactory();
        body.append("version", "1");
        body.append("actionKey", actionKey);
        body.append("roomId", String(expected.roomId));
        body.append("channelId", String(expected.channelId));
        body.append("ordinal", String(ordinal));
        body.append("attachment", file, file.name);
      }
      try {
        const response = await client.post(
          provider ? `/verses/${expected.verseId}/channel-hub/attachments/provider-gif` : `/verses/${expected.verseId}/channel-hub/attachments/stage`,
          body,
          {
            signal,
            timeout: MESSAGE_UPLOAD_TIMEOUT_MS,
            onUploadProgress(event) {
              if (typeof onProgress !== "function" || !Number.isFinite(event?.loaded)) return;
              const total = Number(event.total);
              onProgress(total > 0 ? Math.min(0.99, event.loaded / total) : null);
            },
          },
        );
        try {
          const receipt = parseHubAttachmentStageReceipt(response?.data, expected);
          if (typeof onProgress === "function") onProgress(1);
          return receipt;
        } catch {
          throw new ReliableSendTransportError("attachment_receipt_invalid", {
            status: Number(response?.status || 200),
            retryable: true,
            ambiguous: true,
          });
        }
      } catch (error) {
        if (error instanceof ReliableSendTransportError) throw error;
        throw classifyAttachmentFailure(error);
      }
    },
  });
}
export const __test = Object.freeze({ retryAfterMs, classifyFailure, classifyAttachmentFailure });
