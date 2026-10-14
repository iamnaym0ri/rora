/**
 * Privileged Account Model
 *
 * CRUD for privileged_accounts table. Handles credential hashing,
 * TOTP secret encryption/decryption, and account lifecycle.
 *
 * TOTP secrets are encrypted at rest using AES-256-GCM with
 * a key stored in PRIV_TOTP_ENCRYPTION_KEY env var.
 */

import crypto from "crypto";
import bcrypt from "bcrypt";
import { supabase } from "../../shared/db.js";
import { PRIV_ACCOUNT_STATUSES, PRIVILEGE_TIERS } from "../shared/contracts.js";
import { requirePrivilegeDatabaseResult } from "./privilegeAuthFailure.js";

const BCRYPT_COST = 14;
const AES_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

// ─── TOTP Secret Encryption ────────────────────────────────────────

function getEncryptionKey() {
  const keyHex = process.env.PRIV_TOTP_ENCRYPTION_KEY;
  if (!keyHex || keyHex.length < 64) {
    throw new Error("PRIV_TOTP_ENCRYPTION_KEY must be a 64-char hex string (32 bytes)");
  }
  return Buffer.from(keyHex, "hex");
}

export function encryptTotpSecret(plaintext) {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "base64");
  encrypted += cipher.final("base64");
  const authTag = cipher.getAuthTag();

  // Format: iv:authTag:ciphertext (all base64)
  return [
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted,
  ].join(":");
}

export function decryptTotpSecret(encryptedStr) {
  const key = getEncryptionKey();
  const [ivB64, tagB64, ciphertext] = encryptedStr.split(":");

  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext, "base64", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

// ─── TOTP Implementation (RFC 6238) ────────────────────────────────

const BASE32_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateTotpSecret() {
  // Generate 20-byte secret, encode as base32
  const bytes = crypto.randomBytes(20);
  return base32Encode(bytes);
}

function base32Encode(buffer) {
  let bits = "";
  for (const byte of buffer) {
    bits += byte.toString(2).padStart(8, "0");
  }
  let result = "";
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, "0");
    result += BASE32_CHARS[parseInt(chunk, 2)];
  }
  return result;
}

