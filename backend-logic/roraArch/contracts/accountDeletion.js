/**
 * Account cleanup classification. The v2 SQL authority owns one 30-day deadline,
 * archive/restore transitions and purge ordering. ANONYMISE means detach a
 * reference, not proof of anonymization: free text and evidence have a separate
 * restricted retention/erasure review before this manifest can complete.
 * The legacy eligibility helper below is also used by deactivation; deletion
 * no longer uses its blockers or erases other members' Verse structure.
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
  // Logical references without an account FK, independently classified.
  { table: "self_verse_interest_profiles", columns: ["viewer_user_id"], disposition: DISPOSITION.PURGE },
  { table: "self_verse_signal_events", columns: ["viewer_user_id"], disposition: DISPOSITION.PURGE },
  { table: "moderation_media_jobs", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // PLATFORM-SWEEP 07 (PS-AGE-API-031): store age signals are the person's own data.
  { table: "account_age_signals", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "account_age_install_ids", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // PLATFORM-SWEEP 11 (PS-SAFE-API-011): held text and its decision record are the person's own data.
  { table: "held_texts", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // PS-AGE-API-904: a parent link and its log end with either account (ON DELETE CASCADE).
  { table: "parent_links", columns: ["teen_user_id", "parent_user_id"], disposition: DISPOSITION.PURGE },
  { table: "parent_link_events", columns: ["actor_user_id"], disposition: DISPOSITION.PURGE },
  { table: "parent_link_controls", columns: ["teen_user_id"], disposition: DISPOSITION.PURGE },
  { table: "account_usage_days", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "account_usage_sessions", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // Round 2.2.6 S-06 (follow-up from migration 42): the operator who built an outreach draft. A LOGICAL reference
  // (no FK by design: TRACK_A_2026-09-21). The draft describes a community, not its builder, and closes with the
  // builder's Verse (finalize_deleted_owner_verses archives it, so its preview dies at read time). The draft stays;
  // the builder's identity goes. A NULL creator fails every owner check in outreachDraftService, so nothing reopens.
  { table: "verse_outreach_drafts", columns: ["created_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  // Migration42: preserve canonical content/history and its revision chain.
  // Only the claim-bound SQL purge may detach these actor references.
  { table: "verse_configs", columns: ["updated_by"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_config_revisions", columns: ["actor_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_events", columns: ["actor_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "backer_claim_codes", columns: ["claimed_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "username_reservations", columns: ["claimed_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "privileged_accounts", columns: ["linked_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_moderation_reports", columns: ["reported_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_resource_import_runs", columns: ["imported_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_resource_links", columns: ["created_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  // VERSE-B6S2 S2-DEL-02 (MAIN-B5 D8, 19 Oct): who last saved a Verse's
  // engagement settings. The FK to rora (ON DELETE SET NULL) was never
  // classified here, so purge_account_database_v2's unclassified-reference
  // guard refused EVERY purge once the table existed. The setting belongs to
  // the Verse and stays; the saver's identity goes, as the FK intended.
  { table: "verse_engagement_settings", columns: ["updated_by"], disposition: DISPOSITION.ANONYMISE },

  { table: "legal_acceptance_events", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "media_upload_stages", columns: ["owner_user_id"], disposition: DISPOSITION.CASCADE },
  // PLATFORM-SWEEP 15 (CS-1, PS-SAFE-API-906): which stored scan-part images belong to which upload.
  // Transient scan metadata; the parts themselves are owned upload stages (above) and owned objects.
  { table: "media_scan_part_sets", columns: ["owner_user_id"], disposition: DISPOSITION.CASCADE },
  // PLATFORM-SWEEP 16 (CS-6, PS-SAFE-API-912): an owner's recent known-content clearances (digests only, 7 days).
  { table: "known_content_clearances", columns: ["owner_user_id"], disposition: DISPOSITION.CASCADE },
  { table: "provider_gif_clearances", columns: ["owner_user_id"], disposition: DISPOSITION.CASCADE },
  { table: "owned_media_objects", columns: ["owner_user_id"], disposition: DISPOSITION.PURGE },
  // Individually classified references discovered by the recon FK scan.
  { table: "intelligence_pricing_revisions", columns: ["activated_by_account_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "intelligence_routing_revisions", columns: ["created_by_account_id", "activated_by_account_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "intelligence_runs", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "profile_verse_shares", columns: ["recipient_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_join_requests", columns: ["decided_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_support_grants", columns: ["granted_by_user_id", "revoked_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  { table: "verse_support_requests", columns: ["resolved_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  // Track A audience tokens (VERSE-B6, owner Q11 21 Oct): the operator who
  // granted a token a Verse. Audit only (the API never reads it), so the grant
  // stays and the identity goes; authority rests on granted_owner_user_id.
  { table: "audience_token_verse_grants", columns: ["granted_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  // Q11 siblings (owner pre-approval, 22 Oct). The operator who minted a token:
  // audit only (never read by the API), so the token stays and the identity goes.
  { table: "audience_service_tokens", columns: ["created_by_user_id"], disposition: DISPOSITION.ANONYMISE },
  // The owner a grant was given under (NOT NULL). A grant only counts while
  // that person still owns the Verse (`authorizedVerseIds`), so once they are
  // deleted every such row is void (the Verse changed hands) or goes with their
  // Verse (FK cascade). Purging them removes no effective grant.
  { table: "audience_token_verse_grants", columns: ["granted_owner_user_id"], disposition: DISPOSITION.PURGE },
  { table: "account_deletion_requests", columns: ["cleanup_user_id"], disposition: DISPOSITION.CASCADE },
  { table: "account_lifecycle_notices", columns: ["recipient_id"], disposition: DISPOSITION.PURGE },
  { table: "account_erasure_ledger", columns: ["user_id"], disposition: DISPOSITION.CASCADE },

  // Added by the September 12 repairs and classified September 14. Both are
  // foreign keys with ON DELETE CASCADE, so purge_account_database_v2 refuses
  // every purge (`unclassified_account_reference`) until they are listed here.
  // The person's own explicit privacy choices end with the account.
  { table: "privacy_choices", columns: ["user_id"], disposition: DISPOSITION.CASCADE },
  // The learning-withdrawal queue. The same purge transaction deletes every
  // table the queue would clean (taste profiles and checkpoints, tag weights,
  // verse stats, hub events — all PURGE below) before the account row, so the
  // queue's identity is no longer needed when the cascade removes it.
  { table: "learning_cleanup_state", columns: ["user_id"], disposition: DISPOSITION.CASCADE },
  // Written only by a quarantine restore overlay, to keep a restored account
  // hidden. Once that account is erased the restriction has nothing left to
  // hide; `account_erasure_ledger` (which account_is_hidden also reads) keeps
  // the identity that stops a later restore from resurrecting it.
  { table: "account_restore_restrictions", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // The author of the row that references a stored object. References from the
  // departing person's own rows disappear with those rows (the sync trigger);
  // a reference whose row survives under someone else keeps protecting the
  // object from removal, detached from the erased identity.
  { table: "media_storage_references", columns: ["owner_user_id"], disposition: DISPOSITION.ANONYMISE },

  // ── The user's own private state ──
  { table: "rora_main_settings",              columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_profiles",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_presence",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_user_settings",             columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_settings",                  columns: ["user_id"],        disposition: DISPOSITION.CASCADE },
  { table: "oauth_identities",                columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "saved_content",                   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "user_connectors",                 columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "connector_activity",              columns: ["user_id"],        disposition: DISPOSITION.PURGE },

  // ── Their inbox and social graph ──
  { table: "inbox_events",                    columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  // Push. Listed BEFORE `inbox_events` would cascade them anyway, because
  // being explicit is what makes this manifest readable: a device token is a
  // provider credential Rora holds about a person, and "it happens to be
  // deleted by a foreign key" is not a retention policy anyone can audit.
  // `push_deliveries` goes first, so the row is gone before the installation
  // it points at.
  { table: "push_deliveries",                 columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  // Release 2.2.19k S3 (migration 64): the account switch. Both reference
  // rora(id) ON DELETE CASCADE, so the account row's delete removes them; listed
  // CASCADE so the purge's census classifies them (and so a purge that runs
  // before migration 64 is applied does not look for them). A device left with
  // no links is deleted by its own trigger; it never held an account column.
  { table: "push_installation_accounts",      columns: ["user_id"],        disposition: DISPOSITION.CASCADE },
  { table: "account_device_links",            columns: ["user_id"],        disposition: DISPOSITION.CASCADE },
  { table: "push_installations",              columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  // Compact native replay tombstones and full receipts are both account-scoped.
  { table: "verse_dm_operation_receipts", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_text_post_operations", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "client_operation_receipts", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // Media safety (2026-10-06): a cancelled-submission tombstone is the
  // receipt's twin — client retry bookkeeping, gone with the account.
  { table: "client_operation_tombstones", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // PLATFORM-SWEEP 22 (2026-11-01, CS6-ROOM-RETRY): reliable native room send
  // receipts and cancelled-operation tombstones: retry bookkeeping, no content.
  { table: "verse_chat_operation_receipts", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_chat_operation_tombstones", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  // PLATFORM-SWEEP 23 (2026-11-01, CS6-PRESEND-1 part B): an L2 prescreen of the owner's stored stage
  // (location and class only, no content): job bookkeeping, gone with the account.
  { table: "media_prescreen_jobs", columns: ["owner_user_id"], disposition: DISPOSITION.PURGE },
  // Provider screening results cached per owner for reuse of identical bytes
  // (contract §3.8). Owner-scoped by design (part of the primary key, NOT
  // NULL), so it cannot be detached: the cache goes with the account, like
  // moderation_media_jobs. Restricted child-safety evidence is preserved by
  // its own case/hold tables, not by this cache.
  { table: "media_screening_results", columns: ["owner_user_id"], disposition: DISPOSITION.PURGE },
  { table: "main_message_notification_jobs", columns: ["user_id"], disposition: DISPOSITION.PURGE },
  { table: "message_unread_signals",          columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "friends",                         columns: ["user_id", "friend_id"], disposition: DISPOSITION.PURGE },
  { table: "user_blocks",                     columns: ["user_id", "blocked_user_id"], disposition: DISPOSITION.PURGE },
  { table: "friend_content_seen",             columns: ["user_id", "friend_id"], disposition: DISPOSITION.PURGE },
  { table: "friend_activity_events",          columns: ["actor_user_id"],  disposition: DISPOSITION.PURGE },
  // The recipient side: the departing person's own activity feed about others.
  { table: "friend_activity_events",          columns: ["friend_user_id"], disposition: DISPOSITION.PURGE },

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
  // PLATFORM-SWEEP 25 (review R4): the tombstone a deleted receipt leaves (actor, Verse, action; no content).
  { table: "channel_hub_send_receipt_tombstones", columns: ["actor_user_id"], disposition: DISPOSITION.PURGE },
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
  // Track A / A2c health signals. Purged, not anonymised: both are per-person
  // facts, and a (verse_id, NULL) row would be meaningless AND would collide
  // on the second purge from the same Verse.
  //
  // TAKEN FROM TRACK A, not decided here. Both tables are live in production
  // and were in no manifest, so a purge completed and left them behind —
  // `verse_member_first_join` held 121 rows. Neither could have been
  // anonymised even if that had been the preference: `user_id` is NOT NULL in
  // both, and in `verse_member_first_join` it is half the primary key.
  { table: "verse_member_first_join",         columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_content_publications",      columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  { table: "verse_join_requests",             columns: ["requester_user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_ownership_transfer_requests", columns: ["from_owner_user_id", "recipient_user_id"], disposition: DISPOSITION.PURGE },
  // A referral code is the departing user's own; the conversions it earned are
  // credit to a person who no longer exists. Both go. The JOINER's membership
  // is untouched — they are still in the Verse, they simply stop having been
  // referred by anybody.
  { table: "verse_referrals",                 columns: ["referrer_user_id"], disposition: DISPOSITION.PURGE },
  { table: "verse_referral_conversions",      columns: ["joined_user_id"],   disposition: DISPOSITION.PURGE },
  { table: "verse_channel_access_requests",   columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  // VERSE-B6 C6-CH-GRANT: a member's owner-granted channel access (2026-10-21).
  // The table must exist before an API carrying this entry runs a purge
  // (VERSE_B6_2026-10-21_channel_access_grants.sql is applied first).
  { table: "verse_chat_channel_grants",       columns: ["user_id"],        disposition: DISPOSITION.PURGE },
  // The owner who granted or withdrew it (SR6-07): detached, so another
  // member's grant survives a former owner's deletion without their id.
  { table: "verse_chat_channel_grants", columns: ["granted_by_user_id", "revoked_by_user_id"], disposition: DISPOSITION.ANONYMISE },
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

  // ── Moderation/audit: detach only after a bounded evidence review. ──
  // If these vanished with the account, deleting would be a way out of a
  // moderation record — and an appeal or report filed BY someone else would
  // lose its subject.
  { table: "moderation_subject_state",        columns: ["owner_user_id"],     disposition: DISPOSITION.ANONYMISE },
  // The media admission ledger is the same record for media (which checks
  // ran, who decided, what was released or refused): detached, not deleted,
  // exactly like the subject state it accompanies (2026-10-06).
  { table: "media_admissions",                columns: ["owner_user_id"],     disposition: DISPOSITION.ANONYMISE },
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

  // Free-form feedback is personal content and is erased, not relabeled anonymous.
  { table: "feedback_submissions",            columns: ["reporter_user_id"],  disposition: DISPOSITION.PURGE },

  // The cleanup identity is cleared only by finish_account_purge_v2.
  { table: "account_deletion_requests",       columns: ["user_id"],        disposition: DISPOSITION.CASCADE },
  { table: "account_deactivation_requests",   columns: ["user_id"],        disposition: DISPOSITION.ANONYMISE },
  { table: "verse_dormancy_records",          columns: ["owner_user_id"],  disposition: DISPOSITION.ANONYMISE },

  // ── Handled by the Verse erasure step ──
  { table: "verses",                          columns: ["owner_user_id"],  disposition: DISPOSITION.CASCADE },
]);

/**
 * #2962 (owner, 4 Dec 2026): tables keyed on the account's Verse personas (`verse_sub_accounts`), not on the account.
 * They are deliberately NOT manifest entries: the purge and the deletion system check run every manifest entry as
 * `<column> = <user id>`, which a persona key would turn into another persona's rows. purge_account_database_v2
 * deletes them by the account's persona set before the account row goes (so does the account's delete trigger), and
 * a cascading key to `verse_sub_accounts` means no row outlives its persona. `learningReset`: "Start my taste over"
 * clears the reset Verse's rows too. Proven in tests/verseFeedEventsErasure.pgproof.mjs.
 */
export const PERSONA_KEYED_PURGE = Object.freeze([
  Object.freeze({ table: "verse_feed_events", column: "subaccount_id", disposition: DISPOSITION.PURGE, learningReset: true }),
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
  verse_member_first_join:
    "Purged. When somebody first joined a Verse is a fact about them, and it "
    + "leaves with them. Retention metrics lose that member from their cohort, "
    + "which is correct: the person is gone, not quietly still counted.",
  verse_content_publications:
    "Purged, matching `rora_posts`. The record of having published goes with "
    + "the content it describes; leaving it behind would outlive the work.",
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
