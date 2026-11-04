// The Verse-post rule Main's interaction routes apply (R2, 2026-10-03): the
// pure steps 1–6 and participant(V,R) in `versePostReadRule.js`, and how
// `mainPostAccess.js` composes them with the shared moderation filter (step 7)
// and age/classification (step 8), batched per page. The full-schema proof is
// `verseReadRule.pgproof.mjs`; this file needs no database.
import { describe, expect, test, vi, beforeEach } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
import {
  authorPrivacyAllows, canonicalVerseType, decideVersePost, isVerseMember, resolvePostVerse,
  verseIsAvailable, verseParticipation, versePostTierAllows, viewerSeatPersona,
} from '../roraArch/contracts/versePostReadRule.js';

const PUB = { verse_id: 11, owner_user_id: 1, status: 'active', visibility: 'public', is_predefined: false, template_key: 'aesthetic_club' };
const INV = { ...PUB, verse_id: 13, visibility: 'invite_only' };
const PREDEF = { verse_id: 19, owner_user_id: null, status: 'active', visibility: 'public', is_predefined: true, template_key: 'aesthetics' };
const persona = (id, user, verse, type = 'aesthetic_club', extra = {}) => ({ id, user_id: user, verse_id: verse, versetype: type, deactivated_at: null, purged_at: null, acc_settings: {}, ...extra });
const ALIASES = [{ context_label: 'grunge', verse_type: 'aesthetics' }];
const factsWith = (personas, extra = {}) => ({
  personaById: new Map(personas.map((p) => [String(p.id), p])),
  verseById: new Map([PUB, INV, PREDEF].map((v) => [String(v.verse_id), v])),
  predefinedVerses: [PREDEF], aliases: ALIASES, ...extra,
});
const post = (extra = {}) => ({ id: 500, user_id: 2, verse_subaccount_id: 21, verse_type: 'self_verse', verse_id: '11', visibility: 'public', metadata: {}, ...extra });

describe('step 1: resolution is media_resolve_verse_v1', () => {
  test('canonical types fold the legacy spelling, trim spaces, and keep null unequal to everything', () => {
    expect(canonicalVerseType(' Aesthetic ')).toBe('aesthetics');
    expect(canonicalVerseType('GRUNGE')).toBe('grunge');
    expect(canonicalVerseType(null)).toBe(null);
  });
  test('a numeric label needs a persona of the author scoped to that Verse', () => {
    const facts = factsWith([persona(21, 2, 11), persona(22, 2, 13), persona(23, 3, 11)]);
    expect(resolvePostVerse(post(), facts)).toBe(PUB);
    expect(resolvePostVerse(post({ verse_subaccount_id: 22 }), facts)).toBe(null);
    expect(resolvePostVerse(post({ verse_subaccount_id: 23 }), facts)).toBe(null);
    expect(resolvePostVerse(post({ verse_subaccount_id: 99 }), facts)).toBe(null);
    expect(resolvePostVerse(post({ verse_id: null }), facts)).toBe(null);
    expect(resolvePostVerse(post({ verse_id: '999999' }), facts)).toBe(null);
    expect(resolvePostVerse(post({ verse_id: '011' }), facts), 'text, not numeric, equality').toBe(null);
    expect(resolvePostVerse(post(), factsWith([persona(21, 2, 11, 'aesthetic_club', { deactivated_at: '2026-10-01' })]))).toBe(null);
  });
  test('a numeric predefined label accepts an unscoped persona of its template only', () => {
    const p = post({ verse_id: '19', verse_type: 'aesthetics', verse_subaccount_id: 31 });
    expect(resolvePostVerse(p, factsWith([persona(31, 2, null, 'aesthetic')]))).toBe(PREDEF);
    expect(resolvePostVerse(p, factsWith([persona(31, 2, null, 'aesthetic_club')]))).toBe(null);
    expect(resolvePostVerse(post({ verse_id: '11', verse_subaccount_id: 31 }), factsWith([persona(31, 2, null, 'aesthetic_club')])),
      'a self-Verse id never resolves through an unscoped persona').toBe(null);
  });
  test('a name label maps through the alias table to exactly one predefined Verse of the persona type', () => {
    const facts = factsWith([persona(31, 2, null, 'aesthetics'), persona(32, 2, null, 'self_verse'), persona(33, 2, 13, 'aesthetics')]);
    const named = (label, sa) => resolvePostVerse(post({ verse_id: label, verse_type: 'aesthetics', verse_subaccount_id: sa }), facts);
    expect(named('aesthetics', 31)).toBe(PREDEF);
    expect(named('aesthetic', 31)).toBe(PREDEF);
    expect(named('grunge', 31)).toBe(PREDEF);
    expect(named('grunge', 32), 'the alias binds to the actual Aesthetics persona only').toBe(null);
    expect(named('aesthetics', 33), 'a persona scoped to another Verse').toBe(null);
    expect(named('vaporwave', 31)).toBe(null);
    const twice = { ...facts, predefinedVerses: [PREDEF, { ...PREDEF, verse_id: 20 }] };
    expect(resolvePostVerse(post({ verse_id: 'aesthetics', verse_subaccount_id: 31 }), twice), 'cardinality must be one').toBe(null);
  });
});

