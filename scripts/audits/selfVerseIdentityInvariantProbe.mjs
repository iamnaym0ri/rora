#!/usr/bin/env node
/**
 * Self-Verse identity invariant probe.
 *
 * Dry-run-by-default audit and explicit repair operator:
 * - reads verses, verse_recipe_instances, verse_memberships, and
 *   verse_sub_accounts;
 * - never mutates unless `--apply` is passed explicitly;
 * - prints a human summary followed by a machine-readable JSON summary.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.LOG_LEVEL = process.env.LOG_LEVEL || "silent";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

function writeOut(value = "") {
  process.stdout.write(`${value}\n`);
}

function writeErr(value = "") {
  process.stderr.write(`${value}\n`);
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return false;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const withoutExport = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eq = withoutExport.indexOf("=");
    if (eq <= 0) continue;
    const key = withoutExport.slice(0, eq).trim();
    let value = withoutExport.slice(eq + 1).trim();
    if (!key || process.env[key] != null) continue;
    if (
      (value.startsWith('"') && value.endsWith('"'))
      || (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value.replace(/\\n/g, "\n");
  }
  return true;
}

loadEnvFile(path.join(REPO_ROOT, "backend-logic", ".env"));
loadEnvFile(path.join(REPO_ROOT, ".env"));

function safeObject(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function bool(value) {
  return value === true;
}

function str(value) {
  return value == null ? "" : String(value);
}

function isActiveStatus(status) {
  return str(status || "active").trim().toLowerCase() === "active";
}

function isActiveSubaccount(row) {
  if (!row) return false;
  if (row.deactivated_at != null) return false;
  if (row.purged_at != null) return false;
  return true;
}

function groupCount(rows, keyFn) {
  const out = {};
  for (const row of rows || []) {
    const key = keyFn(row);
    if (!key) continue;
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

function increment(map, key) {
  const safeKey = key || "(none)";
  map[safeKey] = (map[safeKey] || 0) + 1;
}

function sortObject(value) {
  return Object.fromEntries(Object.entries(value || {}).sort(([a], [b]) => a.localeCompare(b)));
}

function detectEnvironment() {
  const explicit = str(process.env.RORA_ENV || process.env.APP_ENV || process.env.NODE_ENV)
    .trim()
    .toLowerCase();
  if (explicit.includes("prod")) return "production";
  if (explicit.includes("stag")) return "staging";
  if (explicit.includes("local") || explicit.includes("dev") || explicit === "test") return "local";

  const url = str(process.env.SUPABASE_URL);
  try {
    const host = new URL(url).host.toLowerCase();
    if (host.includes("localhost") || host.startsWith("127.")) return "local";
    if (host.endsWith(".supabase.co") || host === "supabase.co") return "production";
  } catch {
    return "unknown";
  }
  return "unknown";
}

function classifyVerse({ verse, activeRecipeByVerse, warnings }) {
  const builderConfig = safeObject(verse.builder_config);
  const payload = safeObject(verse.compiled_payload);
  const manifest = safeObject(payload.manifest);
  const manifestRecipe = safeObject(manifest.recipe);
  const runtime = safeObject(manifest.runtime);
  const activeRecipeInstance = activeRecipeByVerse.get(Number(verse.verse_id)) || null;
  const builderRecipe = str(builderConfig.recipe).trim() || null;
  const manifestRecipeKey = str(manifestRecipe.key).trim() || null;
  const classification = [];

  if (bool(verse.is_predefined)) {
    classification.push("predefined");
  } else {
    if (activeRecipeInstance) classification.push("recipe_instance_present");
    if (manifestRecipeKey) classification.push("manifest_recipe_present");
    if (builderRecipe) classification.push("builder_recipe_present");
    if (!activeRecipeInstance && !manifestRecipeKey && !builderRecipe && verse.template_key === "aesthetic_club") {
      classification.push("base_template_only");
    }
    if (classification.length === 0) classification.push("unknown_or_inconsistent");
  }

  if (!bool(verse.is_predefined) && verse.template_key !== "aesthetic_club") {
    warnings.push(`active self-verse ${verse.verse_id} has unexpected template_key '${verse.template_key}'`);
  }
  if (builderRecipe && manifestRecipeKey && builderRecipe !== manifestRecipeKey) {
    warnings.push(`verse ${verse.verse_id} builder_config.recipe '${builderRecipe}' != manifest.recipe.key '${manifestRecipeKey}'`);
  }
  if (activeRecipeInstance && manifestRecipeKey && activeRecipeInstance.recipe_key !== manifestRecipeKey) {
    warnings.push(`verse ${verse.verse_id} active recipe instance '${activeRecipeInstance.recipe_key}' != manifest.recipe.key '${manifestRecipeKey}'`);
  }

  return {
    verse_id: Number(verse.verse_id),
    slug: verse.slug || null,
    template_key: verse.template_key || null,
    builder_config_archetype: builderConfig.archetype || runtime.archetype || null,
    builder_config_recipe: builderRecipe,
    compiled_payload_manifest_recipe_key: manifestRecipeKey,
    compiled_payload_manifest_family: manifest.family || null,
    status: verse.status || null,
    owner_user_id: verse.owner_user_id == null ? null : Number(verse.owner_user_id),
    created_at: verse.created_at || null,
    is_predefined: bool(verse.is_predefined),
    classification,
    recipe_instance: activeRecipeInstance ? {
      id: activeRecipeInstance.id == null ? null : String(activeRecipeInstance.id),
      recipe_key: activeRecipeInstance.recipe_key || null,
      status: activeRecipeInstance.status || null,
    } : null,
  };
}

function compactMembership(row) {
  return {
    id: Number(row.id),
    verse_id: row.verse_id == null ? null : Number(row.verse_id),
    user_id: row.user_id == null ? null : Number(row.user_id),
    subaccount_id: row.subaccount_id == null ? null : Number(row.subaccount_id),
    status: row.status || null,
    role: row.role || null,
  };
}

function compactSubaccount(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: row.user_id == null ? null : Number(row.user_id),
    verse_id: row.verse_id == null ? null : Number(row.verse_id),
    versetype: row.versetype || null,
    active: isActiveSubaccount(row),
    deactivated_at: row.deactivated_at || null,
    purged_at: row.purged_at || null,
  };
}

async function selectAll(supabase, table, columns, configure = (q) => q) {
  const pageSize = 1000;
  const rows = [];
  let from = 0;
  while (true) {
    let query = supabase.from(table).select(columns);
    query = configure(query);
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw error;
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

async function selectByIds(supabase, table, columns, ids) {
  const cleanIds = [...new Set((ids || []).map(num).filter((id) => id != null))];
  const rows = [];
  for (let i = 0; i < cleanIds.length; i += 500) {
    const chunk = cleanIds.slice(i, i + 500);
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .in("id", chunk);
    if (error) throw error;
    rows.push(...(data || []));
  }
  return rows;
}

function buildInvariant({ activeMemberships, subaccountsById, selfVerseSubaccounts }) {
  const mismatches = [];

  for (const membership of activeMemberships) {
    const membershipId = Number(membership.id);
    const subaccountId = num(membership.subaccount_id);
    if (subaccountId == null) {
      mismatches.push({
        type: "missing_subaccount_id",
        membership: compactMembership(membership),
        subaccount: null,
      });
      continue;
    }

    const subaccount = subaccountsById.get(subaccountId) || null;
    if (!subaccount) {
      mismatches.push({
        type: "subaccount_not_found",
        membership: compactMembership(membership),
        subaccount_id: subaccountId,
      });
      continue;
    }

    if (num(subaccount.verse_id) !== num(membership.verse_id)) {
      mismatches.push({
        type: "subaccount_points_to_other_verse",
        membership: compactMembership(membership),
        subaccount: compactSubaccount(subaccount),
      });
    }

    if (num(subaccount.user_id) !== num(membership.user_id)) {
      mismatches.push({
        type: "subaccount_points_to_other_user",
        membership: compactMembership(membership),
        subaccount: compactSubaccount(subaccount),
      });
    }

    if (!isActiveSubaccount(subaccount)) {
      mismatches.push({
        type: "inactive_subaccount_for_active_membership",
        membership: compactMembership(membership),
        subaccount: compactSubaccount(subaccount),
      });
    }

    if (!membershipId) {
      mismatches.push({
        type: "invalid_membership_id",
        membership: compactMembership(membership),
      });
    }
  }

  const activeSelfSubaccountGroups = new Map();
  for (const subaccount of selfVerseSubaccounts.filter(isActiveSubaccount)) {
    const userId = num(subaccount.user_id);
    const verseId = num(subaccount.verse_id);
    if (userId == null || verseId == null) continue;
    const key = `${userId}:${verseId}`;
    if (!activeSelfSubaccountGroups.has(key)) activeSelfSubaccountGroups.set(key, []);
    activeSelfSubaccountGroups.get(key).push(subaccount);
  }
  for (const [key, rows] of activeSelfSubaccountGroups.entries()) {
    if (rows.length <= 1) continue;
    const [userId, verseId] = key.split(":").map(Number);
    mismatches.push({
      type: "duplicate_active_subaccounts_for_user_verse",
      user_id: userId,
      verse_id: verseId,
      subaccounts: rows.map(compactSubaccount),
    });
  }

  const activeMembershipGroups = new Map();
  for (const membership of activeMemberships) {
    const userId = num(membership.user_id);
    const verseId = num(membership.verse_id);
    if (userId == null || verseId == null) continue;
    const key = `${userId}:${verseId}`;
    if (!activeMembershipGroups.has(key)) activeMembershipGroups.set(key, []);
    activeMembershipGroups.get(key).push(membership);
  }
  for (const [key, rows] of activeMembershipGroups.entries()) {
    if (rows.length <= 1) continue;
    const [userId, verseId] = key.split(":").map(Number);
    mismatches.push({
      type: "duplicate_active_memberships_for_user_verse",
      user_id: userId,
      verse_id: verseId,
      memberships: rows.map(compactMembership),
    });
  }

  return {
    ok: mismatches.length === 0,
    checkedActiveMemberships: activeMemberships.length,
    mismatches,
    mismatchCounts: sortObject(groupCount(mismatches, (m) => m.type)),
  };
}

function buildFixtureCandidates({ activeSelfVerses, classifications }) {
  const byVerseId = new Map(classifications.map((row) => [Number(row.verse_id), row]));
  const ownerCounts = groupCount(activeSelfVerses, (v) => v.owner_user_id == null ? null : String(v.owner_user_id));
  const ownerPhaseSlugCounts = {};
  for (const verse of activeSelfVerses) {
    if (/^phase\d+[-_]/i.test(str(verse.slug))) {
      increment(ownerPhaseSlugCounts, str(verse.owner_user_id));
    }
  }
  const createdMinuteCounts = groupCount(activeSelfVerses, (v) => {
    const created = str(v.created_at);
    return created ? created.slice(0, 16) : null;
  });

  return activeSelfVerses
    .map((verse) => {
      const builderConfig = safeObject(verse.builder_config);
      const classification = byVerseId.get(Number(verse.verse_id));
      const reasons = [];
      const ownerKey = str(verse.owner_user_id);
      const ownerCount = ownerCounts[ownerKey] || 0;
      const createdMinute = str(verse.created_at).slice(0, 16);

      if (/^phase\d+[-_]/i.test(str(verse.slug))) reasons.push("slug matches phaseN-* test pattern");
      if (/^(test|fixture|qa|dev)[-_]/i.test(str(verse.slug))) reasons.push("slug matches test/fixture/dev pattern");
      if (!builderConfig.archetype) reasons.push("builder_config.archetype is missing/null");
      if (classification?.classification?.includes("base_template_only")) reasons.push("recipe-less base-template self-verse");
      if (ownerCount >= 5) reasons.push(`owner_user_id ${ownerKey} owns ${ownerCount} active self-verses`);
      if ((ownerPhaseSlugCounts[ownerKey] || 0) > 0) reasons.push(`owner_user_id ${ownerKey} owns phase-pattern self-verses`);
      if (createdMinute && (createdMinuteCounts[createdMinute] || 0) >= 3) {
        reasons.push(`created_at cluster ${createdMinute} has ${createdMinuteCounts[createdMinute]} active self-verses`);
      }

      const strongSignal = reasons.some((reason) => reason.includes("slug matches"));
      const fixtureCandidate = strongSignal || reasons.length >= 3;
      let recommendedAction = "keep";
      if (fixtureCandidate && strongSignal) recommendedAction = "archive_candidate";
      else if (fixtureCandidate) recommendedAction = "needs_owner_review";

      return {
        verse_id: Number(verse.verse_id),
        slug: verse.slug || null,
        owner_user_id: verse.owner_user_id == null ? null : Number(verse.owner_user_id),
        created_at: verse.created_at || null,
        fixture_candidate: fixtureCandidate,
        reason: reasons,
        recommended_action: recommendedAction,
      };
    })
    .filter((row) => row.fixture_candidate);
}

async function main() {
  const { supabase } = await import("../../backend-logic/shared/db.js");
  const apply = process.argv.includes("--apply");
  const checkedAt = new Date().toISOString();
  const warnings = [];

  const verses = await selectAll(
    supabase,
    "verses",
    "*",
    (q) => q.order("verse_id", { ascending: true })
  );

  let recipeInstances = [];
  try {
    recipeInstances = await selectAll(
      supabase,
      "verse_recipe_instances",
      "*",
      (q) => q.order("id", { ascending: true })
    );
  } catch (error) {
    warnings.push(`verse_recipe_instances could not be read: ${error.message || error}`);
  }

  const activeVerses = verses.filter((v) => isActiveStatus(v.status));
  const activeSelfVerses = activeVerses.filter((v) => !bool(v.is_predefined));
  const activeRecipeInstances = recipeInstances.filter((row) => isActiveStatus(row.status));
  const activeRecipeByVerse = new Map();
  for (const instance of activeRecipeInstances) {
    const verseId = Number(instance.verse_id);
    if (!activeRecipeByVerse.has(verseId)) activeRecipeByVerse.set(verseId, instance);
  }

  const byTemplateKey = {};
  const byArchetype = {};
  const byBuilderRecipe = {};
  const byManifestRecipe = {};
  for (const verse of activeSelfVerses) {
    const builderConfig = safeObject(verse.builder_config);
    const manifest = safeObject(safeObject(verse.compiled_payload).manifest);
    const runtime = safeObject(manifest.runtime);
    increment(byTemplateKey, verse.template_key);
    increment(byArchetype, builderConfig.archetype || runtime.archetype || "(missing)");
    increment(byBuilderRecipe, builderConfig.recipe || "(none)");
    increment(byManifestRecipe, safeObject(manifest.recipe).key || "(none)");
  }

  const recipeCounts = groupCount(recipeInstances, (row) => `${row.status || "unknown"}:${row.recipe_key || "(none)"}`);
  const recipeInstanceCounts = {
    total: recipeInstances.length,
    active: activeRecipeInstances.length,
    byStatusAndRecipe: sortObject(recipeCounts),
    rows: recipeInstances.map((row) => ({
      id: row.id == null ? null : String(row.id),
      verse_id: Number(row.verse_id),
      archetype_key: row.archetype_key || null,
      recipe_key: row.recipe_key || null,
      mode: row.mode_key || null,
      variant: row.variant_key || null,
      starter: row.starter_key || null,
      status: row.status || null,
      created_at: row.created_at || null,
    })),
  };

  const expectedRecipeKeys = new Set(["channel_hub", "hearth", "open_hours", "reader"]);
  const unexpectedRecipes = [...new Set(recipeInstances.map((row) => row.recipe_key).filter((key) => key && !expectedRecipeKeys.has(key)))];
  if (unexpectedRecipes.length > 0) {
    warnings.push(`unexpected recipe instance keys found: ${unexpectedRecipes.join(", ")}`);
  }

  const verseClassifications = activeVerses.map((verse) => (
    classifyVerse({ verse, activeRecipeByVerse, warnings })
  ));

  const activeSelfVerseIds = new Set(activeSelfVerses.map((v) => Number(v.verse_id)));

  const allActiveMemberships = await selectAll(
    supabase,
    "verse_memberships",
    "*",
    (q) => q.eq("status", "active").order("id", { ascending: true })
  );
  const activeMemberships = allActiveMemberships.filter((row) => activeSelfVerseIds.has(Number(row.verse_id)));
  const membershipSubaccountIds = activeMemberships.map((row) => row.subaccount_id).filter((id) => id != null);
  const membershipSubaccounts = await selectByIds(
    supabase,
    "verse_sub_accounts",
    "*",
    membershipSubaccountIds
  );
  const subaccountsById = new Map(membershipSubaccounts.map((row) => [Number(row.id), row]));

  const selfVerseSubaccounts = await selectAll(
    supabase,
    "verse_sub_accounts",
    "*",
    (q) => q.not("verse_id", "is", null).order("id", { ascending: true })
  );

  const identityInvariant = buildInvariant({
    activeMemberships,
    subaccountsById,
    selfVerseSubaccounts,
  });
  if (!identityInvariant.ok) {
    warnings.push(`identity invariant failed with ${identityInvariant.mismatches.length} mismatch record(s)`);
  }

  const repair = {
    mode: apply ? "apply" : "dry-run",
    requested: identityInvariant.mismatches.length,
    attempted: 0,
    repaired: 0,
    failed: [],
  };
  if (apply && identityInvariant.mismatches.length > 0) {
    const repairCoordinates = new Map();
    for (const mismatch of identityInvariant.mismatches) {
      const membership = mismatch.membership || mismatch.memberships?.[0] || null;
      const userId = num(membership?.user_id ?? mismatch.user_id);
      const verseId = num(membership?.verse_id ?? mismatch.verse_id);
      if (userId != null && verseId != null) repairCoordinates.set(`${userId}:${verseId}`, { userId, verseId });
    }
    const versesById = new Map(activeSelfVerses.map((row) => [Number(row.verse_id), row]));
    const userIds = [...new Set([...repairCoordinates.values()].map((row) => row.userId))];
    const users = userIds.length
      ? await selectByIds(supabase, "rora", "id, username, name", userIds)
      : [];
    const usersById = new Map(users.map((row) => [Number(row.id), row]));
    for (const coordinate of repairCoordinates.values()) {
      repair.attempted += 1;
      const verse = versesById.get(coordinate.verseId);
      const user = usersById.get(coordinate.userId);
      if (!verse || !user) {
        repair.failed.push({ ...coordinate, reason: "canonical verse or user row is unavailable" });
        continue;
      }
      const membership = activeMemberships.find((row) => Number(row.user_id) === coordinate.userId && Number(row.verse_id) === coordinate.verseId);
      const profiledata = {
        username: String(user.username || `user-${user.id}`),
        displayName: String(user.name || user.username || `user-${user.id}`),
        name: String(user.name || user.username || `user-${user.id}`),
        pfp: null,
        banner: null,
        bio: null,
      };
      const { error } = await supabase.rpc("ensure_self_verse_identity_v1", {
        p_user_id: coordinate.userId,
        p_verse_id: coordinate.verseId,
        p_verse_type: verse.template_key,
        p_profiledata: profiledata,
        p_acc_settings: {},
        p_role: membership?.role || "member",
      });
      if (error) repair.failed.push({ ...coordinate, reason: error.message || String(error) });
      else repair.repaired += 1;
    }
  }

  const activeSelfVerseSubaccounts = selfVerseSubaccounts
    .filter((row) => activeSelfVerseIds.has(Number(row.verse_id)))
    .filter(isActiveSubaccount)
    .map((row) => ({
      subaccount_id: Number(row.id),
      user_id: Number(row.user_id),
      verse_id: Number(row.verse_id),
      versetype: row.versetype || null,
      active: true,
      status: "active",
    }));

  const fixtureCandidates = buildFixtureCandidates({ activeSelfVerses, classifications: verseClassifications });

  const summary = {
    checkedAt,
    environment: detectEnvironment(),
    verseCounts: {
      total: verses.length,
      active: activeVerses.length,
      predefined: verses.filter((v) => bool(v.is_predefined)).length,
      selfVerse: verses.filter((v) => !bool(v.is_predefined)).length,
      activeSelfVerse: activeSelfVerses.length,
      activeSelfVerseByTemplateKey: sortObject(byTemplateKey),
      activeSelfVerseByArchetype: sortObject(byArchetype),
      activeSelfVerseByBuilderRecipe: sortObject(byBuilderRecipe),
      activeSelfVerseByManifestRecipe: sortObject(byManifestRecipe),
      activeSelfVerseBaseTemplateOnly: verseClassifications.filter((row) => row.classification.includes("base_template_only")).length,
    },
    recipeInstanceCounts,
    verseClassifications,
    identityInvariant,
    repair,
    selfVerseSubaccountKeyCheck: {
      count: activeSelfVerseSubaccounts.length,
      rows: activeSelfVerseSubaccounts,
      versetypeCounts: sortObject(groupCount(activeSelfVerseSubaccounts, (row) => row.versetype || "(none)")),
    },
    fixtureCandidates,
    warnings: [...new Set(warnings)],
  };

  writeOut("Self-Verse Identity Invariant Probe");
  writeOut(`Checked at: ${summary.checkedAt}`);
  writeOut(`Environment: ${summary.environment}`);
  writeOut("");
  writeOut("Verse counts:");
  writeOut(`  total=${summary.verseCounts.total}`);
  writeOut(`  active=${summary.verseCounts.active}`);
  writeOut(`  predefined=${summary.verseCounts.predefined}`);
  writeOut(`  selfVerse=${summary.verseCounts.selfVerse}`);
  writeOut(`  activeSelfVerse=${summary.verseCounts.activeSelfVerse}`);
  writeOut(`  activeSelfVerseByTemplateKey=${JSON.stringify(summary.verseCounts.activeSelfVerseByTemplateKey)}`);
  writeOut(`  activeSelfVerseByBuilderRecipe=${JSON.stringify(summary.verseCounts.activeSelfVerseByBuilderRecipe)}`);
  writeOut(`  activeSelfVerseByManifestRecipe=${JSON.stringify(summary.verseCounts.activeSelfVerseByManifestRecipe)}`);
  writeOut("");
  writeOut("Recipe instances:");
  writeOut(`  total=${summary.recipeInstanceCounts.total}`);
  writeOut(`  active=${summary.recipeInstanceCounts.active}`);
  writeOut(`  byStatusAndRecipe=${JSON.stringify(summary.recipeInstanceCounts.byStatusAndRecipe)}`);
  writeOut("");
  writeOut("Identity invariant:");
  writeOut(`  ok=${summary.identityInvariant.ok}`);
  writeOut(`  checkedActiveMemberships=${summary.identityInvariant.checkedActiveMemberships}`);
  writeOut(`  mismatchCount=${summary.identityInvariant.mismatches.length}`);
  writeOut(`  mismatchCounts=${JSON.stringify(summary.identityInvariant.mismatchCounts)}`);
  writeOut(`  repairMode=${summary.repair.mode}`);
  writeOut(`  repairAttempted=${summary.repair.attempted}`);
  writeOut(`  repairSucceeded=${summary.repair.repaired}`);
  writeOut("");
  writeOut("Self-verse subaccount versetype:");
  writeOut(`  activeRows=${summary.selfVerseSubaccountKeyCheck.count}`);
  writeOut(`  versetypeCounts=${JSON.stringify(summary.selfVerseSubaccountKeyCheck.versetypeCounts)}`);
  writeOut("");
  writeOut("Fixture candidates:");
  writeOut(`  count=${summary.fixtureCandidates.length}`);
  for (const candidate of summary.fixtureCandidates) {
    writeOut(`  - verse#${candidate.verse_id} ${candidate.slug || "(no slug)"}: ${candidate.reason.join("; ")} -> ${candidate.recommended_action}`);
  }
  if (summary.warnings.length) {
    writeOut("");
    writeOut("Warnings:");
    for (const warning of summary.warnings) writeOut(`  - ${warning}`);
  }
  writeOut("");
  writeOut("JSON_SUMMARY_START");
  writeOut(JSON.stringify(summary, null, 2));
  writeOut("JSON_SUMMARY_END");
}

main().catch((error) => {
  writeErr(`selfVerseIdentityInvariantProbe failed: ${error?.stack || error?.message || error}`);
  process.exit(1);
});
