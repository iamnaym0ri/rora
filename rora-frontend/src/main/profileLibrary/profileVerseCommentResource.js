import { normalizeSheetComment } from '../feed/commentModel.js';

// A Verse publication is not a recipe work. Preserve its own authority,
// Main-account author projection and {body} wire format.
export function profileVerseCommentResource(verse, { card = false } = {}) {
  const verseId = Number(verse?.verseId);
  if (!Number.isSafeInteger(verseId) || verseId <= 0) return null;
  const endpoint = `/rora/main/${card ? '' : 'profile/'}verses/${verseId}/comments`;
  const normalize = row => row && Number(row.verseId) === verseId
    ? normalizeSheetComment({ ...row, text: row.body, pfp: row.profilePicture, parentId: row.parentCommentId == null ? null : String(row.parentCommentId) }) : null;
  return {
    key: `profile-verse:${verseId}`, verseId, verseName: verse.name, recipeKey: 'profile_verse',
    endpoint, readEndpoint: endpoint, native: false, limit: 2000, reliable: true,
    readLimitNotice: 'This view may not include every comment or reply. More comments are not available from this view yet.',
    actionKind: 'profile_verse_comment', editKind: 'profile_verse_comment_edit', countReplies: true, rootRepliesOnly: true,
    readRows: data => (Array.isArray(data?.comments) ? data.comments : []).map(normalize).filter(Boolean),
    normalize,
    editBody: text => ({ body: text }),
    createBody: (text, parentId) => ({ body: text, parentCommentId: parentId || null }),
    acknowledge: (data, fields, { accountId } = {}) => {
      const row = normalize(data?.comment);
      if (!row || !/^[1-9]\d*$/.test(row.id) || !Number.isSafeInteger(Number(row.id))
        || !Number.isSafeInteger(Number(accountId)) || Number(accountId) <= 0
        || !/^[1-9]\d*$/.test(String(row.userId)) || Number(row.userId) !== Number(accountId)
        || row.text !== (fields.body ?? fields.text) || String(row.parentId || '') !== String(fields.parentCommentId || '')) {
        throw Error('The comment outcome could not be matched. Your saved text has been kept.');
      }
      return row;
    },
  };
}