describe('steps 2-6', () => {
  test('availability: active, owner not hidden (predefined has none), no verse moderation', () => {
    expect(verseIsAvailable(PUB)).toBe(true);
    expect(verseIsAvailable({ ...PUB, status: 'archived' })).toBe(false);
    expect(verseIsAvailable({ ...PUB, status: 'dormant' })).toBe(false);
    expect(verseIsAvailable(PUB, { hiddenOwnerIds: new Set(['1']) })).toBe(false);
    expect(verseIsAvailable({ ...PREDEF, owner_user_id: 1 }, { hiddenOwnerIds: new Set(['1']) })).toBe(true);
    expect(verseIsAvailable(PUB, { moderatedVerseIds: new Set(['11']) })).toBe(false);
  });
  test('membership is the owner or an active seat, never anonymous', () => {
    expect(isVerseMember(INV, 1, null)).toBe(true);
    expect(isVerseMember(INV, 5, { status: 'active' })).toBe(true);
    expect(isVerseMember(INV, 5, { status: 'left' })).toBe(false);
    expect(isVerseMember({ ...INV, owner_user_id: null }, null, null)).toBe(false);
  });
  test('post tier: archive refuses everyone, then the author passes; predefined is public-only for others', () => {
    const archived = post({ metadata: { reader: { kind: 'work', archivedAt: '2026-09-01' } } });
    expect(versePostTierAllows(archived, PUB, 2, true)).toBe(false);
    expect(versePostTierAllows(post({ visibility: 'private' }), PUB, 2, true)).toBe(true);
    expect(versePostTierAllows(post({ visibility: 'private' }), PUB, 1, true), 'the Verse owner').toBe(true);
    expect(versePostTierAllows(post({ visibility: 'private' }), PUB, 5, true)).toBe(false);
    for (const tier of ['followers', 'members', 'verse_only']) {
      expect(versePostTierAllows(post({ visibility: tier }), PUB, 5, true)).toBe(true);
      expect(versePostTierAllows(post({ visibility: tier }), PUB, 5, false)).toBe(false);
    }
    expect(versePostTierAllows(post({ visibility: 'invented' }), PUB, 5, true)).toBe(false);
    expect(versePostTierAllows(post({ visibility: 'followers' }), PREDEF, 5, true)).toBe(false);
    expect(versePostTierAllows(post({ visibility: 'followers' }), PREDEF, 2, false)).toBe(true);
    expect(versePostTierAllows(post({ visibility: 'private' }), { ...PUB, owner_user_id: null }, null, false),
      'an anonymous viewer never owns a Verse whose owner is null').toBe(false);
  });
  test('a private author reaches only mutual followers whose persona is in R', () => {
    const author = persona(21, 2, 11, 'aesthetic_club', { acc_settings: { following: ['41'], verse_settings: { privacy: { accountPrivate: true } } } });
    const mutual = persona(41, 4, 11, 'aesthetic_club', { acc_settings: { following: [21] } });
    const oneWay = persona(42, 5, 11, 'aesthetic_club', { acc_settings: { following: ['21'] } });
    const facts = factsWith([author, mutual, oneWay]);
    expect(authorPrivacyAllows(post(), PUB, 4, mutual, facts)).toBe(true);
    expect(authorPrivacyAllows(post(), PUB, 5, oneWay, facts)).toBe(false);
    expect(authorPrivacyAllows(post(), PUB, 6, null, facts), 'no persona in R').toBe(false);
    expect(authorPrivacyAllows(post(), PUB, null, null, facts)).toBe(false);
    expect(authorPrivacyAllows(post(), PUB, 2, null, facts)).toBe(true);
    // The first legacy settings key present wins, unmerged (extractVerseSettingsFromSubAccRow).
    const shadowed = persona(21, 2, 11, 'aesthetic_club', { acc_settings: { settings: {}, verse_settings: { privacy: { accountPrivate: true } } } });
    expect(authorPrivacyAllows(post(), PUB, 6, null, factsWith([shadowed]))).toBe(true);
    // Predefined: verse_user_settings(author, template).
    const p = post({ verse_id: 'aesthetics', verse_type: 'aesthetics', verse_subaccount_id: 31 });
    const predefinedSettings = new Map([['2:aesthetics', { privacy: { accountPrivate: true } }]]);
    expect(authorPrivacyAllows(p, PREDEF, 6, null, { ...factsWith([persona(31, 2, null, 'aesthetics')]), predefinedSettings })).toBe(false);
    expect(authorPrivacyAllows(p, PREDEF, 6, null, factsWith([persona(31, 2, null, 'aesthetics')]))).toBe(true);
  });
  test('the first failing step names the refusal; audience precedes the author exception', () => {
    const facts = { ...factsWith([persona(21, 2, 13)]), viewerId: 2, membershipByVerse: new Map() };
    expect(decideVersePost(post({ verse_id: '13' }), facts).reason, 'an author who left a non-public Verse').toBe('verse_audience');
    const seated = { ...facts, membershipByVerse: new Map([['13', { verse_id: 13, status: 'active', subaccount_id: 21 }]]) };
    expect(decideVersePost(post({ verse_id: '13' }), seated).readable).toBe(true);
    expect(decideVersePost(post({ verse_id: '13' }), { ...seated, containedVerseIds: new Set(['13']) }).reason).toBe('verse_contained');
    expect(decideVersePost(post({ verse_id: '13' }), { ...seated, moderatedVerseIds: new Set(['13']) }).reason).toBe('verse_unavailable');
    expect(decideVersePost(post({ verse_id: 'nowhere' }), seated).reason).toBe('unresolved');
    expect(decideVersePost(post({ verse_id: '13', visibility: 'private' }), { ...facts, viewerId: 7 }).reason, 'memberships are the viewer\'s own').toBe('verse_audience');
  });
});

