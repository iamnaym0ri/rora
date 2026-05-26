'use strict';

// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (authoring engine partner)
// Policy: Validates compiled_payload structure; partner of compiler.cjs.
//   Phase 5 added manifest validation: a self-verse compiled_payload must
//   carry a structured `manifest` block declaring kind, family, verseType,
//   identity, runtime preferences, capabilities, surfaces, and a behaviors
//   slot. Phase 6 lifts the "behaviors must be empty" rule and delegates
//   per-entry validation to the behavior registry in behaviorContract.cjs.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-5/PHASE_5_MANIFEST_CONTRACT_DECISION.md
//      docs/self-verse-rebuild/phase-6/PHASE_6_BEHAVIOR_CONTRACT_DECISION.md

const {
  BLOCK_ALLOWLIST,
  FEED_CONTENT_FAMILIES,
  FEED_LAYOUT_FAMILIES,
  FEED_FOCUS_MODES,
  FEED_COMPOSITION_MODES,
  LAYOUT_PRESETS,
  NAVBAR_PRESET_IDS,
} = require('./templates/aesthetic_club.cjs');
const {
  ARCHETYPE_IDS,
  STYLE_PROFILE_IDS,
  DEFAULT_SURFACE_IDS,
} = require('./diversityCatalog.cjs');

const { validateBehaviorsArray } = require('./behaviorContract.cjs');

// PHASE 11UX — `chat_hub` layout (5-region channel hub) and `rail` region
// (chatroom glyph rail) are introduced for the channel_hub recipe. They
// remain self-verse-only via the manifest.runtime.regionPolicy.shape
// gate; predefined Verses keep `three_region` and never request `rail`.
// Channel Hub v2 variant pass — `tabs` (top tabs / channel pills) and
// `footer` (bottom tabs) are accepted regions for the variant route
// shapes private_club, creator_fan_hub, and friend_group respectively.
const VALID_LAYOUTS  = ['grid', 'stack', 'chat', 'chat_hub', 'freeform', 'panel', 'masonry'];
const VALID_REGIONS  = ['topbar', 'rail', 'tabs', 'left', 'center', 'right', 'footer'];

const VALID_MANIFEST_KINDS = ['self-verse', 'predefined'];
const VALID_MANIFEST_PRIVACY = ['invite_only', 'unlisted', 'public'];

function validateCompiledPayload(templateKey, payload) {
  const errors = [];

  // PHASE-10B: payload.id is the renderer dispatch identity. It is either
  // the numeric verse_id (publish / verse-update / post-insert restamp) or
  // the slug (preview / pre-publish). Both shapes are accepted; the slug
  // case is gated by `payload.previewMode === true` so consumers can tell
  // them apart.
  const idIsString = typeof payload.id === 'string' && payload.id.length > 0;
  const idIsNumber = typeof payload.id === 'number' && Number.isFinite(payload.id) && payload.id > 0;
  if (!idIsString && !idIsNumber) errors.push('payload.id missing');
  if (!payload.name || typeof payload.name !== 'string') errors.push('payload.name missing');
  if (!payload.routes || typeof payload.routes !== 'object') errors.push('payload.routes missing');
  if (errors.length) return { valid: false, errors };

  // PHASE-5: manifest is required for self-verse compiled output. Predefined
  // rows that pre-date Phase 5 may carry no manifest; the validator only
  // runs on compiler output, so the requirement here is that compiler
  // output ALWAYS carries a manifest.
  const manifestErrors = validateManifest(payload.manifest, payload);
  if (manifestErrors.length) return { valid: false, errors: manifestErrors };

  if (Object.keys(payload.routes).length === 0) {
    return { valid: false, errors: ['payload.routes is empty'] };
  }

  // V2 — chatRooms is optional but, if present, must be a well-formed array
  if (payload.chatRooms !== undefined) {
    if (!Array.isArray(payload.chatRooms)) {
      errors.push('payload.chatRooms must be an array');
    } else {
      for (let i = 0; i < payload.chatRooms.length; i += 1) {
        const r = payload.chatRooms[i];
        if (!r || typeof r !== 'object' || typeof r.name !== 'string' || !r.name.trim()) {
          errors.push(`payload.chatRooms[${i}] invalid`);
        }
      }
    }
  }

  const strippedRoutes = {};

  for (const [routeKey, route] of Object.entries(payload.routes)) {
    if (!route.layout || !VALID_LAYOUTS.includes(route.layout.type)) {
      errors.push(`${routeKey}.layout.type invalid`);
    }
    if (!route.regions || typeof route.regions !== 'object') {
      errors.push(`${routeKey}.regions missing`);
    } else {
      const regionKeys = Object.keys(route.regions);
      if (regionKeys.length === 0) {
        errors.push(`${routeKey}.regions is empty`);
      }
      for (const regionKey of regionKeys) {
        if (!VALID_REGIONS.includes(regionKey)) {
          errors.push(`${routeKey}.regions.${regionKey} invalid`);
        }
      }
    }
    if (!Array.isArray(route.features)) {
      errors.push(`${routeKey}.features must be an array`);
      continue;
    }

    const declaredRegions = route.regions ? Object.keys(route.regions) : [];

    const strippedFeatures = [];
    for (const feature of route.features) {
      if (typeof feature.type !== 'string') {
        errors.push(`${routeKey}: feature missing type`); continue;
      }
      if (!BLOCK_ALLOWLIST[feature.type]) {
        errors.push(`${routeKey}: block type '${feature.type}' not in allowlist`); continue;
      }
      if (typeof feature.order !== 'number') {
        errors.push(`${routeKey}.${feature.type}: order must be a number`);
      }
      if (!VALID_REGIONS.includes(feature.region)) {
        errors.push(`${routeKey}.${feature.type}: region invalid`);
      } else if (declaredRegions.length && !declaredRegions.includes(feature.region)) {
        // V2 — features must live in a declared region; this catches a feature that
        // was emitted into 'left' under the one_region preset, etc.
        errors.push(`${routeKey}.${feature.type}: region '${feature.region}' not declared in route.regions`);
      }
      if (!feature.props || typeof feature.props !== 'object') {
        errors.push(`${routeKey}.${feature.type}: props missing`);
      }
      strippedFeatures.push(feature);
    }

    strippedRoutes[routeKey] = { ...route, features: strippedFeatures };
  }

  if (errors.length) return { valid: false, errors };

  return { valid: true, payload: { ...payload, routes: strippedRoutes } };
}

