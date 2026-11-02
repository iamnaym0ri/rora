// VERIFICATION CODES AND INVITE TOKENS — the properties that matter.
//
// Synthetic keys. A six-digit code verifies only with its purpose, address
// and key, and a pre-migration unkeyed digest is still recognised through its
// ten-minute window. An invite row never holds the token; its hash and tail
// do. A recipient's inbox copy opens only for (verse, recipient), and the
// inbox serving path restores the link for exactly that account.

import { createHash } from "node:crypto";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

const KEYS = {
  RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial(),
  RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: generateKeyMaterial(),
  RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: generateKeyMaterial(),
};

vi.mock("../shared/db.js", () => {
  const builder = new Proxy(function noop() {}, {
    apply: () => builder,
    get(_t, prop) {
      if (prop === "then") return (resolve) => resolve({ data: [], error: null, count: 0 });
      return builder;
    },
  });
  return { supabase: builder };
});
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

let codes; let invites; let inbox;
beforeAll(async () => {
  Object.assign(process.env, KEYS, { SUPABASE_URL: "http://127.0.0.1:1/stub", SUPABASE_SERVICE_ROLE_KEY: "stub" });
  resetKeyringCache();
  codes = await import("../roraArch/contracts/verificationCode.js");
  invites = await import("../roraArch/contracts/inviteToken.js");
  inbox = await import("../roraArch/services/inboxService.js");
});

describe("verification codes", () => {
  test("a code is six digits and its digest is keyed, purpose- and address-bound", () => {
    const code = codes.generateVerificationCode();
    expect(code).toMatch(/^\d{6}$/);
    const digest = codes.verificationCodeDigest({ purpose: "signup", email: "Person@Example.com", code });
    expect(digest).toMatch(/^vfy\.v1\.email_code\.k1\./);
    expect(codes.verificationCodeMatches({ purpose: "signup", email: "person@example.com", code, digest })).toEqual({ ok: true, legacy: false });
    expect(codes.verificationCodeMatches({ purpose: "password_reset", email: "person@example.com", code, digest }).ok).toBe(false);
    expect(codes.verificationCodeMatches({ purpose: "signup", email: "other@example.com", code, digest }).ok).toBe(false);
    expect(codes.verificationCodeMatches({ purpose: "signup", email: "person@example.com", code: String(Number(code) === 999999 ? 100000 : Number(code) + 1), digest }).ok).toBe(false);
  });

  test("the digest is not an unkeyed hash of the code", () => {
    const digest = codes.verificationCodeDigest({ purpose: "signup", email: "a@b.c", code: "123456" });
    expect(digest).not.toContain(createHash("sha256").update("123456").digest("hex"));
  });

  test("a legacy unkeyed digest still verifies, and says it is legacy", () => {
    const legacy = createHash("sha256").update("654321").digest("hex");
    expect(codes.verificationCodeMatches({ purpose: "signup", email: "a@b.c", code: "654321", digest: legacy })).toEqual({ ok: true, legacy: true });
    expect(codes.verificationCodeMatches({ purpose: "signup", email: "a@b.c", code: "654322", digest: legacy })).toEqual({ ok: false, legacy: true });
  });

  test("malformed input never matches", () => {
    const digest = codes.verificationCodeDigest({ purpose: "signup", email: "a@b.c", code: "123456" });
    for (const code of ["", "12345", "1234567", "abcdef", null]) {
      expect(codes.verificationCodeMatches({ purpose: "signup", email: "a@b.c", code, digest }).ok).toBe(false);
    }
    expect(codes.verificationCodeMatches({ purpose: "signup", email: "a@b.c", code: "123456", digest: "" }).ok).toBe(false);
    expect(() => codes.verificationCodeDigest({ purpose: "", email: "a@b.c", code: "123456" })).toThrow(expect.objectContaining({ code: "verification_context_invalid" }));
  });
});