describe('participant(V,R)', () => {
  const self = { verse_id: 13, owner_user_id: 1, status: 'active', visibility: 'invite_only', is_predefined: false, template_key: 'aesthetic_club' };
  test('self-Verse: an active seat with its active persona, or the owner', () => {
    const mine = persona(51, 5, 13);
    const seat = viewerSeatPersona(self, 5, { status: 'active', subaccount_id: 51 }, [mine]);
    expect(seat).toBe(mine);
    expect(verseParticipation(self, 5, { status: 'active', subaccount_id: 51 }, seat)).toEqual({ participant: true, subaccountId: 51 });
    expect(verseParticipation(self, 5, { status: 'active', subaccount_id: null }, seat), 'a seat with no persona').toEqual({ participant: false, subaccountId: null });
    expect(verseParticipation(self, 5, null, seat), 'a persona with no seat').toEqual({ participant: false, subaccountId: null });
    expect(verseParticipation(self, 1, null, null)).toEqual({ participant: true, subaccountId: null });
    expect(verseParticipation(self, null, null, null).participant).toBe(false);
  });
  test('predefined: an active persona of the template, preferring one scoped to R, then the newest', () => {
    const legacy = persona(61, 6, null, 'aesthetics'), scoped = persona(60, 6, 19, 'aesthetics'), other = persona(62, 6, null, 'self_verse');
    expect(viewerSeatPersona(PREDEF, 6, null, [legacy, other])).toBe(legacy);
    expect(viewerSeatPersona(PREDEF, 6, null, [legacy, scoped])).toBe(scoped);
    expect(viewerSeatPersona(PREDEF, 6, null, [other])).toBe(null);
    expect(verseParticipation(PREDEF, 6, null, legacy)).toEqual({ participant: true, subaccountId: 61 });
    expect(verseParticipation(PREDEF, 7, null, null).participant).toBe(false);
  });
});

// ─── The IO layer, against an in-memory PostgREST subset ─────────────────────

