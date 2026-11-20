// Release 2.2.19n (owner, 20 Nov: N26): the Verse preview's info overlay, below the author row, explains the Verse in
// plain sentences with icons instead of raw manifest data ("use sentences and icons and simple explanation of the
// verse so that an average user might understand more ... a template per recipie if need be").
//
// buildVersePreviewGuide turns the preview payload into: what this Verse is (a template per recipe), how joining works
// for this viewer, what you can do in it, and a few facts at a glance. Icons are lucide names (VersePreviewGuide.jsx).

const RECIPES = Object.freeze({
  showcase_wall: {
    icon: 'Images',
    title: 'A Showcase Wall',
    intro: 'A gallery of finished work. Members post pieces they are proud of, and everyone can browse them, star the ones they love and talk about them.',
    unit: ['work', 'works'],
    actions: [
      ['ImagePlus', 'Post your own works once you are a member'],
      ['Star', 'Star the works you love'],
      ['MessageCircle', 'Comment on works and share them'],
    ],
  },
  reader: {
    icon: 'BookOpen',
    title: 'A Reader Verse',
    intro: 'A reading room for longer writing, like stories, essays and series. Members publish works you can read from start to finish.',
    unit: ['work', 'works'],
    actions: [
      ['BookOpen', 'Read works in a calm, focused view'],
      ['MessagesSquare', 'Join the discussion under each work'],
      ['Bookmark', 'Save works to finish later'],
    ],
  },
  aesthetic: {
    icon: 'Sparkles',
    title: 'An Aesthetic Verse',
    intro: 'A visual feed of pictures and moods. Members share images that fit its look, and you can like them, comment and share.',
    unit: ['post', 'posts'],
    actions: [
      ['ImagePlus', 'Share pictures that fit its mood'],
      ['Heart', 'Like and comment on posts'],
      ['Compass', 'Find new styles as you scroll'],
    ],
  },
  channel_hub: {
    icon: 'Radio',
    title: 'A Channel Hub',
    intro: 'A community home with a shared wall and conversation channels, where members post updates and talk about them together.',
    unit: ['post', 'posts'],
    actions: [
      ['MessagesSquare', 'Talk with members in its channels'],
      ['Newspaper', 'Follow what is posted on its wall'],
      ['Heart', 'Like and share what you enjoy'],
    ],
  },
});

const GENERIC = Object.freeze({
  icon: 'LayoutGrid',
  title: 'A Verse',
  intro: 'A space built by its owner for people who share an interest, with its own feed and its own way of doing things.',
  unit: ['post', 'posts'],
  actions: [
    ['Users', 'Meet people who share the interest'],
    ['MessageCircle', 'Join the conversation'],
    ['Heart', 'Like what you enjoy'],
  ],
});

const RECIPE_ALIASES = Object.freeze({ showcase: 'showcase_wall', aesthetics: 'aesthetic' });

/**
 * The Verse's recipe: the payload's own key (2.2.19n server S10). Without it, only the built-in Aesthetic Verse is
 * known by its key. Never the template key: every user-made Verse is built on `aesthetic_club`, whatever its recipe
 * (a Showcase read as "An Aesthetic Verse" on the A16), so an unknown recipe stays the plain "A Verse".
 */
export function previewRecipeKey(preview, verseKey = '') {
  const own = preview?.verse?.recipe_key || preview?.verse?.recipeKey || preview?.product?.recipeKey || '';
  const key = String(own).trim().toLowerCase();
  if (key) return RECIPE_ALIASES[key] || key;
  const verse = String(verseKey || preview?.verse?.slug || '').trim().toLowerCase();
  return verse === 'aesthetic' || verse === 'aesthetics' ? 'aesthetic' : '';
}

function kindFor(recipeKey, kindLabel) {
  if (RECIPES[recipeKey]) return RECIPES[recipeKey];
  if (!kindLabel) return GENERIC;
  const article = /^[aeiou]/i.test(kindLabel) ? 'An' : 'A';
  return { ...GENERIC, title: `${article} ${kindLabel} Verse` };
}

const JOIN = Object.freeze({
  member: ['CircleCheck', 'You are a member. Tap Enter to jump back in.'],
  joinable: ['DoorOpen', 'Anyone can join. Tap Join to take part.'],
  requestable: ['Lock', 'This Verse is invite only. Ask to join, and its owner decides.'],
  requested: ['Hourglass', 'Your request to join is waiting for the owner.'],
  accept_invite: ['MailOpen', 'You have been invited. Tap Accept invite to join.'],
  in_development: ['Hammer', 'Coming soon. Rora is still building this Verse.'],
  locked: ['Lock', 'Joining is closed right now.'],
  dormant: ['Moon', 'This Verse is resting right now, so it can’t be entered.'],
  catalog: ['LogIn', 'Sign in to Rora to join and take part.'],
});

