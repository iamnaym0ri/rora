import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
dotenv.config();
import { logger } from "./logger.js";
import { boundedTimeoutMs, createBoundedFetch } from "./boundedFetch.js";
import { attributeDatabaseFetch } from "./requestContext.js";
import { retryObserverReads } from "./observerReadRetry.js";

/**
 * 🔒 ENV VALIDATION (fail fast)
 */
function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`❌ Missing required environment variable: ${name}`);
  }
  return value;
}

const SUPABASE_URL = requireEnv("SUPABASE_URL");
const SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const allowAnonFallbackInDev =
  process.env.NODE_ENV !== "production"
  && String(process.env.ALLOW_SUPABASE_ANON_FALLBACK || "").trim() === "1";

if (!SERVICE_ROLE_KEY && !allowAnonFallbackInDev) {
  throw new Error("❌ SUPABASE_SERVICE_ROLE_KEY required for backend startup.");
}

const SUPABASE_KEY = SERVICE_ROLE_KEY || requireEnv("SUPABASE_ANON_KEY");
const keyType = SERVICE_ROLE_KEY ? "service_role" : "anon_dev_fallback";
const SUPABASE_REQUEST_TIMEOUT_MS = boundedTimeoutMs(
  process.env.SUPABASE_REQUEST_TIMEOUT_MS,
  10_000,
  { minMs: 1_000, maxMs: 30_000 },
);
// Calls made while serving an HTTP request carry that request's opaque id, so
// the media invalidation trigger can attribute its generation to the request
// that caused it (shared/requestContext.js). Calls outside a request are
// unchanged. The observer's collector reads retry once on Envoy's keep-alive reset (shared/observerReadRetry.js,
// REFINEMENT #2998); every other call passes straight through. Each try keeps its own deadline.
const supabaseFetch = attributeDatabaseFetch(retryObserverReads(createBoundedFetch({
  fetchImpl: globalThis.fetch,
  timeoutMs: SUPABASE_REQUEST_TIMEOUT_MS,
})));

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
    },
    global: {
      fetch: supabaseFetch,
    },
  }
);

if (!SERVICE_ROLE_KEY && allowAnonFallbackInDev) {
  logger.warn("Supabase initialized with anon key fallback (dev override enabled)");
}

let supabaseHost = "invalid_url";
try {
  supabaseHost = new URL(SUPABASE_URL).host;
} catch {
  // Keep startup log non-sensitive even when URL parsing fails.
}

logger.info(
  { keyType, host: supabaseHost, requestTimeoutMs: SUPABASE_REQUEST_TIMEOUT_MS },
  "Supabase client initialized",
);

/**
 * 🚨 Legacy guard
 * This prevents old pg-based code from silently running.
 */
export async function query() {
  throw new Error(
    "❌ Direct SQL queries are disabled. Use Supabase client or RPC functions."
  );
}