function splitTop(expr) {
  const out = []; let depth = 0, cur = '';
  for (const ch of expr) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
function term(expr) {
  if (expr.startsWith('and(')) { const parts = splitTop(expr.slice(4, -1)).map(term); return (row) => parts.every((t) => t(row)); }
  const [column, op, ...rest] = expr.split('.'); const value = rest.join('.');
  if (op === 'in') { const set = value.slice(1, -1).split(','); return (row) => set.includes(String(row[column])); }
  if (op === 'eq') return (row) => String(row[column]) === value;
  if (op === 'is') return (row) => (value === 'null' ? row[column] == null : String(row[column]) === value);
  throw new Error(`unsupported filter ${expr}`);
}
function fakeDatabase(tables, { hidden = [], project = false } = {}) {
  const calls = [];
  const from = (table) => {
    const filters = []; let single = false; let columns = null;
    const query = {
      // `project`: answer only the selected columns, as PostgREST does.
      select(list) { if (project && list && list !== '*') columns = list.split(',').map((c) => c.trim()); return query; },
      in(column, values) { const set = values.map(String); filters.push((row) => set.includes(String(row[column]))); return query; },
      eq(column, value) { filters.push((row) => String(row[column]) === String(value)); return query; },
      neq(column, value) { filters.push((row) => String(row[column]) !== String(value)); return query; },
      is(column, value) { filters.push((row) => (value === null ? row[column] == null : row[column] === value)); return query; },
      or(expr) { const parts = splitTop(expr).map(term); filters.push((row) => parts.some((t) => t(row))); return query; },
      maybeSingle() { single = true; return query; },
      then(resolve, reject) {
        calls.push(table);
        const data = (tables[table] || []).filter((row) => filters.every((f) => f(row)))
          .map((row) => (columns ? Object.fromEntries(columns.map((c) => [c, row[c] ?? null])) : row));
        return Promise.resolve({ data: single ? data[0] || null : data, error: null }).then(resolve, reject);
      },
    };
    return query;
  };
  const rpc = async (name, args) => {
    calls.push(`rpc:${name}`);
    if (name !== 'account_content_hidden_v1') throw new Error(`unexpected rpc ${name}`);
    return { data: hidden.includes(Number(args.p_user_id)), error: null };
  };
  return { from, rpc, calls };
}

describe('mainPostAccess composition', () => {
  let access;
  beforeEach(async () => { access = await import('../roraArch/services/mainPostAccess.js'); });
  const base = () => ({
    friends: [],
    verses: [PUB, INV, PREDEF, { ...PUB, verse_id: 14, owner_user_id: 9 }],
    verse_sub_accounts: [persona(21, 2, 11), persona(22, 2, 13), persona(24, 2, 14), persona(31, 2, null, 'aesthetics'),
      persona(51, 5, 13), persona(52, 5, 11), persona(61, 6, null, 'aesthetics')],
    verse_memberships: [{ verse_id: 13, user_id: 5, subaccount_id: 51, role: 'member', status: 'active' },
      { verse_id: 11, user_id: 5, subaccount_id: 52, role: 'member', status: 'active' }],
    media_legacy_context_aliases: ALIASES,
    moderation_subject_state: [], verse_platform_containment: [], verse_user_settings: [],
    rora: [{ id: 5, birth_date: '2010-06-01' }, { id: 6, birth_date: '1990-01-01' }],
    rora_posts: [
      post({ id: 1 }), post({ id: 2, verse_id: '13', verse_subaccount_id: 22 }), post({ id: 3, verse_id: 'aesthetics', verse_type: 'aesthetics', verse_subaccount_id: 31 }),
      post({ id: 4, metadata: { contentWarning: true } }), post({ id: 5, metadata: { contentClassification: 'prohibited' } }),
      post({ id: 6, verse_id: '14', verse_subaccount_id: 24 }),
      { id: 7, user_id: 2, verse_type: null, verse_id: null, visibility: 'public', metadata: {} },
      { id: 8, user_id: 2, verse_type: null, verse_id: null, visibility: 'public', metadata: { contentWarning: true } },
    ],
  });
  const keys = (map) => [...map.keys()].map(Number).sort((a, b) => a - b);

  test('one moderation batch for Main and Verse rows; non-visible rows leave; step 8 for both', async () => {
    const database = fakeDatabase(base(), { hidden: [9] });
    const seen = [];
    const moderate = vi.fn(async (rows) => { seen.push(rows.map((r) => r.id)); return rows.map((r) => (r.id === 3 ? { ...r, _moderation: { moderationState: 'quarantined' } } : r)); });
    const adult = await access.visiblePostReferences([1, 2, 3, 4, 5, 6, 7, 8], 6, { database, moderate });
    expect(moderate).toHaveBeenCalledTimes(1);
    expect(seen[0].sort(), 'post 2 is invite-only for a non-member; 6 sits in a Verse whose owner is hidden').toEqual([1, 3, 4, 5, 7, 8]);
    expect(keys(adult), 'the quarantined Verse row (3) leaves like a Main row would; prohibited (5) reaches nobody; mature reaches a known adult')
      .toEqual([1, 4, 7, 8]);
    expect(database.calls.filter((c) => c === 'rora'), 'the age read happens once, only because a mature row survived').toHaveLength(1);
    const minor = await access.visiblePostReferences([1, 2, 3, 4, 5, 7, 8], 5, { database: fakeDatabase(base()), moderate: async (rows) => rows });
    expect(keys(minor), 'a minor member: no mature post, Main or Verse; the invite-only post is theirs to read').toEqual([1, 2, 3, 7]);
    const anonymous = await access.visiblePostReferences([1, 2, 3, 4, 7, 8], null, { database: fakeDatabase(base()), moderate: async (rows) => rows });
    expect(keys(anonymous)).toEqual([1, 3, 7]);
  });

  test('counts projection keeps every Main/Verse authority field and excludes bodies/media', async () => {
    const tables = base();
    tables.rora_posts.push(post({ id: 9, metadata: { reader: { kind: 'work', archivedAt: '2026-10-01' } } }));
    tables.rora_posts.push(post({ id: 10, visibility: 'private' }));
    tables.rora_posts.forEach(row => { row.text = 'fixture body'; row.media_url = 'fixture media'; });
    const ids = tables.rora_posts.map(row => row.id);
    const moderate = async rows => rows.map(row => row.id === 3 ? { ...row, _moderation: { moderationState: 'soft_hidden' } } : row);
    for (const viewer of [2, 5, 6, null]) {
      const full = await access.visiblePostReferences(ids, viewer, { database: fakeDatabase(tables, { project:true, hidden:[9] }), moderate });
      const small = await access.visiblePostReferences(ids, viewer, { database: fakeDatabase(tables, { project:true, hidden:[9] }), moderate, accessOnly:true });
      expect(keys(small)).toEqual(keys(full));
      for (const row of small.values()) { expect(row).not.toHaveProperty('text'); expect(row).not.toHaveProperty('media_url'); }
      expect(small.has('9')).toBe(false);
      expect(small.has('3')).toBe(false);
      expect(small.has('10')).toBe(viewer === 2);
    }
  });

  test('reads are batched per page, and eligibility passed by the caller skips the age read', async () => {
    const database = fakeDatabase(base());
    await access.visiblePostReferences([1, 2, 3, 4, 5, 6, 7, 8], 5, { database, moderate: async (rows) => rows,
      eligibility: { anonymous: false, ageKnown: true, isAdult: false, mayViewMature: false, reason: 'under_18' } });
    const count = (name) => database.calls.filter((c) => c === name).length;
    expect({ posts: count('rora_posts'), personas: count('verse_sub_accounts'), verses: count('verses'), aliases: count('media_legacy_context_aliases'),
      containment: count('verse_platform_containment'), verseModeration: count('moderation_subject_state'), memberships: count('verse_memberships'),
      settings: count('verse_user_settings'), age: count('rora'), owners: count('rpc:account_content_hidden_v1') })
      .toEqual({ posts: 1, personas: 1, verses: 1, aliases: 1, containment: 1, verseModeration: 1, memberships: 1, settings: 1, age: 0, owners: 2 });
    const mainOnly = fakeDatabase(base());
    await access.visiblePostReferences([7], 5, { database: mainOnly, moderate: async (rows) => rows });
    expect(mainOnly.calls.filter((c) => c !== 'friends'), 'a Main-only page reads no Verse facts and no age').toEqual(['rora_posts']);
  });

  test('participation comes from the read that admitted the row, for that viewer only', async () => {
    const database = fakeDatabase(base());
    const row = await access.accessiblePostReference(2, 5, { database, moderate: async (rows) => rows });
    const before = database.calls.length;
    expect(await access.versePostParticipation(row, 5, { database })).toEqual({ participant: true, subaccountId: 51 });
    expect(database.calls.length, 'no second read').toBe(before);
    const reader = await access.accessiblePostReference(1, 6, { database, moderate: async (rows) => rows });
    expect(reader, 'a signed-in non-member reads a public post in a public Verse').not.toBe(null);
    expect(await access.versePostParticipation(reader, 6, { database, moderate: async (rows) => rows })).toEqual({ participant: false, subaccountId: null });
    expect(await access.versePostParticipation(reader, 5, { database, moderate: async (rows) => rows }), 'another viewer is re-read, not inherited')
      .toEqual({ participant: true, subaccountId: 52 });
    const predefined = await access.accessiblePostReference(3, 6, { database, moderate: async (rows) => rows });
    expect(await access.versePostParticipation(predefined, 6, { database })).toEqual({ participant: true, subaccountId: 61 });
    expect(await access.versePostParticipation({ id: 7, verse_type: null }, 6)).toEqual({ participant: true, subaccountId: null });
    expect(await access.versePostParticipation(null, 6), 'no post is no seat').toEqual({ participant: false, subaccountId: null });
    expect(access.verseMembershipRequired(row)).toEqual({ error: 'You must join this verse to interact with its content.', code: 'VERSE_MEMBERSHIP_REQUIRED', verseType: 'self_verse' });
  });

  test('a contained (quarantined) Verse is refused, a restricted one is not, and an age read failure withholds mature', async () => {
    const tables = base();
    tables.verse_platform_containment = [{ verse_id: 11, state: 'quarantined' }, { verse_id: 13, state: 'restricted' }];
    const kept = await access.visiblePostReferences([1, 2], 5, { database: fakeDatabase(tables), moderate: async (rows) => rows });
    expect(keys(kept)).toEqual([2]);
    const failing = fakeDatabase(base());
    const from = failing.from;
    failing.from = (table) => (table === 'rora' ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: new Error('down') }) }) }) } : from(table));
    const adultButUnread = await access.visiblePostReferences([1, 4], 6, { database: failing, moderate: async (rows) => rows });
    expect(keys(adultButUnread)).toEqual([1]);
  });

  // B4-S18-R1: the legacy first-generation grant through the REAL facts loader,
  // with a database that answers only the selected columns.
  test('a purged legacy persona admits nothing through the projected facts; an older active seat still does', async () => {
    const legacy = { verse_id: 1, owner_user_id: null, status: 'active', visibility: 'invite_only', is_predefined: true, template_key: 'aesthetics' };
    const tables = (viewerPersonas) => ({
      friends: [], verses: [legacy], media_legacy_context_aliases: [], moderation_subject_state: [],
      verse_platform_containment: [], verse_user_settings: [], verse_memberships: [],
      verse_sub_accounts: [persona(30, 30, null, 'aesthetics'), ...viewerPersonas],
      rora_posts: [post({ id: 1, user_id: 30, verse_subaccount_id: 30, verse_id: '1', verse_type: 'aesthetics' })],
    });
    const read = async (viewerPersonas) => {
      const database = fakeDatabase(tables(viewerPersonas), { project: true });
      const row = await access.accessiblePostReference(1, 28, { database, moderate: async (rows) => rows });
      return row ? access.versePostParticipation(row, 28, { database }) : null;
    };
    const purged = persona(29, 28, null, 'aesthetic', { purged_at: '2026-10-01T00:00:00Z' });
    expect(await read([purged]), 'purged, not deactivated: no seat, no audience').toBe(null);
    expect(await read([persona(28, 28, null, 'aesthetic'), purged]), 'the purged newer persona does not shadow the active one')
      .toEqual({ participant: true, subaccountId: 28 });
    expect(await read([]), 'an outsider stays outside the invite-only Verse').toBe(null);
    const { purged_at: _omitted, ...unprojected } = persona(28, 28, null, 'aesthetic');
    const verse = { ...legacy };
    expect(decideVersePost(post({ user_id: 30, verse_subaccount_id: 30, verse_id: '1', verse_type: 'aesthetics' }), {
      viewerId: 28, verseById: new Map([['1', verse]]), predefinedVerses: [verse], aliases: [],
      personaById: new Map([['30', persona(30, 30, null, 'aesthetics')]]), viewerPersonas: [unprojected],
    }).readable, 'an omitted lifecycle column is never read as non-purged').toBe(false);
  });
});
