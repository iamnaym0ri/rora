/**
 * MAIN-B5 C5-3.04 (D12): the persona a joiner starts with in a self-Verse,
 * for the one-transaction accept (`accept_verse_join_request_v1`).
 *
 * The SAME shape `verseArch/selfVerse/selfVerseIdentity.js` passes to
 * `ensure_self_verse_identity_v1` for every other join (its unexported
 * `buildDefaultProfileData`). `tests/mainBatch5R3JoinRequests.test.mjs` pins the
 * two together, so an accepted request and an invite accept make the same
 * persona. Kept in Main so the accept path needs no Verse-lane edit.
 */
export function selfVerseJoinerProfile(user, verseType = "", verseId = null) {
  const safeUsername = String(user?.username || `user-${user?.id ?? "unknown"}`);
  const safeName = String(user?.name || user?.username || `user-${user?.id ?? "unknown"}`);
  if (String(verseType || "").trim().toLowerCase() !== "channel_hub") {
    return { username: safeUsername, displayName: safeName, pfp: user?.pfp ?? null, banner: user?.banner ?? null, bio: user?.bio ?? null, name: safeName };
  }
  return {
    displayName: safeName,
    pfp: user?.pfp ?? null,
    metadata: { accountKind: "channel_hub_member", identifier: `ch-${Number(verseId) || "verse"}-${user?.id ?? "user"}`, recipe: "channel_hub" },
  };
}