function base32Decode(str) {
  let bits = "";
  for (const char of str.toUpperCase()) {
    const val = BASE32_CHARS.indexOf(char);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function generateHOTP(secret, counter) {
  const key = base32Decode(secret);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buffer.writeUInt32BE(counter & 0xffffffff, 4);

  const hmac = crypto.createHmac("sha1", key);
  hmac.update(buffer);
  const hash = hmac.digest();

  const offset = hash[hash.length - 1] & 0xf;
  const code =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);

  return String(code % 1_000_000).padStart(6, "0");
}

/**
 * Verify a TOTP code. Allows 1 step tolerance (previous, current, next window).
 */
export function verifyTotp(secret, code, timeStep = 30) {
  const now = Math.floor(Date.now() / 1000);
  const counter = Math.floor(now / timeStep);

  for (let i = -1; i <= 1; i++) {
    const expected = generateHOTP(secret, counter + i);
    if (crypto.timingSafeEqual(Buffer.from(code), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

// ─── Password Hashing ──────────────────────────────────────────────

export async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

// ─── Account CRUD ──────────────────────────────────────────────────

/**
 * Create a privileged account.
 */
export async function createAccount({
  username,
  password,
  tier,
  promotedBy = null,
  linkedUserId = null,
  ipAllowlist = [],
}) {
  const passwordHash = await hashPassword(password);
  const totpSecretPlain = generateTotpSecret();
  const totpSecretEncrypted = encryptTotpSecret(totpSecretPlain);

  const { data, error } = await supabase
    .from("privileged_accounts")
    .insert({
      username,
      password_hash: passwordHash,
      totp_secret: totpSecretEncrypted,
      tier,
      status: PRIV_ACCOUNT_STATUSES.ACTIVE,
      linked_user_id: linkedUserId,
      ip_allowlist: ipAllowlist,
      promoted_by: promotedBy,
    })
    .select()
    .single();

  if (error) throw error;

  // Return the plaintext TOTP secret only once — for initial setup
  return { account: data, totpSecretPlain };
}

/**
 * Get account by username (for login).
 */
export async function getAccountByUsername(username) {
  const { data } = await requirePrivilegeDatabaseResult(supabase
    .from("privileged_accounts")
    .select("*")
    .eq("username", username)
    .maybeSingle());
  return data;
}

/**
 * Get account by ID.
 */
export async function getAccountById(accountId) {
  const { data } = await requirePrivilegeDatabaseResult(supabase
    .from("privileged_accounts")
    .select("*")
    .eq("id", accountId)
    .maybeSingle());
  return data;
}

/**
 * Update last login timestamp.
 */
export async function updateLastLogin(accountId) {
  await supabase
    .from("privileged_accounts")
    .update({ last_login_at: new Date().toISOString() })
    .eq("id", accountId);
}

/**
 * Update account fields.
 */
export async function updateAccount(accountId, updates) {
  const { data, error } = await supabase
    .from("privileged_accounts")
    .update(updates)
    .eq("id", accountId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

/**
 * Suspend an account.
 */
export async function suspendAccount(accountId) {
  return updateAccount(accountId, { status: PRIV_ACCOUNT_STATUSES.SUSPENDED });
}

/**
 * Revoke an account permanently.
 */
export async function revokeAccount(accountId, revokedBy) {
  return updateAccount(accountId, {
    status: PRIV_ACCOUNT_STATUSES.REVOKED,
    revoked_at: new Date().toISOString(),
    revoked_by: revokedBy,
  });
}

/**
 * Reactivate a suspended account.
 */
export async function reactivateAccount(accountId) {
  return updateAccount(accountId, { status: PRIV_ACCOUNT_STATUSES.ACTIVE });
}

/**
 * List accounts by tier.
 */
export async function countActiveByTier(tier) {
  const { count, error } = await supabase
    .from("privileged_accounts")
    .select("id", { count: "exact", head: true })
    .eq("tier", tier)
    .eq("status", PRIV_ACCOUNT_STATUSES.ACTIVE);
  if (error) throw error;
  return count || 0;
}

export async function listAccountsByTier(tier, { includeInactive = false } = {}) {
  let query = supabase
    .from("privileged_accounts")
    .select("id, username, tier, status, linked_user_id, created_at, last_login_at, promoted_by")
    .eq("tier", tier)
    .order("created_at", { ascending: false });

  if (!includeInactive) {
    query = query.eq("status", PRIV_ACCOUNT_STATUSES.ACTIVE);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * List all privileged accounts.
 */
export async function listAllAccounts({ includeInactive = false } = {}) {
  let query = supabase
    .from("privileged_accounts")
    .select("id, username, tier, status, linked_user_id, created_at, last_login_at, promoted_by")
    .order("tier", { ascending: true })
    .order("created_at", { ascending: false });

  if (!includeInactive) {
    query = query.eq("status", PRIV_ACCOUNT_STATUSES.ACTIVE);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Reset password for an account. Requires re-hashing.
 */
export async function resetPassword(accountId, newPassword) {
  const passwordHash = await hashPassword(newPassword);
  return updateAccount(accountId, { password_hash: passwordHash });
}

/**
 * Reset TOTP secret. Returns the new plaintext secret for re-enrollment.
 */
export async function resetTotpSecret(accountId) {
  const totpSecretPlain = generateTotpSecret();
  const totpSecretEncrypted = encryptTotpSecret(totpSecretPlain);
  await updateAccount(accountId, { totp_secret: totpSecretEncrypted });
  return totpSecretPlain;
}

/**
 * Get the decrypted TOTP secret for an account (used during verification).
 */
export function getDecryptedTotpSecret(account) {
  return decryptTotpSecret(account.totp_secret);
}
