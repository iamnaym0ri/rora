/**
 * Account deletion — the blocker, the 30-day hold, and the erasure.
 *
 * ─── The shape ─────────────────────────────────────────────────────────────
 *
 *   blocked  → an ACTIVE Verse with other active members cannot be abandoned.
 *              The owner hands it over first, or its members leave. Deletion is
 *              refused until nothing is blocked.
 *   request  → members of Verses that WILL be erased are notified and given the
 *              hold window to leave or take their data out
 *   dormant  → the account is hidden and inert, but the owner can still sign in
 *              and CANCEL. Nothing is destroyed.
 *   purge    → after 30 days the account, its Verses, its subaccounts and its
 *              data are erased.
 *
 * Ownership transfer is a PRECONDITION, not a step of the purge. A Verse with
 * members is not the owner's to take with them, and quietly reassigning it to
 * whoever happened to join first would hand a community to someone who never
 * agreed to run it. Making it a blocker forces the choice to be explicit and
 * made by the person who currently holds it.
 *
 * ARCHIVED Verses do not block. They are already out of use, so they simply go
 * with the account at purge time.
 *
 * ─── The manifest ──────────────────────────────────────────────────────────
 *
 * Sixty tables reference a user. Rather than sixty imperative deletes, each is
 * declared with a disposition, and `assertManifestCoversSchema` fails if the
 * database grows a table the manifest has never heard of. An unclassified
 * table is the dangerous case: it either leaks data that should have gone, or
 * destroys a row that should have stayed, and it does so silently.
 *
 *   purge      the user's own data. Deleted.
 *   anonymise  the row must survive for someone ELSE's sake. The row stays;
 *              the user reference is nulled.
 *   cascade    handled by the Verse erasure step, not by a direct delete.
 *
 * ─── One deliberate deviation from "like the user never existed" ───────────
 *
 * Moderation and audit rows are `anonymise`, not `purge`. Every user-visible
 * trace of the person still disappears — the row keeps no name, no id, nothing
 * that points back. But the record itself survives, because a moderation
 * history that evaporates when its subject deletes their account turns
 * deletion into a way to launder a ban and come back clean.
 *
 * If you want those purged too, change the disposition on the ten tables in the
 * moderation block below; the machinery needs no other change. It is called out
 * here rather than buried so the choice stays yours.
 */

export const DELETION_HOLD_DAYS = 30;

export const DISPOSITION = Object.freeze({
  PURGE: "purge",
  ANONYMISE: "anonymise",
  CASCADE: "cascade",
});

export const VERSE_OUTCOME = Object.freeze({
  /** Active, has other members. Deletion is refused until this is resolved. */
  BLOCKS: "blocks",
  /** Goes with the account at purge time. */
  ERASE: "erase",
});

/**
 * Every table that references a user, and what deletion does to it.
 * `columns` lists every user-referencing column on that table.
 */
