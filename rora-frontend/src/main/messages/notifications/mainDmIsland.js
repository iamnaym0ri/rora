import { verseDisplayName } from '../../utils/verseDisplay.js';
import { isThreadMuted } from '../lib/conversationActions.js';
const key = value => String(value ?? '').trim();
const text = value => [...String(value || '')].map(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c).join('').trim();
const WORK_RECIPES = new Set(['reader', 'showcase_wall']);
const WORK_TYPES = new Set(['reader_work', 'showcase_work']);
// What was shared, and from which Verse (owner, 6 Nov): "Sent a work from
// Broadr", "Sent a post from Aesthetic Verse", "Sent a video from …". The
// thread list rebuilds every shared card for its reader on each read, so
// these are the reader's current view, never the stored snapshot.
export function sharedContentPreview(shared = {}) {
  const kind = String(shared.contentType || '');
  if (kind === 'profile') return 'Shared a profile';
  if (kind === 'verse') return 'Shared a Verse';
  if (shared.unavailable || shared.access === 'unavailable' || shared.access === 'locked') return 'Shared a post';
  const recipe = String(shared.recipeKey || shared.navTarget?.params?.recipeKey || '').toLowerCase();
  const media = Array.isArray(shared.media) ? shared.media : [];
  const what = WORK_TYPES.has(kind) || WORK_RECIPES.has(recipe) ? 'work'
    : media.some(item => /^video/i.test(String(item?.type || item?.mimeType || ''))) ? 'video' : 'post';
  const fromVerse = shared.source === 'verse' || kind === 'verse_post' || WORK_TYPES.has(kind);
  if (!fromVerse) return `Sent a ${what}`;
  const verse = shared.verse && typeof shared.verse === 'object' ? shared.verse : {};
  const name = verseDisplayName({ slug: verse.slug || shared.verseSlug || null, verseType: shared.verseType || null,
    verseName: verse.name || shared.verseName || null, isPredefined: verse.isPredefined, identity: verse.identity }, '');
  return name ? `Sent a ${what} from ${text(name)}` : `Sent a ${what} from a Verse`;
}

export function mainDmPreview(message) {
  const meta = message?.meta || {};
  // Shared post snapshots are not notification text or image authority.
  if (meta.sharedContent) return sharedContentPreview(meta.sharedContent);
  const body = text(message?.body);
  if (body && body !== '[attachment]') return body.slice(0, 240);
  const media = message?.attachments || meta.attachments || meta.media || [];
  const types = Array.isArray(media) ? media.map(x => String(x?.type || x?.mimeType || x?.mediaType || '').toLowerCase()) : [];
  // Release 2.2.19i: an animated upload may be stored as animated WebP, marked `animated`.
  if (types.some(x => x === 'gif' || x === 'image/gif') || (Array.isArray(media) && media.some(x => x?.animated === true))) return 'Sent a GIF';
  if (types.some(x => x.startsWith('image'))) return 'Sent a photo';
  if (types.some(x => x.startsWith('video'))) return 'Sent a video';
  if (types.some(x => x.startsWith('audio'))) return 'Sent audio';
  return types.length || body === '[attachment]' ? 'Sent a file' : 'Sent a message';
}

// Release 2.2.19n (owner, 20 Nov: N19): a conversation the reader muted never rings here either, until its mute ends.
export function mainDmNotice(thread, accountId, now = Date.now()) {
  const message = thread?.lastMessage;
  if (!['dm', 'group'].includes(thread?.kind) || thread?.verseId || thread?.verseKey
    || thread?.restricted || thread?.closedAt || isThreadMuted(thread, now) || !(Number(thread?.unreadCount) > 0)
    || !message?.id || !thread?.id || !message?.senderId || key(message.senderId) === key(accountId)
    || message.pending || message.failed || (message._moderation && message._moderation.viewerVisibility !== 'full') || message.visibleAt === null) return null;
  const sender = (thread.participantProfiles || []).find(x => key(x.id) === key(message.senderId))
    || (key(thread.counterpart?.id) === key(message.senderId) ? thread.counterpart : null);
  if (!sender) return null;
  const at = Date.parse(message.visibleAt || message.createdAt || '');
  if (!Number.isFinite(at)) return null;
  return { threadId: key(thread.id), messageId: key(message.id), senderId: key(message.senderId), at,
    // @username, as everywhere else people are named (owner, 7 Nov).
    name: (text(sender.username).replace(/^@+/, '') ? `@${text(sender.username).replace(/^@+/, '')}` : text(sender.name)) || 'Someone',
    avatar: sender.pfp || sender.profilePicture || null,
    preview: mainDmPreview(message), accountId: key(accountId), unread: Math.max(1, Number(thread.unreadCount) || 1) };
}

const sameEntry = (a, b) => a.messageId === b.messageId && a.preview === b.preview && a.name === b.name && a.avatar === b.avatar;

