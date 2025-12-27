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
const SUPABASE_ANON_KEY = requireEnv("SUPABASE_ANON_KEY");

/**
 * 🔗 Create Supabase client
 */
export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false, // backend only
      autoRefreshToken: false
    }
  }
);

console.log("🔗 Supabase client initialized");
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
