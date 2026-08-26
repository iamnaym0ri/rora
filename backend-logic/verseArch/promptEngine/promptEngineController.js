// HYBRID CLUB — Phase 2 Prompt Engine Controller (HTTP boundary)
// Owner: maps the Prompt-Engine service results to HTTP. Every route is verse-
//   scoped by `:id` (the verseId) and authed; the service enforces the
//   instance-native permission matrix (owner/cohost create; member respond).

import { logger } from "../../shared/logger.js";
import * as service from "./promptEngineService.js";

function verseId(req) {
  const n = Number(req.params.id);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function userId(req) {
  return req.session?.user?.id || req.user?.id || null;
}

function send(res, result) {
  if (result && result.ok) return res.json(result);
  const status = result?.httpStatus || 400;
  return res.status(status).json({ error: result?.error || "request failed", code: result?.code || "ERROR" });
}

function guard(handler, label) {
  return async (req, res) => {
    const vid = verseId(req);
    if (vid == null) return res.status(400).json({ error: "valid verse id required", code: "BAD_VERSE_ID" });
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized", code: "UNAUTHENTICATED" });
    try {
      return await handler({ req, res, vid, uid });
    } catch (err) {
      logger.error({ err, context: `promptEngine.${label}`, verseId: vid }, `Prompt Engine ${label} failed`);
      return res.status(500).json({ error: "Prompt Engine request failed", code: "INTERNAL" });
    }
  };
}

export const getLoungeState = guard(async ({ res, vid, uid }) => {
  return send(res, await service.getLoungeState({ verseId: vid, userId: uid }));
}, "getLoungeState");

export const getLivePrompt = guard(async ({ res, vid }) => {
  const prompt = await service.getLivePromptForVerse({ verseId: vid });
  return res.json({ ok: true, prompt });
}, "getLivePrompt");

export const listPrompts = guard(async ({ req, res, vid }) => {
  const status = req.query?.status ? String(req.query.status) : null;
  const prompts = await service.listPromptsForVerse({ verseId: vid, status });
  return res.json({ ok: true, prompts });
}, "listPrompts");

export const createPrompt = guard(async ({ req, res, vid, uid }) => {
  const { text, responseShape, responseOptions, status } = req.body || {};
  return send(res, await service.createPrompt({ verseId: vid, userId: uid, text, responseShape, responseOptions, status }));
}, "createPrompt");

export const acceptSuggestedPrompt = guard(async ({ req, res, vid, uid }) => {
  const { text, shape, responseShape, options, responseOptions } = req.body || {};
  return send(res, await service.acceptSuggestedPrompt({
    verseId: vid, userId: uid, text, shape: shape || responseShape, options: options || responseOptions || [],
  }));
}, "acceptSuggestedPrompt");

export const updatePrompt = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.updatePrompt({ verseId: vid, userId: uid, promptId: req.params.promptId, patch: req.body || {} }));
}, "updatePrompt");

export const closePrompt = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.closePrompt({ verseId: vid, userId: uid, promptId: req.params.promptId }));
}, "closePrompt");

export const archivePrompt = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.archivePrompt({ verseId: vid, userId: uid, promptId: req.params.promptId }));
}, "archivePrompt");

export const getResponses = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.getPromptResponses({ verseId: vid, userId: uid, promptId: req.params.promptId }));
}, "getResponses");

export const respond = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.respondToPrompt({ verseId: vid, userId: uid, promptId: req.params.promptId, value: (req.body || {}).value }));
}, "respond");

export const deleteResponse = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.deletePromptResponse({ verseId: vid, userId: uid, responseId: req.params.responseId }));
}, "deleteResponse");

export const react = guard(async ({ req, res, vid, uid }) => {
  return send(res, await service.reactToPromptResponse({ verseId: vid, userId: uid, responseId: req.params.responseId, reaction: (req.body || {}).reaction || "like" }));
}, "react");

export const getAnalytics = guard(async ({ res, vid }) => {
  return send(res, await service.getPromptAnalytics({ verseId: vid }));
}, "getAnalytics");

export const getResponseModerationTarget = guard(async ({ req, res, vid }) => {
  return send(res, await service.getPromptResponseModerationTarget({ verseId: vid, responseId: req.params.responseId }));
}, "getResponseModerationTarget");
