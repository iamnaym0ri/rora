import { getSafeNavigationTarget, toClientPath } from '../../utils/safeNavigation.js';

// Release 2.2.19c (owner): "make the enter button actually work, it should deep link to the verse in question. If they
// arent a member then it navs to the verse preview and the deep link should still maintain, if they exit the preview
// the deep link cancels. But if they join and enter while in the preview then the deep link navigates them straight
// to the post in question, should be the same for other verses, not just aesthetic posts".
//
// A DM's shared Verse post knows the reader's position from its shared-post read: a member enters the Verse at the post;
// a reader who may join goes to the Verse's preview, which carries the post (pendingPostEntry) only in its own
// navigation state. Leaving the preview drops that state, which is the cancel; joining or entering from it lands on
// the post (VersePreviewPage enterVerse).

// A Verse path: /verse/<slug>, then a surface, a query or nothing (the server's own is /verse/aesthetics?focusPostId=…).
const VERSE_PATH = /^\/verse\/([^/?#]+)(?:[/?#]|$)/;
const PREVIEW_PATH = /^\/main\/[^/?#]+\/preview$/;

function safeVersePath(candidate) {
  if (!candidate || typeof candidate !== 'string') return null;
  const target = getSafeNavigationTarget(candidate, { allowExternal: false });
  if (!target) return null;
  const path = toClientPath(target);
  return VERSE_PATH.test(path) ? path : null;
}

/** The post's own Verse path as a safe in-app path (the read's packet first, then the message's canonical one). */
export function sharedPostEnterPath(packet, sharedContent) {
  const candidates = [
    packet?.enterVerseUrl,
    Array.isArray(packet?.payload?.actions) ? packet.payload.actions.find(action => action?.key === 'enter_verse')?.endpoint : null,
    sharedContent?.enterVerseUrl,
    sharedContent?.navTarget?.enterVerseUrl,
  ];
  for (const candidate of candidates) {
    const path = safeVersePath(candidate);
    if (path) return path;
  }
  return null;
}

/**
 * What Enter does for this reader:
 *   { kind: 'enter', path }                  a member: straight to the post
 *   { kind: 'preview', path, previewPath }   may join: the preview, keeping the post
 *   { kind: 'open' }                         anything else: open the post as a tap on the card does
 */
export function sharedPostEnterAction(read, sharedContent) {
  const path = sharedPostEnterPath(read?.packet, sharedContent);
  if (!path) return { kind: 'open' };
  if (read?.access === 'member') return { kind: 'enter', path };
  const previewPath = String(read?.previewPath || sharedContent?.previewPath || '');
  if (read?.access === 'joinable' && PREVIEW_PATH.test(previewPath)) return { kind: 'preview', path, previewPath };
  return { kind: 'open' };
}

/** The post a Verse preview was opened to keep, validated; null when absent or not a safe Verse path. */
export function readPendingPostEntry(state) {
  const pending = state?.pendingPostEntry;
  const path = safeVersePath(pending?.path);
  if (!path || path !== pending.path) return null;
  let slug;
  try { slug = decodeURIComponent(VERSE_PATH.exec(path)[1]); } catch { return null; }
  const origin = pending.origin && typeof pending.origin === 'object' && !Array.isArray(pending.origin) ? pending.origin : null;
  return { path, slug, origin };
}

/** The kept post when entering `slug` from the preview (only that Verse's), else null. */
export function pendingPostEntryFor(pending, slug) {
  return pending && slug && pending.slug === String(slug) ? pending : null;
}
