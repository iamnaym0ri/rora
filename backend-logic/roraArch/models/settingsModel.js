import { supabase } from "../../shared/db.js";
import { createSettingsDocumentUpdater } from "../contracts/settingsDocumentUpdate.js";
import { readStore, writeStore } from "./runtimeStore.js";

const STORE_NAME = "rora_main_settings";
const IS_PRODUCTION = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
const ALLOW_RUNTIME_FALLBACK =
  !IS_PRODUCTION
  && process.env.RORA_ALLOW_MAIN_RUNTIME_FALLBACK === "1";

function shouldFallback(error) {
  const msg = String(error?.message || "").toLowerCase();
  const code = String(error?.code || "");
  return (
    msg.includes("does not exist") ||
    msg.includes("relation") ||
    msg.includes("schema cache") ||
    code === "42P01" ||
    code === "42501"
  );
}

function canFallback(error) {
  return ALLOW_RUNTIME_FALLBACK && shouldFallback(error);
}

async function readFileSettings(userId) {
  const doc = await readStore(STORE_NAME, { users: {} });
  return doc.users?.[String(userId)] || null;
}

async function writeFileSettings(userId, settings) {
  const doc = await readStore(STORE_NAME, { users: {} });
  const now = new Date().toISOString();
  doc.users[String(userId)] = {
    userId: Number(userId),
    settings,
    updatedAt: now,
    source: "file",
  };
  await writeStore(STORE_NAME, doc);
  return doc.users[String(userId)];
}

export async function getSettingsRow(userId) {
  const { data, error } = await supabase
    .from("rora_main_settings")
    .select("user_id, settings, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (!canFallback(error)) throw error;
    return await readFileSettings(userId);
  }

  if (!data) return null;
  return {
    userId: data.user_id,
    settings: data.settings || {},
    updatedAt: data.updated_at || null,
    source: "db",
  };
}

// Overwrites the whole document without checking what changed since it was
// read. Only for creating a new account's row, before anything else can
// write it; every edit goes through `updateSettingsDocument` below
// (contract-tested in tests/onboarding.contract.mjs).
export async function upsertSettingsRow(userId, settings) {
  const payload = {
    user_id: Number(userId),
    settings,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("rora_main_settings")
    .upsert(payload, { onConflict: "user_id" })
    .select("user_id, settings, updated_at")
    .single();

  if (error) {
    if (!canFallback(error)) throw error;
    return await writeFileSettings(userId, settings);
  }

  return {
    userId: data.user_id,
    settings: data.settings || {},
    updatedAt: data.updated_at || null,
    source: "db",
  };
}

// Atomic DB operation preserves other settings and serializes concurrent tabs.
export async function setVerseFavourite(userId, verseType, verseId, favourited) {
  const { data, error } = await supabase.rpc("set_verse_favourite_v1", {
    p_user_id: Number(userId), p_verse_type: verseType,
    p_verse_id: verseId, p_favourited: favourited,
  });
  if (error) throw error;
  return data;
}

export async function saveSettingsChoices(userId,settings,expected,choices=[]) {
 const {data,error}=await supabase.rpc('save_main_settings_choices_v1',{p_user:Number(userId),p_settings:settings,p_expected:expected,p_choices:choices});
 if(error)throw error;
 return {userId:data.user_id,settings:data.settings,updatedAt:data.updated_at,source:'db'};
}

/**
 * Edit part of one account's settings document without erasing a concurrent
 * save: `updateSettingsDocument(userId, (settings, row) => nextOrNull)`.
 * Optimistic (40001 on a stale read), re-applied on conflict — see
 * contracts/settingsDocumentUpdate.js.
 */
export const updateSettingsDocument = createSettingsDocumentUpdater({
  read: getSettingsRow,
  save: async (userId, settings, expected) => {
    try {
      return await saveSettingsChoices(userId, settings, expected, []);
    } catch (error) {
      if (!canFallback(error)) throw error;
      return await writeFileSettings(userId, settings);
    }
  },
});