export const DELETION_MANIFEST = Object.freeze([
  // ── The user's own private state ──
  { table: "rora_main_settings",              columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_profiles",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_presence",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_user_settings",             columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_settings",                  columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "oauth_identities",                columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "saved_content",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_connectors",                 columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "connector_activity",              columns: ["user_id"],        disposition: DISPOSITION.PURGE },

  // ── Their inbox and social graph ──
  { table: "inbox_events",                    columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "message_unread_signals",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "friends",                         columns: ["user_id", "friend_id"], disposition: DISPOSITION.PURGE },
  { table: "user_blocks",                     columns: ["user_id", "blocked_user_id"], disposition: DISPOSITION.PURGE },
  { table: "friend_content_seen",             columns: ["user_id", "friend_id"], disposition: DISPOSITION.PURGE },
  { table: "friend_activity_events",          columns: ["actor_user_id"],  disposition: DISPOSITION.PURGE },

  // ── Behavioural / telemetry ──
  { table: "verse_operational_events",        columns: ["actor_user_id"],  disposition: DISPOSITION.PURGE },
  { table: "verse_hub_events",                columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_user_taste_profiles",       columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_user_taste_checkpoints",    columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_verse_activity_events",      columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_user_tag_weights",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_user_verse_stats",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_dismissed_suggestions",     columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_feed_impressions",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_explore_engagement_tripwire", columns: ["user_id"],      disposition: DISPOSITION.PURGE },
  { table: "verse_feed_score_tripwire",       columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_taste_update_tripwire",     columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_tracker_tripwire",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "rora_post_views",                 columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_chat_channel_reads",        columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "channel_hub_send_receipts",       columns: ["actor_user_id"],  disposition: DISPOSITION.PURGE },
  { table: "channel_hub_attachment_stages",   columns: ["actor_user_id"],  disposition: DISPOSITION.PURGE },

  // ── Their authored content and reactions ──
  { table: "rora_posts",                      columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "rora_comments",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "rora_post_likes",                 columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "rora_post_shares",                columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_likes",                     columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "profile_verse_likes",             columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "profile_verse_shares",            columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "profile_verse_comments",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "profile_verse_publications",      columns: ["owner_user_id"],  disposition: DISPOSITION.PURGE },

  // ── Verse participation ──
  { table: "verse_sub_accounts",              columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_memberships",               columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_chat_room_members",         columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_setup_tasks",               columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_join_requests",             columns: ["requester_user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_ownership_transfer_requests", columns: ["from_owner_user_id", "recipient_user_id"], disposition: DISPOSITION.PURGE },
  // A referral code is the departing user's own; the conversions it earned are
  // credit to a person who no longer exists. Both go. The JOINER's membership
  // is untouched — they are still in the Verse, they simply stop having been
  // referred by anybody.
  { table: "verse_referrals",                 columns: ["referrer_user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_referral_conversions",      columns: ["joined_user_id"],   disposition: DISPOSITION.PURGE },
  { table: "verse_channel_access_requests",   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "call_participants",               columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "main_message_participants",       columns: ["user_id"],        disposition: DISPOSITION.PURGE },

  // ── Rows that belong to someone else ──
  // A message in a thread another person still has; a notification they
  // received. Deleting these would tear holes in a conversation that is not
  // solely the departing user's to erase, so the row stays and the identity
  // goes. See DISPOSITION_NOTES — this is the one worth a product opinion.
  // `notifications` carries BOTH directions. `user_id` is the recipient — that
  // row is the departing user's own notification and goes with them. `sender_id`
  // is a notification somebody ELSE received about them, so the row stays and
  // only the identity goes.
  { table: "notifications", columns: ["user_id"],   disposition: DISPOSITION.PURGE },
  { table: "notifications", columns: ["sender_id"], disposition: DISPOSITION.ANONYMISE },

  // `sender_id` is NOT NULL, so the identity cannot simply be dropped, and a
  // tombstone account would be a second kind of user to reason about forever.
  // Purged instead, which also matches "like the user never existed" — the
  // trade is that the other participant loses that side of the conversation.
  { table: "main_messages", columns: ["sender_id"], disposition: DISPOSITION.PURGE },

  // ── Moderation, audit, and safety. NEVER purge. ──
  // If these vanished with the account, deleting would be a way out of a
  // moderation record — and an appeal or report filed BY someone else would
  // lose its subject.
  { table: "moderation_subject_state",        columns: ["owner_user_id"],     disposition: DISPOSITION.ANONYMISE },
  { table: "verse_moderation_actions",        columns: ["actor_user_id"],     disposition: DISPOSITION.ANONYMISE },
  { table: "verse_moderation_reports",        columns: ["reporter_user_id"],  disposition: DISPOSITION.ANONYMISE },
  // Reports they filed ABOUT other people. The subject's safety record must
  // outlive the reporter's account, so the row stays and the reporter goes.
  // Requires `reporter_user_id` to be nullable — see the migration.
  { table: "content_reports",                 columns: ["reporter_user_id"],  disposition: DISPOSITION.ANONYMISE },
  // Moderation notes ABOUT them. This is the ban-laundering case: if these
  // vanished, deleting and re-registering would clear the record.
  // Requires `user_id` to be nullable — see the migration.
  { table: "user_case_notes",                 columns: ["user_id"],           disposition: DISPOSITION.ANONYMISE },
  // Their own appeal against their own ban. Moot once the account is gone, and
  // `appellant_user_id` is NOT NULL, so it goes rather than being tombstoned.
  { table: "appeal_submissions",              columns: ["appellant_user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_audit_events",              columns: ["actor_user_id"],     disposition: DISPOSITION.ANONYMISE },
  { table: "verse_owner_audit_events",        columns: ["actor_user_id"],     disposition: DISPOSITION.ANONYMISE },
  { table: "bug_reports",                     columns: ["reporter_user_id"],  disposition: DISPOSITION.ANONYMISE },

  // Lifecycle feedback must survive anonymously so admins can identify
  // deletion/deactivation trends. The migration makes the reporter nullable.
  { table: "feedback_submissions",            columns: ["reporter_user_id"],  disposition: DISPOSITION.ANONYMISE },

  // ── The deletion record itself ──
  // Anonymised, not purged: "an account was deleted on this date" is exactly
  // the record you want when someone later says their account vanished. With
  // `user_id` nulled it identifies nobody, so keeping it costs no privacy.
  //
  // The manifest scan caught this one the moment the table was created — it
  // would otherwise have survived every purge still naming the person it erased.
  { table: "account_deletion_requests",       columns: ["user_id"],        disposition: DISPOSITION.ANONYMISE },
  { table: "account_deactivation_requests",   columns: ["user_id"],        disposition: DISPOSITION.ANONYMISE },
  { table: "verse_dormancy_records",          columns: ["owner_user_id"],  disposition: DISPOSITION.ANONYMISE },

  // ── Handled by the Verse erasure step ──
  { table: "verses",                          columns: ["owner_user_id"],  disposition: DISPOSITION.CASCADE },
]);

/**
 * Choices worth a second opinion before this ships widely. Documented rather
 * than buried so they can be changed deliberately.
 */
export const DISPOSITION_NOTES = Object.freeze({
  main_messages:
    "PURGED. `sender_id` is NOT NULL so the identity cannot be dropped in place, "
    + "and a tombstone account would be a second kind of user to reason about "
    + "forever. The cost: the other participant loses that side of the thread.",
  rora_posts:
    "Purged. Public authored content goes with the account. Switch to `anonymise` "
    + "if replies from other people should survive under a deleted-user byline.",
});

// A table can appear more than once when its columns mean different things —
// `notifications.user_id` is the recipient's own row, `notifications.sender_id`
// is somebody else's. Indexed by table AND column for that reason.
const MANIFEST_BY_COLUMN = new Map(
  DELETION_MANIFEST.flatMap((entry) => entry.columns.map((column) => [`${entry.table}.${column}`, entry])),
);

export function getDisposition(table, column) {
  return MANIFEST_BY_COLUMN.get(`${table}.${column}`) || null;
}

/** Every (table, column, disposition) the purge will act on. */
export function flattenManifest() {
  return DELETION_MANIFEST.flatMap((entry) =>
    entry.columns.map((column) => ({ table: entry.table, column, disposition: entry.disposition })));
}

export function tablesFor(disposition) {
  return DELETION_MANIFEST.filter((entry) => entry.disposition === disposition);
}

/**
 * Fail loudly when the database has a user-referencing table the manifest has
 * never heard of. Called before every purge — an unclassified table must stop
 * the run, not be silently skipped.
 *
 * @param {Array<{table: string, columns: string[]}>} liveTables
 * @returns {{ ok: boolean, unclassified: string[], stale: string[] }}
 */
export function assertManifestCoversSchema(liveTables) {
  const unclassified = [];
  const liveKeys = new Set();

  for (const entry of liveTables || []) {
    for (const column of entry.columns || []) {
      const key = `${entry.table}.${column}`;
      liveKeys.add(key);
      // A NEW user column on a known table is just as dangerous as a new table.
      if (!MANIFEST_BY_COLUMN.has(key)) unclassified.push(key);
    }
  }

  const stale = [...MANIFEST_BY_COLUMN.keys()].filter((key) => !liveKeys.has(key));
  return { ok: unclassified.length === 0, unclassified, stale };
}

/**
 * Assess every Verse the account owns.
 *
 * A Verse BLOCKS deletion when it is active and someone else is still an
 * active member of it. Anything else — archived, or active but empty of other
 * people — is erased with the account.
 *
 * @param {Array<{verseId, name, slug, status, activeMemberCount}>} ownedVerses
 *        `activeMemberCount` EXCLUDES the departing owner.
 * @returns {{ canDelete: boolean, blockers: Array, willErase: Array }}
 */
export function assessDeletionEligibility(ownedVerses) {
  const blockers = [];
  const willErase = [];

  for (const verse of ownedVerses || []) {
    const status = String(verse.status || "").toLowerCase();
    const others = Number(verse.activeMemberCount) || 0;
    const entry = {
      verseId: verse.verseId,
      name: verse.name || verse.slug || `Verse ${verse.verseId}`,
      slug: verse.slug || null,
      status,
      otherMemberCount: others,
    };

    if (status === "active" && others > 0) {
      blockers.push({
        ...entry,
        outcome: VERSE_OUTCOME.BLOCKS,
        // Two ways out, and the owner picks. Neither happens on its own.
        resolutions: ["transfer_ownership", "members_leave"],
      });
      continue;
    }

    willErase.push({ ...entry, outcome: VERSE_OUTCOME.ERASE });
  }

  return { canDelete: blockers.length === 0, blockers, willErase };
}

/**
 * Who may inherit a Verse.
 *
 * A moderator already holds responsibility for the room, so they rank ahead of
 * a member who merely joined earlier. This ORDERS candidates for the owner to
 * choose from — it never picks one on their behalf.
 */
export function rankHeirCandidates(members, departingUserId) {
  return (members || [])
    .filter((member) => Number(member.userId) !== Number(departingUserId))
    .sort((left, right) => {
      const rank = (role) => (String(role).toLowerCase() === "mod" ? 0 : 1);
      const byRole = rank(left.role) - rank(right.role);
      if (byRole !== 0) return byRole;
      return new Date(left.joinedAt || 0) - new Date(right.joinedAt || 0);
    })
    .map((member) => ({
      userId: Number(member.userId),
      role: member.role || "member",
      joinedAt: member.joinedAt || null,
    }));
}

export function buildPurgeDate(now = Date.now()) {
  return new Date(now + DELETION_HOLD_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function isPurgeDue(purgeAfter, now = Date.now()) {
  const due = new Date(purgeAfter).getTime();
  return Number.isFinite(due) && due <= now;
}

export function daysRemaining(purgeAfter, now = Date.now()) {
  const due = new Date(purgeAfter).getTime();
  if (!Number.isFinite(due)) return 0;
  return Math.max(0, Math.ceil((due - now) / (24 * 60 * 60 * 1000)));
}