describe("invite tokens", () => {
  test("a row gets a hash and a tail, never the token", () => {
    const token = invites.generateInviteToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const columns = invites.inviteTokenColumns(token);
    expect(Object.keys(columns).sort()).toEqual(["token_hash", "token_tail"]);
    expect(columns.token_hash).toBe(invites.inviteTokenHash(token));
    expect(columns.token_hash).not.toContain(token);
    expect(columns.token_tail).toBe(token.slice(-6));
    expect(invites.inviteTokenHash("")).toBeNull();
  });

  test("the hash matches the SQL backfill construction", () => {
    // 2026-09-13_protected_tokens.sql hashes existing rows in the database with
    // base64url(sha256('rora-protected-data/v1|verse_invite|' || token)).
    const token = "AbC-123_xyz";
    const expected = createHash("sha256").update(`rora-protected-data/v1|verse_invite|${token}`).digest("base64url");
    expect(invites.inviteTokenHash(token)).toBe(expected);
  });

  test("a recipient's sealed copy opens only for that verse and recipient", () => {
    const token = invites.generateInviteToken();
    const sealed = invites.sealInviteTokenForRecipient({ token, verseId: 5, recipientId: 42 });
    expect(sealed).toMatch(/^v1\.invite_token\.k1\./);
    expect(invites.revealInviteTokenForRecipient({ sealed, verseId: 5, recipientId: 42 })).toBe(token);
    expect(() => invites.revealInviteTokenForRecipient({ sealed, verseId: 5, recipientId: 43 })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    expect(() => invites.revealInviteTokenForRecipient({ sealed, verseId: 6, recipientId: 42 })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
  });
});

describe("inbox invite events", () => {
  test("the served event restores the link for its recipient and drops the sealed field", () => {
    const token = invites.generateInviteToken();
    const event = {
      id: 1, event_type: "verse_invite_received", user_id: 42,
      action_payload: { tokenEnc: invites.sealInviteTokenForRecipient({ token, verseId: 5, recipientId: 42 }), verseId: 5, verseSlug: "s" },
      nav_target: { route: "verse_invite", verseId: 5 },
      focus_target: { surface: "verse_invite", entityType: "verse", entityId: "5" },
    };
    const req = { headers: { host: "rora.test" } };
    const served = inbox.revealInviteForRecipient(event, 42, req);
    expect(served.action_payload.token).toBe(token);
    expect(served.action_payload.tokenEnc).toBeUndefined();
    expect(served.action_payload.inviteUrl).toContain(`/join/${token}`);
    expect(served.nav_target.token).toBe(token);
    expect(served.focus_target.token).toBe(token);
    expect(inbox.revealInviteToken(event, 42)).toBe(token);
  });

  test("another account, a moved payload, or a damaged seal yields a dead card, not a token", () => {
    const token = invites.generateInviteToken();
    const event = {
      event_type: "verse_invite_received",
      action_payload: { tokenEnc: invites.sealInviteTokenForRecipient({ token, verseId: 5, recipientId: 42 }), verseId: 5 },
      nav_target: { route: "verse_invite", verseId: 5 },
    };
    expect(inbox.revealInviteToken(event, 43)).toBeNull();
    const served = inbox.revealInviteForRecipient(event, 43, { headers: {} });
    expect(served.action_payload.token).toBeUndefined();
    expect(served.nav_target.token).toBeUndefined();
    // Damage one data character in the MIDDLE of the sealed payload (nonce || ciphertext || tag), always to a different
    // character. 2.2.4 (P3 flake, release-receipt-2-2-3): the old damage replaced the last two characters with "AA",
    // which by chance left the bytes unchanged (the final base64url character can carry only padding bits).
    const sealed = event.action_payload.tokenEnc;
    const at = sealed.lastIndexOf(".") + 1 + Math.floor((sealed.length - sealed.lastIndexOf(".") - 1) / 2);
    const tamperedSeal = `${sealed.slice(0, at)}${sealed[at] === "A" ? "B" : "A"}${sealed.slice(at + 1)}`;
    expect(tamperedSeal).not.toBe(sealed);
    const damaged = { ...event, action_payload: { ...event.action_payload, tokenEnc: tamperedSeal } };
    expect(inbox.revealInviteToken(damaged, 42)).toBeNull();
  });

  test("a pre-sealing event with a plain token still serves, and non-invite events pass through untouched", () => {
    const legacy = { event_type: "verse_invite_received", action_payload: { token: "plain-token", verseId: 5 }, nav_target: {} };
    expect(inbox.revealInviteToken(legacy, 1)).toBe("plain-token");
    const other = { event_type: "friend_request_received", action_payload: { senderId: 1 } };
    expect(inbox.revealInviteForRecipient(other, 1, { headers: {} })).toBe(other);
  });
});