/** One plain sentence about joining, for this viewer, now. */
export function joinSentence({ joinState, ctaKind, comingSoon = false, isDormant = false, catalogPreview = false }) {
  if (isDormant) return JOIN.dormant;
  if (catalogPreview) return JOIN.catalog;
  if (comingSoon) return JOIN.in_development;
  return JOIN[ctaKind] || JOIN[joinState] || JOIN.requestable;
}

const count = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
};

/** 1234 → "1.2K", 1200000 → "1.2M". */
export function compactNumber(value) {
  const n = count(value);
  if (n == null) return '';
  if (n < 1000) return String(n);
  const round = (value) => (value >= 100 ? Math.round(value) : Number(value.toFixed(1)));
  // 999,999 rounds to "1000K"; it reads as "1M".
  const thousands = round(n / 1e3);
  if (n < 1e6 && thousands < 1000) return `${thousands}K`;
  return `${round(n / 1e6)}M`;
}

const plural = (n, [one, many]) => `${compactNumber(n)} ${n === 1 ? one : many}`;

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago", "4 weeks ago", "in March 2026" style phrases. */
export function sinceWords(iso, now = Date.now()) {
  const at = Date.parse(iso || '');
  if (!Number.isFinite(at)) return null;
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 90) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} day${days === 1 ? '' : 's'} ago`;
  const weeks = Math.round(days / 7);
  if (weeks < 9) return `${weeks} weeks ago`;
  return null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function monthYear(iso) {
  const at = new Date(iso || '');
  return Number.isFinite(at.getTime()) ? `${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}` : null;
}

/** The Verse in a few facts, each a short sentence with an icon; missing data is simply left out. */
export function guideFacts(preview, kind, now = Date.now()) {
  const verse = preview?.verse || {};
  const stats = preview?.stats || {};
  const facts = [];
  const members = count(verse.member_count ?? stats.memberCount);
  if (members != null) facts.push(['Users', members === 0 ? 'No members yet. You could be the first.' : `${plural(members, ['member', 'members'])} so far`]);
  const posts = count(verse.post_count ?? stats.postCount);
  if (posts != null) facts.push(['LayoutGrid', posts === 0 ? `No ${kind.unit[1]} yet` : `${plural(posts, kind.unit)} shared`]);
  const likes = count(verse.like_count ?? stats.likeCount);
  if (likes != null && likes > 0) facts.push(['Heart', `${plural(likes, ['like', 'likes'])}`]);
  const active = sinceWords(verse.last_activity_at || stats.lastActivityAt, now);
  if (active) facts.push(['Activity', `Last active ${active}`]);
  const started = monthYear(verse.created_at || verse.createdAt);
  if (started) facts.push(['CalendarDays', `Started in ${started}`]);
  return facts;
}

/**
 * The owner's own highlight numbers (showcase.stats), as "12 Episodes" phrases. Only rows whose value is a number read
 * as a sentence; setup rows ("Ready" / "Launch state") are left out (they read "Ready Launch state" on the A16).
 */
const NUMBER_VALUE = /^\d[\d,.]*\s*[KkMm]?\+?$/;
export function guideHighlights(preview) {
  const rows = Array.isArray(preview?.showcase?.stats) ? preview.showcase.stats : [];
  return rows
    .map(row => [String(row?.value ?? '').trim(), String(row?.label ?? '').trim()])
    .filter(([value, label]) => label && NUMBER_VALUE.test(value))
    .slice(0, 4)
    .map(([value, label]) => `${value} ${label}`);
}

export function buildVersePreviewGuide({ preview, verseKey, kindLabel, joinState, ctaKind, comingSoon, isDormant, catalogPreview, now } = {}) {
  const recipeKey = previewRecipeKey(preview, verseKey);
  const kind = kindFor(recipeKey, kindLabel);
  return {
    recipeKey,
    kind: { icon: kind.icon, title: kind.title, intro: kind.intro },
    // 2.2.19n (iMac, N26): the server also sends its `catalog` preview to a signed-in non-member of an invite-only
    // Verse; "Sign in to Rora" is only for a viewer who is not signed in, so a signed-in one reads the invite-only line.
    join: joinSentence({ joinState, ctaKind, comingSoon, isDormant, catalogPreview: catalogPreview && preview?.viewer?.authenticated !== true }),
    actions: kind.actions,
    facts: guideFacts(preview, kind, now),
    highlights: guideHighlights(preview),
  };
}
