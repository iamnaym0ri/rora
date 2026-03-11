/**
 * Session User Contract — Shared helper to build the session user object.
 *
 * Used by both register and login to ensure identical session payloads.
 * This is the single source of truth for what lives in req.session.user.
 */

/**
 * Build the session user object from a user row and profile row.
 *
 * @param {{ userRow: Object, profileRow: Object }} params
 * @returns {{ id, username, email, role, pfp, banner, bio, name }}
 */
import { resolveProfilePicture } from "./profileDefaults.js";

export function buildSessionUser({ userRow, profileRow }) {
  return {
    id: userRow.id,
    username: userRow.username,
    email: userRow.email,
    role: userRow.role,
    pfp: resolveProfilePicture(profileRow?.profile_picture),
    banner: profileRow?.banner_picture || null,
    bio: profileRow?.bio || "",
    name: userRow.name || null,
  };
}
