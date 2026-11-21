// Only known empty composer fields qualify. Unknown fields may carry recovery
// state and must never be silently retired.
export function isEmptyMessageDraft(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, field]) => {
    if (['text', 'draft', 'content', 'fileRefusal', 'editDraft'].includes(key)) return field === '';
    if (['reply', 'replyTo', 'editingMessageId'].includes(key)) return field === null;
    if (['files', 'missingFiles'].includes(key)) return Array.isArray(field) && field.length === 0;
    // Where the caret was is not content (list 01 correction).
    if (key === 'selection') return field == null || Number.isFinite(field);
    if (key === 'gifHint') return field === false;
    return false;
  });
}