// One island for everything that arrived while it is up (owner, 7 Nov): one
// person in one conversation shows their message; more than that becomes
// "A and B messaged" / "A, B and others messaged" over "N new messages",
// with up to three pictures stacked and "+N" for the rest.
export function mainDmIslandView(entries, accountId) {
  const rows = [...entries].sort((a, b) => b.at - a.at);
  if (!rows.length) return null;
  const senders = [];
  for (const row of rows) if (!senders.some(person => person.id === row.senderId)) senders.push({ id: row.senderId, name: row.name, avatar: row.avatar });
  const total = rows.reduce((sum, row) => sum + row.unread, 0);
  const latest = rows[0];
  const base = { accountId: key(accountId), entries: rows, senders, total, messageId: latest.messageId, at: latest.at };
  if (rows.length === 1) return { ...latest, ...base, multi: false };
  const [first, second] = senders;
  const name = senders.length === 1 ? first.name
    : senders.length === 2 ? `${first.name} and ${second.name} messaged` : `${first.name}, ${second.name} and others messaged`;
  return { ...base, multi: true, threadId: null, senderId: senders.length === 1 ? first.id : null, name, avatar: null,
    preview: `${total} new message${total === 1 ? '' : 's'}`, extra: Math.max(0, senders.length - 3) };
}

// A doorbell is only a reason to read. Baseline/resume never announces history;
// only a newly observed, readable incoming message from a fresh snapshot can show.
export function createMainDmIslandController({ accountId, boundary, load, checkSender, onNotice,
  visible = () => true, activeThread = () => null, now = Date.now }) {
  const generation = boundary.capture();
  let stopped = false, epoch = 0, flight = null, again = false, baseline = null;
  let seen = new Set(), current = null;
  const live = () => !stopped && boundary.current(generation) && key(boundary.account()) === key(accountId);
  const publish = value => { current = value; if (live()) onNotice(value); };
  const dismiss = expected => { if (!expected || current === expected) publish(null); };
  const suspend = () => { epoch++; flight?.controller.abort(); flight = null; again = false; baseline = null; seen.clear(); dismiss(); };
  async function refresh() {
    if (!live() || !visible()) return;
    if (flight) { again = true; return flight.promise; }
    const job = { epoch, controller: new AbortController() };
    const valid = () => live() && epoch === job.epoch && visible();
    flight = job;
    job.promise = (async () => {
      try {
        const snapshot = await load(job.controller.signal);
        if (!valid()) return;
        if (!Array.isArray(snapshot?.threads)) throw Error('Invalid thread snapshot');
        const readAt = now();
        const notices = snapshot.threads.map(row => mainDmNotice(row, accountId, readAt)).filter(Boolean);
        const byThread = new Map(notices.map(x => [x.threadId, x]));
        // What is already showing stays only while it is still unread, unchanged
        // and not the open conversation; an edit or removal takes it away.
        const shown = current;
        let kept = (shown?.entries || []).filter(entry => {
          const still = byThread.get(entry.threadId);
          return still && sameEntry(still, entry) && key(activeThread()) !== entry.threadId;
        }).map(entry => ({ ...entry, unread: byThread.get(entry.threadId).unread }));
        const fresh = notices.filter(x => !seen.has(x.messageId) && baseline !== null && x.at >= baseline && x.at <= now() + 60000);
        for (const thread of snapshot.threads) if (thread?.lastMessage?.id) seen.add(key(thread.lastMessage.id));
        // IDs only, never persistent text, pictures or credential storage.
        if (seen.size > 512) seen = new Set([...seen].slice(-512));
        if (baseline === null) { baseline = now(); return; }
        if (!snapshot.enabled) { dismiss(); return; }
        const candidates = fresh.filter(x => x.threadId !== key(activeThread())).sort((a,b) => b.at-a.at).slice(0, 8);
        // Every sender shown is checked again on each read, so a block or
        // restriction made meanwhile takes them off the island.
        const senderIds = [...new Set([...candidates, ...kept].map(x => x.senderId))].slice(0, 8);
        const allowed = new Map();
        for (const id of senderIds) {
          allowed.set(id, await checkSender(id, job.controller.signal));
          if (!valid()) return;
        }
        // Swiped away (or changed) while this read waited: nothing it held
        // comes back.
        if (current !== shown) kept = kept.filter(entry => current?.entries?.some(row => row.threadId === entry.threadId && sameEntry(row, entry)));
        kept = kept.filter(entry => allowed.get(entry.senderId) === true);
        const added = candidates.filter(x => allowed.get(x.senderId) === true && x.threadId !== key(activeThread()));
        const entries = new Map(kept.map(entry => [entry.threadId, entry]));
        for (const x of added) entries.set(x.threadId, x);
        const unchanged = current && entries.size === current.entries.length
          && current.entries.every(entry => entries.get(entry.threadId) && sameEntry(entries.get(entry.threadId), entry)
            && entries.get(entry.threadId).unread === entry.unread);
        if (unchanged) return;
        if (!entries.size) { if (current) publish(null); return; }
        if (!current && !added.length) return;
        publish(mainDmIslandView([...entries.values()], accountId));
      } catch {
        if (valid()) { baseline = null; seen.clear(); dismiss(); }
      } finally {
        if (flight === job) {
          flight = null;
          if (again && valid()) { again = false; void refresh(); }
        }
      }
    })();
    return job.promise;
  }
  return { refresh, suspend, dismiss,
    activeChanged() {
      if (!current) return;
      const rest = current.entries.filter(entry => entry.threadId !== key(activeThread()));
      if (rest.length !== current.entries.length) publish(rest.length ? mainDmIslandView(rest, accountId) : null);
    },
    stop() { suspend(); stopped = true; },
  };
}
