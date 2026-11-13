/**
 * Release 2.2.17 (owner items 4 and 8): what a Verse comment's author looks like in a response.
 *
 * The comment RPCs (get_interactions_for_post, create_interaction) return the author's persona as stored:
 * `user.pfp` is the persona's raw `profiledata.pfp`. Until 2.2.17 the Verse comment routes sent it as it was, so a
 * picture still stored on the retired Supabase Storage host (a dead name since the move to Rora's own storage; the
 * bytes moved) never loaded, while every other surface projects it through the media gateway. Here every comment
 * goes through the same projection (projectMediaDeep: only Rora Storage URLs change; provider and outside links are
 * left alone), and the author carries the field names the clients read (`pfp`, `profile_picture`, `displayName`).
 * A persona with no picture keeps `pfp: null`, which the client shows as the default avatar.
 */
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";

export function presentVerseComment(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return row;
  const projected = projectMediaDeep(row);
  const user = projected.user && typeof projected.user === "object" && !Array.isArray(projected.user) ? projected.user : null;
  if (!user) return projected;
  const pfp = typeof user.pfp === "string" && user.pfp.trim() ? user.pfp : null;
  return {
    ...projected,
    user: {
      ...user,
      pfp,
      profile_picture: typeof user.profile_picture === "string" && user.profile_picture.trim() ? user.profile_picture : pfp,
      displayName: user.displayName || user.name || user.username || null,
    },
  };
}

export function presentVerseComments(rows) {
  return Array.isArray(rows) ? rows.map(presentVerseComment) : [];
}
