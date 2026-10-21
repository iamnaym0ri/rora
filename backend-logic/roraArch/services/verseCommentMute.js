// VERSE-B6 owner Q5 (21 Oct): the Verse's member mute applies on Main's
// comment path for that Verse's posts.
//
// The shared member moderation writes `verse_memberships.metadata.muted_until`.
// Set 3 (SH-1) made native Reader and Showcase discussions honour it; Main's
// comment sheet sends Reader and Showcase works to those native endpoints
// already (409 `native_discussion_required`). This closes the remaining seam:
// a muted member commenting, replying or editing on any other post of that
// Verse through Main. The rule is the same one everywhere: `resolveMuteState`
// (expiry and parsing), the canonical owner never muted, deletes allowed, and
// a receipted operation committed before the mute still replays (callers ask
// only for a NEW write).
import { supabase } from "../../shared/db.js";
import { resolveMuteState } from "../../verseArch/services/channelHubChatAuthority.js";

const NOT_MUTED = Object.freeze({ muted: false, until: null });

/** `{ muted, until }` for this viewer on this post's Verse. */
export async function verseCommentMute(post, userId, { db = supabase } = {}) {
  if (post?.verse_type == null) return NOT_MUTED;
  // A name-keyed predefined post (`aesthetics`) has no memberships to mute.
  const raw = String(post.verse_id ?? "").trim();
  if (!/^[1-9][0-9]{0,18}$/.test(raw)) return NOT_MUTED;
  const verseId = Number(raw);
  const viewer = Number(userId);
  const { data: verse, error } = await db.from("verses")
    .select("verse_id, owner_user_id, is_predefined").eq("verse_id", verseId).maybeSingle();
  if (error) throw error;
  if (!verse || verse.is_predefined === true || Number(verse.owner_user_id) === viewer) return NOT_MUTED;
  const { data: membership, error: membershipError } = await db.from("verse_memberships")
    .select("metadata").eq("verse_id", verseId).eq("user_id", viewer).eq("status", "active").maybeSingle();
  if (membershipError) throw membershipError;
  return resolveMuteState(membership);
}

/** The refusal, in the shape native discussions already answer (SH-1). */
export function verseCommentMutedBody(until) {
  return { error: "You're muted in this Verse for now.", code: "comment_muted", details: { mutedUntil: until } };
}
