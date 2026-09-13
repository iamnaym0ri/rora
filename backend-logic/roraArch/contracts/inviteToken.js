// VERSE INVITATION TOKENS — minted once, stored hashed, recoverable only for
// the person they were sent to.
//
// An invite token is 32 random bytes. The row that validates it stores
// SHA-256 of it (`token_hash`) and its last six characters (`token_tail`, so
// an owner can recognise a link they already hold), never the token: a reader
// of `verse_invites` cannot join anything. The raw token is returned exactly
// once, in the create response — the copy-link button copies from there — and
// is never re-read from the row.
//
// A DIRECTED invite also lands in the recipient's inbox, and the recipient
// must be able to open it later. That copy is sealed for the recipient:
// encrypted under the data key, bound to (verse, recipient), decrypted only
// when the inbox is served to that account or their accept action runs.

import { randomBytes } from "node:crypto";
import { decryptField, encryptField, lookupHash } from "../../shared/protectedData.js";

const LOOKUP_LABEL = "verse_invite";
const PURPOSE = "invite_token";

export function generateInviteToken() {
  return randomBytes(32).toString("base64url");
}

export function inviteTokenHash(token) {
  const value = String(token || "").trim();
  return value ? lookupHash(value, LOOKUP_LABEL) : null;
}

export function inviteTokenTail(token) {
  const value = String(token || "");
  return value ? value.slice(-6) : null;
}

/** The columns to insert for a freshly minted token. Never the token itself. */
export function inviteTokenColumns(token) {
  return { token_hash: inviteTokenHash(token), token_tail: inviteTokenTail(token) };
}

function recipientContext(verseId, recipientId) {
  return `verse_invite:${Number(verseId)}:${Number(recipientId)}`;
}

export function sealInviteTokenForRecipient({ token, verseId, recipientId }) {
  return encryptField({ purpose: PURPOSE, context: recipientContext(verseId, recipientId), plaintext: String(token) });
}

export function revealInviteTokenForRecipient({ sealed, verseId, recipientId }) {
  return decryptField({ purpose: PURPOSE, context: recipientContext(verseId, recipientId), ciphertext: String(sealed) });
}
