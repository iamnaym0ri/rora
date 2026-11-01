// PS-FUNC-API-066 (composer-stage-2026-11-01.1): the HTTP side of the composer stages. One factory per surface:
// `authorize(req)` proves the account may compose there and returns { userId, scope }. It runs BEFORE multipart bytes
// are buffered (so a denied caller never uploads) and again after (parsing may take a while). The stage is the
// account's own private upload; publication authority stays with Create/Send, which re-check everything at commit.
import { logger } from './logger.js';
import { mediaError, sendMediaError, toTypedMediaError } from './mediaErrors.js';
import { COMPOSER_STAGE_CONTRACT, composerStageStatus, stageComposerMedia } from './composerStagedMedia.js';

function respondFailure(res, error, context) {
  if (res.headersSent || res.destroyed) return;
  if (sendMediaError(res, toTypedMediaError(error))) return;
  if (error?.attachmentBoundary) return res.status(error.status).json({ code: error.code });
  logger.warn({ context, code: error?.code }, 'Composer stage unavailable');
  return sendMediaError(res, mediaError('media_upload_transient'));
}

export function makeComposerStageHandlers({ kind, authorize, context }) {
  const preAuthorize = async (req, res, next) => {
    try { await authorize(req); return next(); } catch (error) { return respondFailure(res, error, context); }
  };
  const stage = async (req, res) => {
    try {
      const { userId, scope } = await authorize(req);
      const result = await stageComposerMedia({ kind, userId, scope, operationId: req.params.operationId,
        slot: req.params.slot, source: req.body?.source, file: req.file });
      return res.status(201).json({ contract: COMPOSER_STAGE_CONTRACT, ...result });
    } catch (error) { return respondFailure(res, error, context); }
  };
  // POST keeps the private filename out of URL and query logs. It only reads.
  const status = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const { userId, scope } = await authorize(req);
      const result = await composerStageStatus({ kind, userId, scope, operationId: req.params.operationId,
        slot: req.params.slot, source: req.body?.source });
      return res.json({ contract: COMPOSER_STAGE_CONTRACT, ...result });
    } catch (error) { return respondFailure(res, error, context); }
  };
  return { preAuthorize, stage, status };
}
