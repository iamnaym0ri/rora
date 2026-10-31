import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { recoveryReady, recoveryStore } from '../platform/browserRecovery.js';
import { nativeSessionBoundary as boundary } from '../platform/sessionBoundary.js';
import { heldTextDisposition, readHeldOperation } from '../platform/heldText.js';
import useHeldText from '../platform/useHeldText.js';
import { textScreeningOutcome } from '../platform/textScreeningOutcome.js';
import { SETTINGS_OPERATION, settingsReviewScope, settingsRecoveryKey, settingsPatch, settingsKeptPatch,
  settingsHeldReceipt, settingsHeldItems, canonicalSettings, cloneSettings, mergeSettingsPatch } from './settingsReview.js';

const UNKNOWN = 'This settings change could not be confirmed. Your draft is kept. Check status before saving again.';
const identity = value => value;
export default function useVerseSettingsReview({ accountId, verseId, verseType, normalize = identity, onApplied }) {
  const scope = useMemo(() => settingsReviewScope(verseId, verseType), [verseId, verseType]);
  const key = settingsRecoveryKey(scope), identityKey = JSON.stringify([accountId, scope]);
  const draftKey = key.replace('mutation:', 'draft:');
  const [state, setState] = useState({ identityKey, settings: {}, draft: {}, loading: true, busy: false, error: '', saveError: '', pending: null, sections: null });
  const latest = useRef({}); latest.current = { identityKey, state, normalize, onApplied };
  const flight = useRef(null), epoch = useRef(0), active = useRef(true);
  const owns = () => active.current && latest.current.identityKey === identityKey && accountId != null && String(boundary.account()) === String(accountId);
  const patchState = patch => setState(prev => ({ ...prev, ...patch }));
  const begin = () => {
    if (!owns() || flight.current) return null;
    const abort = new AbortController(), generation = boundary.capture(), version = epoch.current;
    flight.current = abort;
    return { signal: abort.signal, current: () => flight.current === abort && epoch.current === version && owns() && boundary.current(generation) };
  };
  const read = async run => canonicalSettings(await axios.get('/verses/settings', { params: { verseId, verseType }, signal: run.signal }));
  const apply = (data, { initial = false, kept = null, saved = false } = {}) => {
    const settings = latest.current.normalize(data.settings);
    setState(prev => ({ ...prev, settings, sections: data.declaration?.sections || null,
      ...(initial || saved ? { draft: kept ? mergeSettingsPatch(settings, kept.patch) : cloneSettings(settings) } : {}) }));
    if (!initial) latest.current.onApplied?.(data);
  };
  const load = useCallback(async () => {
    const run = begin(); if (!run) return;
    patchState({ loading: true, error: '' });
    try {
      await recoveryReady; if (!run.current()) return;
      const data = await read(run); if (!run.current()) return;
      const pending = recoveryStore.get(accountId, key);
      apply(data, { initial: true, kept: pending || recoveryStore.get(accountId, draftKey) });
      patchState({ pending, saveError: pending ? UNKNOWN : '' });
    } catch { if (run.current()) patchState({ error: 'Could not load settings. Your saved changes are kept.' }); }
    finally { if (run.current()) { flight.current = null; patchState({ loading: false }); } }
  // Callbacks always use latest; the identity owns this request.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identityKey]);
  useEffect(() => {
    active.current = true;
    const retire = () => { epoch.current++; flight.current?.abort(); flight.current = null; };
    const reset = () => { retire(); setState({ identityKey, settings: {}, draft: {}, loading: true, busy: false, error: '', saveError: '', pending: null, sections: null }); };
    reset(); const release = boundary.onReset(reset); void load();
    return () => { active.current = false; release(); retire(); };
  }, [identityKey, load]);
  const refreshCanonical = useCallback(async () => {
    const run = begin(); if (!run) return;
    try { const data = await read(run); if (run.current()) apply(data); }
    catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
    finally { if (run.current()) flight.current = null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identityKey]);
  const review = useHeldText(accountId, scope, !state.loading && !state.error && state.identityKey === identityKey,
    refreshCanonical, 'profile changes', { read: settingsHeldItems });
  const clear = async (run, keepDraft = false) => {
    if (!run.current()) throw Error(UNKNOWN);
    if (keepDraft) {
      const saved = settingsKeptPatch(settingsPatch(latest.current.state.settings, latest.current.state.draft));
      if (!recoveryStore.put(accountId, draftKey, saved, 'draft') || !await recoveryStore.flush() || !run.current()) throw Error(UNKNOWN);
    } else if (!await recoveryStore.removeAndFlush(accountId, draftKey) || !run.current()) throw Error(UNKNOWN);
    if (!run.current() || !await recoveryStore.removeAndFlush(accountId, key) || !run.current()) throw Error(UNKNOWN);
    patchState({ pending: null });
  };
  const recover = async (kept, run) => {
    let item;
    try { item = await readHeldOperation(axios, kept.operation, scope, { signal: run.signal }); }
    catch {
      if (run.current()) { const data = await read(run); if (run.current()) apply(data); }
      throw Error(UNKNOWN); // Equal text or a missing hold cannot prove a normal write's outcome.
    }
    if (!run.current()) return;
    if (item.state === 'held') {
      // Preserve exact field receipt even when the original ACK was lost.
      const held = settingsHeldItems({ ok: true, items: [item] }, scope)[0];
      if (!held || held.heldFields.length !== kept.fields.length || kept.fields.some(field => !held.heldFields.includes(field))) throw Error(UNKNOWN);
      review.accept(held); patchState({ saveError: held.deliveryUnconfirmed ? UNKNOWN : '' }); return;
    }
    const data = await read(run); if (!run.current()) return;
    apply(data);
    const outcome = heldTextDisposition(item);
    if (outcome === 'unknown') { patchState({ saveError: UNKNOWN }); return; }
    await clear(run, true);
    if (run.current()) patchState({ saveError: outcome === 'sent'
      ? 'The saved settings were refreshed. Your draft is kept; compare it before saving again.'
      : "This settings change wasn't saved. Your draft is kept; edit it before saving again." });
  };
  const check = async () => {
    const run = begin(); if (!run) return;
    patchState({ busy: true, saveError: '' });
    try {
      const kept = recoveryStore.get(accountId, key);
      if (kept) await recover(kept, run);
      else { const data = await read(run); if (run.current()) apply(data); }
    } catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
    finally { if (run.current()) { flight.current = null; patchState({ busy: false }); void review.refresh(); } }
  };
  const locked = state.loading || state.busy || Boolean(state.error || state.pending || review.loading || review.error || review.items.length);
  const save = async () => {
    if (locked) return;
    const patch = settingsPatch(state.settings, state.draft); if (!Object.keys(patch).length) return;
    const run = begin(); if (!run) return;
    patchState({ busy: true, saveError: '' });
    let dispatched = false, kept;
    try {
      await recoveryReady; if (!run.current()) return;
      if (recoveryStore.get(accountId, key)) throw Error(UNKNOWN);
      kept = { v: 1, operation: { scope: SETTINGS_OPERATION, id: crypto.randomUUID() }, ...settingsKeptPatch(patch),
        fields: Object.keys(patch.profile || {}).map(field => `patch.profile.${field}`) };
      if (!recoveryStore.put(accountId, key, kept, 'mutation')) throw Error(UNKNOWN);
      patchState({ pending: kept });
      if (!await recoveryStore.flush()) throw Error(UNKNOWN);
      if (!run.current()) return;
      dispatched = true;
      const response = await axios.patch('/verses/settings', { verseType, verseId, patch },
        { headers: { 'Idempotency-Key': kept.operation.id }, signal: run.signal });
      if (!run.current()) return;
      const held = settingsHeldReceipt(response, scope, patch, kept.operation);
      if (held) { review.accept(held); patchState({ saveError: held.deliveryUnconfirmed ? UNKNOWN : '' }); return; }
      const data = canonicalSettings(response);
      await clear(run); if (run.current()) apply(data, { saved: true });
    } catch (error) {
      if (!run.current()) return;
      const refusal = textScreeningOutcome(error);
      if (dispatched && refusal && !error?.response?.data?.heldId) {
        try { await clear(run, true); if (run.current()) patchState({ saveError: refusal.message }); }
        catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
      } else if (dispatched) {
        try { await recover(kept, run); } catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
      } else patchState({ saveError: 'Your changes could not be saved on this device. Copy them before leaving.' });
    } finally { if (run.current()) { flight.current = null; patchState({ busy: false }); } }
  };
  const setValue = (path, value) => {
    if (!owns() || locked || flight.current || latest.current.state.pending || latest.current.state.busy) return;
    const patch = {}; let cursor = patch; const parts = path.split('.');
    for (const part of parts.slice(0, -1)) cursor = cursor[part] = {};
    cursor[parts.at(-1)] = value;
    setState(prev => ({ ...prev, draft: mergeSettingsPatch(prev.draft, patch) }));
  };
  const discard = async () => {
    const run = !locked && begin(); if (!run) return false;
    patchState({ busy: true });
    try {
      if (!await recoveryStore.removeAndFlush(accountId, draftKey)) throw Error(UNKNOWN);
      if (run.current()) { patchState({ draft: cloneSettings(state.settings), saveError: '' }); return true; }
      return false;
    } catch { if (run.current()) patchState({ saveError: 'The saved draft could not be discarded. It is kept.' }); return false; }
    finally { if (run.current()) { flight.current = null; patchState({ busy: false }); } }
  };
  const reset = async () => {
    if (locked) return;
    const run = begin(); if (!run) return;
    patchState({ busy: true, saveError: '' });
    try {
      const data = canonicalSettings(await axios.post('/verses/settings/reset', { verseType, verseId }, { signal: run.signal }));
      await clear(run);
      if (run.current()) apply(data, { saved: true });
    } catch { if (run.current()) patchState({ saveError: 'Reset could not be confirmed. Check settings before trying again.' }); }
    finally { if (run.current()) { flight.current = null; patchState({ busy: false }); } }
  };
  const visible = owns() && state.identityKey === identityKey;
  return { ...(visible ? state : { settings: {}, draft: {}, loading: true, busy: false, error: '', saveError: '', pending: null, sections: null }),
    dirtyCount: visible ? Object.keys(settingsPatch(state.settings, state.draft)).length : 0, locked: !visible || locked,
    review, load, save, check, setValue, discard, reset };
}
