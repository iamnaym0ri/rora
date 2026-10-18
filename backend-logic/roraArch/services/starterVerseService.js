import { isFirstGenerationVerse } from "../../verseArch/shared/firstGenerationAdmission.js";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as identityModel from "../models/identityModel.js";

function normalizeStarterVerseRows(rows = []) {
  const seen = new Set();
  const normalized = [];

  for (const row of rows || []) {
    const verseId = Number(row?.verse_id ?? row?.id ?? 0);
    const templateKey = String(row?.template_key || "").trim().toLowerCase();
    if (!Number.isInteger(verseId) || verseId <= 0 || !templateKey) continue;

    const dedupeKey = `${verseId}:${templateKey}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    normalized.push({
      verseId,
      templateKey,
      slug: String(row?.slug || "").trim() || null,
    });
  }

  return normalized;
}

const STARTER_VERSE_KEYS = new Set(["aesthetics", "aesthetic"]);

export async function listActiveStarterVerses() {
  const { data, error } = await supabase
    .from("verses")
    // `visibility` lets the first-generation rule see Aesthetic's public row
    // (MAIN-B5 B5-12.2), so new users are joined to it again.
    .select("verse_id, template_key, slug, compiled_payload, visibility")
    .eq("is_predefined", true)
    .eq("status", "active")
    .order("verse_id", { ascending: true });

  if (error) throw error;
  const eligible = [];
  for (const row of data || []) {
    if (!await isFirstGenerationVerse(row)) eligible.push(row);
  }
  const all = normalizeStarterVerseRows(eligible);
  return all.filter((row) => STARTER_VERSE_KEYS.has(row.templateKey));
}

export async function ensureStarterVerseMemberships(user) {
  const userId = Number(user?.id || 0);
  if (!Number.isInteger(userId) || userId <= 0) {
    return [];
  }

  try {
    const starterVerses = await listActiveStarterVerses();
    const created = [];

    for (const verse of starterVerses) {
      try {
        await identityModel.subAccCreation(user, verse.templateKey, verse.verseId, "member");
        created.push(verse);
      } catch (err) {
        logger.error(
          { err, context: "starterVerse.ensureMemberships", userId, verseId: verse.verseId, templateKey: verse.templateKey },
          "Starter verse membership bootstrap failed"
        );
      }
    }

    return created;
  } catch (err) {
    logger.error({ err, context: "starterVerse.ensureMemberships", userId }, "Starter verse bootstrap failed");
    return [];
  }
}
