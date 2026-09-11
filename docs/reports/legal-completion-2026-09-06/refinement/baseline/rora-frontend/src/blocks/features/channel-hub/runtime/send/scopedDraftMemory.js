export const HUB_DRAFT_MAX_TEXT = 2000;
export const HUB_DRAFT_MAX_SCOPES = 8;

function positiveId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function normalizeComposerScope(scope) {
  const normalized = {
    accountId: positiveId(scope?.accountId),
    verseId: positiveId(scope?.verseId),
    roomId: positiveId(scope?.roomId),
    channelId: positiveId(scope?.channelId),
  };
  if (Object.values(normalized).some((value) => value == null)) return null;
  return normalized;
}

export function composerScopeKey(scope) {
  const normalized = normalizeComposerScope(scope);
  if (!normalized) return null;
  return `${normalized.accountId}:${normalized.verseId}:${normalized.roomId}:${normalized.channelId}`;
}

function emptyDraft() {
  return { text: "", replyToMessageId: null, attachments: [], revision: 0 };
}

function cloneDraft(draft) {
  return {
    text: draft.text,
    replyToMessageId: draft.replyToMessageId,
    attachments: [],
    revision: draft.revision,
  };
}

export function createScopedDraftMemory({ maxScopes = HUB_DRAFT_MAX_SCOPES } = {}) {
  const drafts = new Map();

  function touch(key, draft) {
    drafts.delete(key);
    drafts.set(key, draft);
    while (drafts.size > maxScopes) drafts.delete(drafts.keys().next().value);
  }

  return Object.freeze({
    load(scope) {
      const key = composerScopeKey(scope);
      if (!key) return emptyDraft();
      const draft = drafts.get(key) || emptyDraft();
      touch(key, draft);
      return cloneDraft(draft);
    },
    save(scope, next) {
      const key = composerScopeKey(scope);
      if (!key) throw new TypeError("Draft scope is invalid");
      const text = String(next?.text ?? "");
      if (text.length > HUB_DRAFT_MAX_TEXT) {
        const error = new Error("Draft exceeds the Channel Hub text limit");
        error.code = "draft_too_long";
        throw error;
      }
      if (Array.isArray(next?.attachments) && next.attachments.length > 0) {
        const error = new Error("Reliable-send attachments are unavailable");
        error.code = "attachment_unavailable";
        throw error;
      }
      const current = drafts.get(key) || emptyDraft();
      const draft = {
        text,
        replyToMessageId: next?.replyToMessageId || null,
        attachments: [],
        revision: current.revision + 1,
      };
      touch(key, draft);
      return cloneDraft(draft);
    },
    clear(scope) {
      const key = composerScopeKey(scope);
      if (key) drafts.delete(key);
    },
    clearAll() {
      drafts.clear();
    },
    size() {
      return drafts.size;
    },
  });
}
