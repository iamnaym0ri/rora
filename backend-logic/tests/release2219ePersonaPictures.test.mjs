// Release 2.2.19e (owner brief: "why the iphone is failing for verse creation"). Production 15 Nov, 10:42Z and 10:48Z:
// two creations failed with `media_is_being_removed` while making the owner's persona. The account had changed its
// profile picture at 10:36; `updateProfile` stores the pictures that are live at that moment in the SESSION, and the
// new picture was still in its safety check, so the session kept the previous one. When the check cleared, the
// release worker removed the previous object (10:38:07), and the persona, built from the session, carried it: the
// media fence refuses an active row that points at a removed object. Joining a Verse builds a persona the same way.
// Now the persona takes the live profile columns.
//   npx vitest run tests/release2219ePersonaPictures.test.mjs
import { beforeEach, expect, test, vi } from "vitest";

const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/release-2219e-persona.env";
  process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  return { db: null, profiledata: [], logs: [] };
});
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error("unexpected SQL"); } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { warn: (...a) => w.logs.push(a), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { createMemoryTables } from "./helpers/memoryTables.mjs";
import * as identityModel from "../roraArch/models/identityModel.js";

const REMOVED = "https://media.example.test/users/900901/pfp/old-picture.webp";
const LIVE_PFP = "https://media.example.test/users/900901/pfp/new-picture.webp";
const LIVE_BANNER = "https://media.example.test/users/900901/banner/banner.webp";
// The session as updateProfile left it: the previous picture, which the release worker has since removed.
const SESSION_USER = { id: 900901, username: "fixture", name: "Fixture", pfp: REMOVED, banner: LIVE_BANNER, bio: "hi" };
const SELF = { verse_id: 500, slug: "ethereal", template_key: "aesthetic_club", is_predefined: false, status: "provisioning", owner_user_id: 900901, compiled_payload: {} };
const AESTHETIC = { verse_id: 1, slug: "aesthetics", template_key: "aesthetics", is_predefined: true, status: "active", owner_user_id: null, compiled_payload: {} };

// The media fence (guard_media_reference_values_v1) on verse_sub_accounts: an active row may not point at a removed object.
function fence(profiledata) {
  if (JSON.stringify(profiledata || {}).includes(REMOVED)) throw Object.assign(new Error("media_is_being_removed"), { code: "P0001" });
}

function database({ profiles = [{ user_id: 900901, profile_picture: LIVE_PFP, banner_picture: LIVE_BANNER }], profileReadFails = false } = {}) {
  w.profiledata = [];
  let next = 70_000;
  const db = createMemoryTables({ verses: [SELF, AESTHETIC], user_profiles: profiles, verse_sub_accounts: [], verse_memberships: [], verse_recipe_instances: [] }, {
    rpc: {
      ensure_self_verse_identity_v1: (args, tables) => {
        fence(args.p_profiledata);
        w.profiledata.push(args.p_profiledata);
        const row = { id: (next += 1), user_id: args.p_user_id, versetype: args.p_verse_type, verse_id: args.p_verse_id, profiledata: args.p_profiledata, acc_settings: {} };
        tables.verse_sub_accounts.push(row);
        return row;
      },
      create_sub_account: (args, tables) => {
        fence(args.p_profiledata);
        w.profiledata.push(args.p_profiledata);
        const row = { id: (next += 1), user_id: args.p_user_id, versetype: args.p_versetype, verse_id: null, profiledata: args.p_profiledata, acc_settings: args.p_acc_settings };
        tables.verse_sub_accounts.push(row);
        return [row];
      },
    },
  });
  if (profileReadFails) {
    const from = db.client.from.bind(db.client);
    db.client.from = (table) => (table === "user_profiles" ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: "57014", message: "timeout" } }) }) }) } : from(table));
  }
  return db;
}

beforeEach(() => { w.db = database(); w.logs.length = 0; });

test("the owner persona of a new Verse takes the live picture, not the removed one the session still holds", async () => {
  const persona = await identityModel.subAccCreation(SESSION_USER, "aesthetic_club", 500, "owner");
  expect(persona?.id).toBeTruthy();
  expect(w.profiledata).toHaveLength(1);
  expect(w.profiledata[0]).toMatchObject({ pfp: LIVE_PFP, banner: LIVE_BANNER, username: "fixture", bio: "hi" });
});

test("the same holds for the single legacy persona of a predefined Verse (joining Aesthetic)", async () => {
  await identityModel.subAccCreation(SESSION_USER, "aesthetics", 1, "member");
  expect(w.profiledata[0]).toMatchObject({ pfp: LIVE_PFP, banner: LIVE_BANNER });
});

test("a person with no profile row gets a persona without pictures (never the session's stale ones)", async () => {
  w.db = database({ profiles: [] });
  await identityModel.subAccCreation(SESSION_USER, "aesthetic_club", 500, "owner");
  expect(w.profiledata[0]).toMatchObject({ pfp: null, banner: null });
});

test("before the fix this is exactly the production failure", async () => {
  // What the session-built persona does against the fence: the refusal createVerseInstance hit at 10:42Z.
  expect(() => fence({ pfp: SESSION_USER.pfp })).toThrow("media_is_being_removed");
});

test("when the live columns cannot be read, the session's copy is used (as before) and the miss is logged", async () => {
  w.db = database({ profileReadFails: true });
  await expect(identityModel.subAccCreation(SESSION_USER, "aesthetic_club", 500, "owner")).rejects.toThrow("media_is_being_removed");
  expect(w.logs.some((entry) => entry[0]?.context === "subAccCreation.liveProfilePictures")).toBe(true);
});
