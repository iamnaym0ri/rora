/**
 * Seed Root Account Script
 *
 * Creates the first Root privileged account from environment variables.
 * Run once during initial deployment. Never exposes a UI creation flow.
 *
 * Required env vars:
 *   PRIV_ROOT_USERNAME    — root account username
 *   PRIV_ROOT_PASSWORD    — root account password (16+ chars, mixed)
 *   PRIV_TOTP_ENCRYPTION_KEY — 64-char hex string for AES-256
 *
 * Usage:
 *   node backend-logic/moderationArch/scripts/seedRootAccount.js
 */

import dotenv from "dotenv";
dotenv.config();

import { createAccount } from "../privilege/privilegeAccountModel.js";

async function seed() {
  const username = process.env.PRIV_ROOT_USERNAME;
  const password = process.env.PRIV_ROOT_PASSWORD;

  if (!username || !password) {
    console.error("Missing PRIV_ROOT_USERNAME or PRIV_ROOT_PASSWORD");
    process.exit(1);
  }

  if (!process.env.PRIV_TOTP_ENCRYPTION_KEY) {
    console.error("Missing PRIV_TOTP_ENCRYPTION_KEY (64-char hex string)");
    process.exit(1);
  }

  if (password.length < 16) {
    console.error("Password must be at least 16 characters");
    process.exit(1);
  }

  try {
    const { account, totpSecretPlain } = await createAccount({
      username,
      password,
      tier: "root",
    });

    console.log("Root account created successfully.");
    console.log(`  Username: ${account.username}`);
    console.log(`  Account ID: ${account.id}`);
    console.log(`  Tier: ${account.tier}`);
    console.log("");
    console.log("TOTP Secret (save this for authenticator app setup):");
    console.log(`  ${totpSecretPlain}`);
    console.log("");
    console.log("This secret will NOT be shown again. Store it securely.");

    process.exit(0);
  } catch (err) {
    console.error("Failed to create root account:", err.message);
    process.exit(1);
  }
}

seed();
