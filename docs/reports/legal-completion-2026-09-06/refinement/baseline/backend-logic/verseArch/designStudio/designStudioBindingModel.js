import { supabase } from "../../shared/db.js";

function firstRow(data) {
  return Array.isArray(data) ? data[0] || null : data || null;
}

export function makeDesignStudioBindingModel(client = supabase) {
  async function readVerseOwnership(verseId) {
    const { data, error } = await client
      .from("verses")
      .select("verse_id, slug, owner_user_id, is_predefined, status")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function readActiveRecipeInstances(verseId) {
    const { data, error } = await client
      .from("verse_recipe_instances")
      .select("id, verse_id, archetype_key, recipe_key, recipe_version, status, runtime_flags")
      .eq("verse_id", verseId)
      .eq("status", "active")
      .limit(2);
    if (error) throw error;
    return Array.isArray(data) ? data : [];
  }

  async function readCanonicalConfig(verseId) {
    const { data, error } = await client
      .from("verse_configs")
      .select("verse_id, config_authority, config_revision, config")
      .eq("verse_id", verseId)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function applyBindingLifecycle(params) {
    const { data, error } = await client.rpc("apply_design_studio_binding_lifecycle", {
      p_verse_id: params.verseId,
      p_recipe_instance_id: params.recipeInstanceId,
      p_operator_id: params.operatorId,
      p_action: params.action,
      p_expected_contract_hash: params.expectedContractHash ?? null,
      p_next_binding: params.nextBinding ?? null,
      p_certification_ref: params.certificationRef ?? null,
      p_release_ref: params.releaseRef ?? null,
      p_reason: params.reason ?? null,
    });
    if (error) throw error;
    return firstRow(data);
  }

  return Object.freeze({
    readVerseOwnership,
    readActiveRecipeInstances,
    readCanonicalConfig,
    applyBindingLifecycle,
  });
}

export const designStudioBindingModel = makeDesignStudioBindingModel();
