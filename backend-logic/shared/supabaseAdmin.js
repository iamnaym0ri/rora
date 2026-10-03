import { createClient } from "@supabase/supabase-js";
import { attributeDatabaseFetch } from "./requestContext.js";

// Upload staging and alias registration run through this client inside
// requests, so its writes carry the request id too: a media delivery receipt
// belongs to whichever request changed media, through either client.
export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false },
    global: { fetch: attributeDatabaseFetch(globalThis.fetch) },
  }
);
