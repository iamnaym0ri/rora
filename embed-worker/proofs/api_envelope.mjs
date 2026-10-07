// The API's own admission envelope (backend-logic/shared/mediaAdmission.js),
// for the worker's integration proof: an insert carrying `meta.mediaAdmission`
// exactly as the API builds it, not a Python imitation.
//
//   node embed-worker/proofs/api_envelope.mjs <out.json>   (objects JSON on stdin: staged uploads)
//
// Inert configuration only (the module's Supabase client is created but never
// used): SUPABASE_URL points nowhere and the key is a fixture string.

import { readFileSync, writeFileSync } from "node:fs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
process.env.DOTENV_CONFIG_PATH ||= "/nonexistent";
const { buildMediaAdmission, admissionObjectFromUpload } = await import("../../backend-logic/shared/mediaAdmission.js");
const uploads = JSON.parse(readFileSync(0, "utf8"));
const envelope = buildMediaAdmission({ objects: uploads.map(admissionObjectFromUpload) });
writeFileSync(process.argv[2], JSON.stringify(envelope));
process.exit(0);
