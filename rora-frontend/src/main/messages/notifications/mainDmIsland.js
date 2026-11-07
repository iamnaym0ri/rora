import { verseDisplayName } from '../../utils/verseDisplay.js';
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
  if (types.some(x => x === 'gif' || x === 'image/gif')) return 'Sent a GIF';
  if (types.some(x => x.startsWith('image'))) return 'Sent a photo';
  if (types.some(x => x.startsWith('video'))) return 'Sent a video';
  if (types.some(x => x.startsWith('audio'))) return 'Sent audio';
  return types.length || body === '[attachment]' ? 'Sent a file' : 'Sent a message';
}

export function mainDmNotice(thread, accountId) {
  const message = thread?.lastMessage;
  if (!['dm', 'group'].includes(thread?.kind) || thread?.verseId || thread?.verseKey
    || thread?.restricted || thread?.closedAt || !(Number(thread?.unreadCount) > 0)
    || !message?.id || !thread?.id || !message?.senderId || key(message.senderId) === key(accountId)
    || message.pending || message.failed || (message._moderation && message._moderation.viewerVisibility !== 'full') || message.visibleAt === null) return null;
  const sender = (thread.participantProfiles || []).find(x => key(x.id) === key(message.senderId))
    || (key(thread.counterpart?.id) === key(message.senderId) ? thread.counterpart : null);
  if (!sender) return null;
  const at = Date.parse(message.visibleAt || message.createdAt || '');
  if (!Number.isFinite(at)) return null;
  return { threadId: key(thread.id), messageId: key(message.id), senderId: key(message.senderId), at,
    name: text(sender.name || sender.username) || 'Someone', avatar: sender.pfp || sender.profilePicture || null,
    preview: mainDmPreview(message), accountId: key(accountId) };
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
        const notices = snapshot.threads.map(row => mainDmNotice(row, accountId)).filter(Boolean);
        if (current) {
          const still = notices.find(x => x.messageId === current.messageId && x.threadId === current.threadId);
          if (!snapshot.enabled || !still || key(activeThread()) === current.threadId
            || still.preview !== current.preview || still.name !== current.name || still.avatar !== current.avatar) dismiss();
        }
        const fresh = notices.filter(x => !seen.has(x.messageId) && baseline !== null && x.at >= baseline && x.at <= now() + 60000);
        for (const thread of snapshot.threads) if (thread?.lastMessage?.id) seen.add(key(thread.lastMessage.id));
        // IDs only, never persistent text, pictures or credential storage.
        if (seen.size > 512) seen = new Set([...seen].slice(-512));
        if (baseline === null) { baseline = now(); return; }
        if (!snapshot.enabled) { dismiss(); return; }
        const candidate = fresh.filter(x => x.threadId !== key(activeThread())).sort((a,b) => b.at-a.at)[0];
        if (!candidate) {
          const prior = current;
          if (prior) {
            const allowed = await checkSender(prior.senderId, job.controller.signal);
            if (valid() && !allowed && current === prior) dismiss();
          }
          return;
        }
        const allowed = await checkSender(candidate.senderId, job.controller.signal);
        if (!valid() || !allowed || candidate.threadId === key(activeThread())) return;
        publish(candidate);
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
    activeChanged() { if (current?.threadId === key(activeThread())) dismiss(); },
    stop() { suspend(); stopped = true; },
  };
}