// ──────────────────────────────────────────────────────────────────────────
// PHASE-5: Manifest validation
// ──────────────────────────────────────────────────────────────────────────

function validateManifest(manifest, payload) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object') {
    errors.push('payload.manifest missing');
    return errors;
  }

  if (manifest.manifestVersion !== '1') {
    errors.push('manifest.manifestVersion must be "1"');
  }
  if (!VALID_MANIFEST_KINDS.includes(manifest.kind)) {
    errors.push(`manifest.kind must be one of ${VALID_MANIFEST_KINDS.join(', ')}`);
  }
  if (manifest.kind === 'self-verse') {
    if (!manifest.family || typeof manifest.family !== 'string') {
      errors.push('manifest.family required for self-verse');
    }
  }
  if (!manifest.verseType || typeof manifest.verseType !== 'string') {
    errors.push('manifest.verseType missing');
  }

  const id = manifest.identity;
  if (!id || typeof id !== 'object') {
    errors.push('manifest.identity missing');
  } else {
    if (!id.slug || typeof id.slug !== 'string' || !/^[a-z0-9-]+$/.test(id.slug)) {
      errors.push('manifest.identity.slug invalid');
    }
    if (!id.name || typeof id.name !== 'string') {
      errors.push('manifest.identity.name missing');
    }
    if (id.tone !== undefined && id.tone !== null && typeof id.tone !== 'string') {
      errors.push('manifest.identity.tone must be a string when present');
    }
  }

  if (manifest.privacy !== undefined && manifest.privacy !== null) {
    if (!VALID_MANIFEST_PRIVACY.includes(manifest.privacy)) {
      errors.push(`manifest.privacy must be one of ${VALID_MANIFEST_PRIVACY.join(', ')}`);
    }
  }

  const rt = manifest.runtime;
  if (!rt || typeof rt !== 'object') {
    errors.push('manifest.runtime missing');
  } else {
    if (rt.feedFamily && !FEED_CONTENT_FAMILIES.includes(rt.feedFamily)) {
      errors.push(`manifest.runtime.feedFamily must be one of ${FEED_CONTENT_FAMILIES.join(', ')}`);
    }
    if (rt.feedLayoutFamily && !FEED_LAYOUT_FAMILIES.includes(rt.feedLayoutFamily)) {
      errors.push(`manifest.runtime.feedLayoutFamily must be one of ${FEED_LAYOUT_FAMILIES.join(', ')}`);
    }
    if (rt.feedFocusMode && !FEED_FOCUS_MODES.includes(rt.feedFocusMode)) {
      errors.push(`manifest.runtime.feedFocusMode must be one of ${FEED_FOCUS_MODES.join(', ')}`);
    }
    if (rt.feedCompositionMode != null && !FEED_COMPOSITION_MODES.includes(rt.feedCompositionMode)) {
      errors.push(`manifest.runtime.feedCompositionMode must be one of ${FEED_COMPOSITION_MODES.join(', ')} or null`);
    }
    if (rt.layoutPreset && !LAYOUT_PRESETS.includes(rt.layoutPreset)) {
      errors.push(`manifest.runtime.layoutPreset must be one of ${LAYOUT_PRESETS.join(', ')}`);
    }
    if (rt.archetype && !ARCHETYPE_IDS.includes(rt.archetype)) {
      errors.push(`manifest.runtime.archetype must be one of ${ARCHETYPE_IDS.join(', ')}`);
    }
    if (rt.styleProfile && !STYLE_PROFILE_IDS.includes(rt.styleProfile)) {
      errors.push(`manifest.runtime.styleProfile must be one of ${STYLE_PROFILE_IDS.join(', ')}`);
    }
    if (rt.defaultSurface && !DEFAULT_SURFACE_IDS.includes(rt.defaultSurface)) {
      errors.push(`manifest.runtime.defaultSurface must be one of ${DEFAULT_SURFACE_IDS.join(', ')}`);
    }
    if (rt.defaultSurface && payload?.routes && !payload.routes[rt.defaultSurface]) {
      errors.push(`manifest.runtime.defaultSurface '${rt.defaultSurface}' must exist in payload.routes`);
    }
    if (rt.navbarPreset != null && !NAVBAR_PRESET_IDS.includes(rt.navbarPreset)) {
      errors.push(`manifest.runtime.navbarPreset must be one of ${NAVBAR_PRESET_IDS.join(', ')}`);
    }
    if (rt.useDrawer !== undefined && typeof rt.useDrawer !== 'boolean') {
      errors.push('manifest.runtime.useDrawer must be boolean');
    }
    // PHASE 10B-A3 Task 2 — explicit block-mode declaration. Self-verse
    // manifests must declare runtime.blockMode === 'self_verse'.
    // Predefined manifests may omit the field or set it to 'predefined'.
    if (manifest.kind === 'self-verse' && rt.blockMode !== 'self_verse') {
      errors.push("manifest.runtime.blockMode must be 'self_verse' for self-verse manifests");
    }
    if (manifest.kind !== 'self-verse'
        && rt.blockMode !== undefined
        && rt.blockMode !== 'predefined'
        && rt.blockMode !== null) {
      errors.push("manifest.runtime.blockMode must be 'predefined' or null for non-self-verse manifests");
    }
    // PHASE 10B-A2 Task 2 — region orchestration policy. Required for
    // self-verse manifests; predefined manifests may omit it. The shape
    // must declare a `shape` slug, a non-empty `regions` array, and the
    // optional acceptance/sharing hints. Each region needs id+role.
    if (manifest.kind === 'self-verse') {
      if (rt.regionPolicy === undefined || rt.regionPolicy === null) {
        errors.push('manifest.runtime.regionPolicy missing for self-verse');
      } else if (typeof rt.regionPolicy !== 'object') {
        errors.push('manifest.runtime.regionPolicy must be an object');
      } else {
        const rp = rt.regionPolicy;
        if (typeof rp.shape !== 'string' || !rp.shape) {
          errors.push('manifest.runtime.regionPolicy.shape must be a non-empty string');
        }
        if (!Array.isArray(rp.regions) || rp.regions.length === 0) {
          errors.push('manifest.runtime.regionPolicy.regions must be a non-empty array');
        } else {
          for (let i = 0; i < rp.regions.length; i += 1) {
            const r = rp.regions[i];
            if (!r || typeof r !== 'object') {
              errors.push(`manifest.runtime.regionPolicy.regions[${i}] must be an object`);
              continue;
            }
            if (typeof r.id !== 'string' || !r.id) {
              errors.push(`manifest.runtime.regionPolicy.regions[${i}].id must be a non-empty string`);
            }
            if (typeof r.role !== 'string' || !r.role) {
              errors.push(`manifest.runtime.regionPolicy.regions[${i}].role must be a non-empty string`);
            }
          }
        }
        if (rp.acceptedBlockRoles !== undefined && !Array.isArray(rp.acceptedBlockRoles)) {
          errors.push('manifest.runtime.regionPolicy.acceptedBlockRoles must be an array');
        }
        if (rp.sharedDataHints !== undefined && !Array.isArray(rp.sharedDataHints)) {
          errors.push('manifest.runtime.regionPolicy.sharedDataHints must be an array');
        }
      }
    }
  }

  const caps = manifest.capabilities;
  if (!caps || typeof caps !== 'object') {
    errors.push('manifest.capabilities missing');
  } else {
    for (const key of Object.keys(caps)) {
      if (typeof caps[key] !== 'boolean') {
        errors.push(`manifest.capabilities.${key} must be boolean`);
      }
    }
  }

  if (!Array.isArray(manifest.surfaces)) {
    errors.push('manifest.surfaces must be an array');
  } else {
    for (const s of manifest.surfaces) {
      if (typeof s !== 'string' || !s) {
        errors.push('manifest.surfaces entries must be non-empty strings');
        break;
      }
    }
    // surfaces should agree with payload.routes keys
    if (payload && payload.routes && typeof payload.routes === 'object') {
      const declared = new Set(manifest.surfaces);
      for (const routeKey of Object.keys(payload.routes)) {
        if (!declared.has(routeKey)) {
          errors.push(`manifest.surfaces missing route '${routeKey}'`);
        }
      }
    }
  }

  // PHASE-6: behaviors are now declared, not reserved. Each entry is
  // validated through the behavior registry. Unknown ids, kind mismatches,
  // malformed policies, and duplicate ids are all rejected.
  const behaviorErrors = validateBehaviorsArray(manifest.behaviors);
  for (const e of behaviorErrors) errors.push(e);

  return errors;
}

module.exports = { validateCompiledPayload, validateManifest };
