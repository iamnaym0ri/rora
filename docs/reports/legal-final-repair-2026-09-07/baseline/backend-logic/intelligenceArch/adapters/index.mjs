// Intelligence Core — the adapter registry and the uniform interface.
//
// An adapter is the ONLY place a provider SDK may be imported. That is enforced
// by `tests/intelligenceIsolation.mjs`, which greps for SDK imports outside
// this directory — the same crude-and-effective technique the translation core
// already uses to keep recipe identifiers out of core.
//
// The uniform interface is what makes provider #3 a new file rather than an
// edit to nine existing ones. Every adapter must expose exactly this, and the
// isolation suite asserts it for every registered adapter rather than trusting
// the convention.

import { providerEntry, listProviders } from "../registry/providers.mjs";

/** The interface every adapter must expose. Asserted, not assumed. */
export const ADAPTER_INTERFACE = Object.freeze({
  values: Object.freeze(["id", "label"]),
  functions: Object.freeze(["configured", "invoke", "describeRetryPolicy"]),
});

const loaded = new Map();

export async function adapterFor(providerId) {
  if (loaded.has(providerId)) return loaded.get(providerId);
  const entry = providerEntry(providerId);
  if (!entry) return null;
  let module;
  try {
    module = await entry.adapter();
  } catch {
    // An adapter whose SDK is not installed is ABSENT, not broken. OpenAI is
    // registered as an identity before its dependency exists, so that routing
    // policy can be written and validated ahead of the adapter landing.
    loaded.set(providerId, null);
    return null;
  }
  const adapter = module?.default || module?.adapter || null;
  loaded.set(providerId, adapter);
  return adapter;
}

/** Adapters that are actually loadable in this deployment. */
export async function loadableAdapters() {
  const out = [];
  for (const provider of listProviders()) {
    const adapter = await adapterFor(provider.id);
    if (adapter) out.push(adapter);
  }
  return out;
}

export function assertAdapterShape(adapter) {
  const missing = [];
  for (const key of ADAPTER_INTERFACE.values) {
    if (!adapter?.[key]) missing.push(key);
  }
  for (const key of ADAPTER_INTERFACE.functions) {
    if (typeof adapter?.[key] !== "function") missing.push(`${key}()`);
  }
  return missing;
}
