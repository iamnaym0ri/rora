'use strict';

const { BLOCK_ALLOWLIST } =
  require('./templates/aesthetic_club.cjs');

const VALID_LAYOUTS  = ['grid', 'stack', 'chat', 'freeform', 'panel', 'masonry'];
const VALID_REGIONS  = ['topbar', 'left', 'center', 'right'];

function validateCompiledPayload(templateKey, payload) {
  const errors = [];

  if (!payload.id   || typeof payload.id   !== 'string') errors.push('payload.id missing');
  if (!payload.name || typeof payload.name !== 'string') errors.push('payload.name missing');
  if (!payload.routes || typeof payload.routes !== 'object') errors.push('payload.routes missing');
  if (errors.length) return { valid: false, errors };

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

module.exports = { validateCompiledPayload };
