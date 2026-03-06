import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
dotenv.config();

/**
 * 🔒 ENV VALIDATION (fail fast)
 */
function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    console.log("value:", value);
    throw new Error(`❌ Missing required environment variable: ${name}`);
  }
  return value;
}

const SUPABASE_URL = requireEnv("SUPABASE_URL");

// Server-side client uses service_role key (bypasses RLS).
// Falls back to anon key if service_role unavailable (local dev).
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || requireEnv("SUPABASE_ANON_KEY");

/**
 * 🔗 Create Supabase server client (service_role)
 */
export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_KEY,
  {
    auth: {
      persistSession: false, // backend only
      autoRefreshToken: false
    }
  }
);

const keyType = process.env.SUPABASE_SERVICE_ROLE_KEY ? "service_role" : "anon";
console.log(`🔗 Supabase client initialized (${keyType})`);
console.log("→ URL:", SUPABASE_URL);

/**
 * 🚨 Legacy guard
 * This prevents old pg-based code from silently running.
 */
export async function query() {
  throw new Error(
    "❌ Direct SQL queries are disabled. Use Supabase client or RPC functions."
  );
}
