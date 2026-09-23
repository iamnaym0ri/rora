/**
 * The attachment tag.
 *
 * A phone can hold a notification queued for account A and a session belonging
 * to account B, because a push already handed to the OS cannot be recalled.
 * The device must be able to recognise "this is not for whoever is signed in
 * now" — and it must be able to do that WITHOUT the payload naming either
 * account.
 *
 * So each binding gets a tag: a domain-separated digest of the installation id
 * and its attachment revision. The client receives it once, when it attaches,
 * and compares it against the `a` field of every push. A push whose tag does
 * not match the tag held for the current account is ignored: not routed, not
 * counted, and never a reason to switch accounts.
 *
 * ─── IT IS NOT A SECRET, AND DOES NOT NEED TO BE ───────────────────────────
 *
 * It is derived from values the server already holds rather than stored,
 * because there is nothing to protect: knowing a tag lets nobody send
 * anything — that needs Apple's or Google's credentials, which never leave
 * the server. Its whole job is to be a stable discriminator that carries no
 * meaning outside the device holding it. Deriving rather than storing also
 * means it cannot drift out of step with the revision it describes.
 *
 * It changes on every attach and detach, because the revision does. That is
 * the point: a tag from a previous binding must stop matching.
 */
import { createHash } from "node:crypto";

const DOMAIN = "rora.push.attachment.v1";

export function attachmentTag({ installationId, revision }) {
  return createHash("sha256")
    .update(DOMAIN, "utf8")
    .update("|", "utf8")
    .update(String(installationId), "utf8")
    .update("|", "utf8")
    .update(String(revision), "utf8")
    .digest("hex")
    .slice(0, 32);
}
