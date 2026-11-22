import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { recoveryReady, recoveryStore } from '../platform/browserRecovery.js';
import { nativeSessionBoundary as boundary } from '../platform/sessionBoundary.js';
import { heldTextDisposition, readHeldOperation } from '../platform/heldText.js';
import useHeldText from '../platform/useHeldText.js';
import useHeldTextDoorbell from '../components/discussion/useHeldTextDoorbell.js';
import { textScreeningOutcome } from '../platform/textScreeningOutcome.js';
import { SETTINGS_OPERATION, settingsReviewScope, settingsRecoveryKey, settingsPatch, settingsKeptPatch,
  settingsHeldReceipt, settingsHeldItems, canonicalSettings, cloneSettings, mergeSettingsPatch,
  settingsHeldFields, settingsPatchWithoutHeld, settingsSaveRejection } from './settingsReview.js';

const UNKNOWN = 'This settings change could not be confirmed. Your draft is kept. Check status before saving again.';
const identity = value => value;
const NONE = new Set();
// `fieldScoped` (the phone profile editor, release 2.2.17 item 11): a confirmed
// hold locks only the fields it holds instead of the whole form, a definitive
// refusal (taken username, invalid patch) keeps the draft without the
// "could not be confirmed" lock, and the held fields are never resent. Without
// it (desktop settings) the behaviour is unchanged. `save` reports its outcome.
export default function useVerseSettingsReview({ accountId, verseId, verseType, normalize = identity, onApplied, fieldScoped = false }) {
  const scope = useMemo(() => settingsReviewScope(verseId, verseType), [verseId, verseType]);
  const key = settingsRecoveryKey(scope), identityKey = JSON.stringify([accountId, scope]);
  const draftKey = key.replace('mutation:', 'draft:');
  const [state, setState] = useState({ identityKey, settings: {}, draft: {}, loading: true, busy: false, error: '', saveError: '', fieldErrors: {}, pending: null, sections: null });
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
    const reset = () => { retire(); setState({ identityKey, settings: {}, draft: {}, loading: true, busy: false, error: '', saveError: '', fieldErrors: {}, pending: null, sections: null }); };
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
  // Refinement list 03 part 3: held.text.changed rings this held list; its reread falls back to 60 s while the
  // doorbell is live and stays at 30 s while it is not (components/discussion/heldTextReadOptions.js).
  const heldEnabled = !state.loading && !state.error && state.identityKey === identityKey;
  const heldDoorbell = useHeldTextDoorbell(heldEnabled);
  const review = useHeldText(accountId, scope, heldEnabled,
    refreshCanonical, 'profile changes', { read: settingsHeldItems }, heldDoorbell.read);
  heldDoorbell.ref.current = review;
  // Field-scoped mode needs one completed review read before it can say which
  // fields are free; later background re-reads must not lock the form (they
  // used to swallow keystrokes mid-typing).
  const reviewRead = useRef('');
  if (!review.loading && !review.error && !state.loading && !state.error && state.identityKey === identityKey) reviewRead.current = identityKey;
  const heldFields = fieldScoped ? settingsHeldFields(review.items) : NONE;
  const heldOperations = new Set(fieldScoped ? review.items.map(item => item.operation?.id).filter(Boolean) : []);
  const settledHeld = Boolean(fieldScoped && state.pending?.operation?.id && heldOperations.has(state.pending.operation.id));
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
      review.accept(held); patchState({ saveError: held.deliveryUnconfirmed ? UNKNOWN : '' });
      // The outcome is known (held, server-durable): release the form, keep the draft.
      if (fieldScoped && !held.deliveryUnconfirmed) await clear(run, true);
      return;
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
  const locked = fieldScoped
    ? state.loading || state.busy || Boolean(state.error || (state.pending && !settledHeld) || (review.loading && reviewRead.current !== identityKey) || review.error)
    : state.loading || state.busy || Boolean(state.error || state.pending || review.loading || review.error || review.items.length);
  const draftPatch = () => settingsPatchWithoutHeld(settingsPatch(state.settings, state.draft), heldFields);
  const save = async () => {
    const skipped = { outcome: 'skipped' };
    if (locked) return skipped;
    const patch = draftPatch(); if (!Object.keys(patch).length) return skipped;
    const run = begin(); if (!run) return skipped;
    patchState({ busy: true, saveError: '' });
    let dispatched = false, kept;
    try {
      await recoveryReady; if (!run.current()) return skipped;
      // A hold confirmed earlier is settled; its record would only block the next save.
      if (settledHeld) { await clear(run, true); if (!run.current()) return skipped; }
      if (recoveryStore.get(accountId, key)) throw Error(UNKNOWN);
      kept = { v: 1, operation: { scope: SETTINGS_OPERATION, id: crypto.randomUUID() }, ...settingsKeptPatch(patch),
        fields: Object.keys(patch.profile || {}).map(field => `patch.profile.${field}`) };
      if (!recoveryStore.put(accountId, key, kept, 'mutation')) throw Error(UNKNOWN);
      patchState({ pending: kept });
      if (!await recoveryStore.flush()) throw Error(UNKNOWN);
      if (!run.current()) return skipped;
      dispatched = true;
      const response = await axios.patch('/verses/settings', { verseType, verseId, patch },
        { headers: { 'Idempotency-Key': kept.operation.id }, signal: run.signal });
      if (!run.current()) return skipped;
      const held = settingsHeldReceipt(response, scope, patch, kept.operation);
      if (held) {
        review.accept(held); patchState({ saveError: held.deliveryUnconfirmed ? UNKNOWN : '' });
        // Field-scoped: the hold is the confirmed outcome. Release the rest of the form now.
        if (fieldScoped && !held.deliveryUnconfirmed) await clear(run, true);
        return { outcome: held.deliveryUnconfirmed ? 'unknown' : 'held', fields: held.heldFields.map(field => field.split('.').at(-1)) };
      }
      const data = canonicalSettings(response);
      await clear(run); if (run.current()) { apply(data, { saved: true }); patchState({ fieldErrors: {} }); }
      return { outcome: 'saved', profile: Boolean(patch.profile) };
    } catch (error) {
      if (!run.current()) return skipped;
      const refusal = textScreeningOutcome(error);
      const rejection = fieldScoped && dispatched && !refusal ? settingsSaveRejection(error) : null;
      if (dispatched && refusal && !error?.response?.data?.heldId) {
        try { await clear(run, true); if (run.current()) patchState({ saveError: refusal.message }); }
        catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
        return { outcome: 'refused', message: refusal.message };
      } else if (rejection) {
        // The server said no before anything was held: nothing to recover.
        try {
          await clear(run, true);
          if (run.current()) patchState(rejection.field
            ? { fieldErrors: { ...latest.current.state.fieldErrors, [rejection.field]: rejection.message } }
            : { saveError: rejection.message });
        } catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
        return { outcome: 'rejected', ...rejection };
      } else if (dispatched) {
        try { await recover(kept, run); } catch { if (run.current()) patchState({ saveError: UNKNOWN }); }
      } else patchState({ saveError: 'Your changes could not be saved on this device. Copy them before leaving.' });
      return { outcome: 'unknown' };
    } finally { if (run.current()) { flight.current = null; patchState({ busy: false }); } }
  };
  const setValue = (path, value) => {
    const pendingBlocks = latest.current.state.pending && !settledHeld;
    if (!owns() || locked || flight.current || pendingBlocks || latest.current.state.busy) return false;
    const parts = path.split('.');
    if (parts[0] === 'profile' && heldFields.has(parts.at(-1))) return false;
    const patch = {}; let cursor = patch;
    for (const part of parts.slice(0, -1)) cursor = cursor[part] = {};
    cursor[parts.at(-1)] = value;
    const field = parts[0] === 'profile' ? parts.at(-1) : null;
    setState(prev => ({ ...prev, draft: mergeSettingsPatch(prev.draft, patch),
      ...(field && prev.fieldErrors?.[field] ? { fieldErrors: { ...prev.fieldErrors, [field]: '' } } : {}) }));
    return true;
  };
  const discard = async () => {
    const run = !locked && begin(); if (!run) return false;
    patchState({ busy: true });
    try {
      if (!await recoveryStore.removeAndFlush(accountId, draftKey)) throw Error(UNKNOWN);
      if (run.current()) { patchState({ draft: cloneSettings(state.settings), saveError: '', fieldErrors: {} }); return true; }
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
  return { ...(visible ? state : { settings: {}, draft: {}, loading: true, busy: false, error: '', saveError: '', fieldErrors: {}, pending: null, sections: null }),
    dirtyCount: visible ? Object.keys(draftPatch()).length : 0, locked: !visible || locked,
    heldFields: visible ? heldFields : NONE, review, load, save, check, setValue, discard, reset };
}
