import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from '../../../axios.jsx';
import { recoveryReady, recoveryStore } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary as boundary } from '../../../platform/sessionBoundary.js';
import useHeldText from '../../../platform/useHeldText.js';
import useHeldTextDoorbell from '../../../components/discussion/useHeldTextDoorbell.js';
import { readHeldOperation, heldTextDisposition } from '../../../platform/heldText.js';
import { textScreeningOutcome } from '../../../platform/textScreeningOutcome.js';
import { READER_PROFILE_OPERATION, readerProfileScope, readerProfileRecoveryKey, readerProfileHeldItems,
  readerProfileHeldReceipt, readerProfileCanonical, readerProfileKeptDraft, readerProfileUnsentFailure } from './readerProfileReview.js';

const UNKNOWN = 'This profile change could not be confirmed. Your draft is kept. Check status before saving again.';
export default function useReaderProfileReview({ accountId, verseId, overlay, setOverlay, setRuntime, showToast }) {
  const scope = useMemo(() => readerProfileScope(verseId), [verseId]);
  const key = readerProfileRecoveryKey(verseId);
  const latest = useRef({}); latest.current = { accountId, verseId, overlay, setOverlay, setRuntime, showToast };
  const flight = useRef(null), epoch = useRef(0);
  const [pending, setPending] = useState(null);
  const owns = useCallback(() => accountId != null && String(boundary.account()) === String(accountId)
    && latest.current.accountId === accountId && latest.current.verseId === verseId, [accountId, verseId]);
  const retire = useCallback(() => { epoch.current++; flight.current?.abort(); flight.current = null; }, []);
  useEffect(() => {
    retire(); setPending(null); setOverlay(null);
    const release = boundary.onReset(() => { retire(); setPending(null); setOverlay(null); });
    return () => { release(); retire(); };
  }, [accountId, verseId, retire, setOverlay]);
  const begin = () => {
    const abort = new AbortController(), generation = boundary.capture(), version = epoch.current;
    flight.current = abort;
    return { signal: abort.signal, current: () => flight.current === abort && epoch.current === version && owns() && boundary.current(generation) };
  };
  const patch = value => setOverlay(current => current ? { ...current, ...value } : current);
  const readProfile = async (subaccountId, run) => {
    const response = await axios.get(`/verses/${encodeURIComponent(verseId)}/reader/profiles/${encodeURIComponent(subaccountId)}`, { signal: run.signal });
    if (!run.current()) return null;
    return { profile: readerProfileCanonical(response.data, subaccountId), canEdit: response.data.canEdit === true };
  };
  const applyCanonical = profile => {
    patch({ profile });
    setRuntime(value => value ? { ...value, viewer: profile,
      ...(String(value.identity?.curator?.subaccountId) === String(profile.subaccountId) ? { identity: { ...value.identity, curator: { ...value.identity.curator,
        displayName: profile.displayName, bio: profile.bio, links: profile.links, avatar: profile.avatar } } } : {}) } : value);
  };
  const acceptRead = data => {
    if (!data.canEdit) {
      patch({ profile: data.profile, canEdit: false, editing: false, draft: null, error: 'Profile editing is no longer available.' });
      setPending(null); // The durable operation remains; access loss is not cancellation.
      return false;
    }
    applyCanonical(data.profile);
    return true;
  };
  const refreshCanonical = useCallback(async () => {
    const currentOverlay = latest.current.overlay;
    if (!owns() || !currentOverlay?.canEdit || flight.current) return;
    const run = begin();
    try {
      const data = await readProfile(currentOverlay.profile.subaccountId, run);
      if (data && run.current()) acceptRead(data);
    } catch { if (run.current()) patch({ error: UNKNOWN }); }
    finally { if (run.current()) flight.current = null; }
  // All mutable editor values are read through latest; identity fences are captured above.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, verseId, owns]);
  // Refinement list 03 part 3: held.text.changed rings this held list; its reread falls back to 60 s while the
  // doorbell is live and stays at 30 s while it is not (components/discussion/heldTextReadOptions.js).
  const heldDoorbell = useHeldTextDoorbell(Boolean(overlay?.canEdit));
  const review = useHeldText(accountId, scope, Boolean(overlay?.canEdit), refreshCanonical, 'profile changes', { read: readerProfileHeldItems },
    heldDoorbell.read);
  heldDoorbell.ref.current = review;

  const open = async subaccountId => {
    if (!subaccountId || !owns()) return;
    retire(); const run = begin();
    setOverlay({ loading: true, error: '', profile: null, canEdit: false, editing: false, draft: null, busy: false });
    try {
      await recoveryReady;
      if (!run.current()) return;
      const data = await readProfile(subaccountId, run);
      if (!data || !run.current()) return;
      const kept = data.canEdit ? recoveryStore.get(accountId, key) : null;
      setPending(kept);
      setOverlay({ ...data, loading: false, busy: false, editing: Boolean(kept), draft: kept?.draft || null,
        error: kept ? UNKNOWN : '' });
    } catch { if (run.current()) patch({ loading: false, error: 'That profile is unavailable.' }); }
    finally { if (run.current()) flight.current = null; }
  };
  const clearPending = async run => {
    if (!run.current() || !await recoveryStore.removeAndFlush(accountId, key) || !run.current()) throw Error(UNKNOWN);
    setPending(null);
  };
  const recover = async (kept, run) => {
    let item;
    try { item = await readHeldOperation(axios, kept.operation, scope, { signal: run.signal }); }
    catch {
      if (!run.current()) return;
      const data = await readProfile(kept.subaccountId, run);
      if (data && run.current()) acceptRead(data);
      throw Error(UNKNOWN); // A normal write has no held receipt. Its absence proves nothing.
    }
    if (!run.current()) return;
    if (item.state === 'held') {
      readerProfileHeldItems({ ok: true, items: [item] }, scope, kept.payload);
      review.accept(item);
      patch({ error: item.deliveryUnconfirmed ? UNKNOWN : '', busy: false });
      return;
    }
    const data = await readProfile(kept.subaccountId, run);
    if (!data || !run.current()) return;
    if (!acceptRead(data)) return;
    // A .6 non-write decision fences the old ID. Keep the author draft;
    // another deliberate Save creates a fresh operation, never a replay.
    const disposition = heldTextDisposition(item);
    if (disposition === 'sent') {
      if (item.reason === 'operation_committed') setOverlay(value => value?.draft ? { ...value, draft: { ...value.draft, stagedAvatarResourceId: null } } : value);
      await clearPending(run);
      if (run.current()) patch({ error: 'The saved profile was refreshed. Your draft is kept; compare it before saving again.' });
    } else if (disposition === 'unsent') {
      await clearPending(run);
      if (run.current()) patch({ error: "This profile change wasn't saved. Your draft is kept; edit it before saving again." });
    } else patch({ error: UNKNOWN });
  };
  const check = async () => {
    if (!owns() || flight.current || !overlay?.canEdit) return;
    const run = begin(); patch({ busy: true, error: '' });
    try {
      const kept = recoveryStore.get(accountId, key);
      if (kept) await recover(kept, run);
      else {
        const data = await readProfile(overlay.profile.subaccountId, run);
        if (data && run.current()) acceptRead(data);
      }
    } catch { if (run.current()) patch({ error: UNKNOWN }); }
    finally {
      if (run.current()) { flight.current = null; patch({ busy: false }); void review.refresh(); }
    }
  };
  const save = async () => {
    if (!owns() || flight.current || !overlay?.canEdit || !overlay.editing || overlay.busy || overlay.draft?.avatarBusy) return;
    const name = String(overlay.draft.displayName || '').trim();
    if (!name || name.length > 80) { patch({ error: 'A shorter display name is required.' }); return; }
    const run = begin(); patch({ busy: true, error: '' });
    let kept, dispatched = false;
    try {
      await recoveryReady;
      if (!run.current()) return;
      if (recoveryStore.get(accountId, key) || review.items.length || review.loading || review.error) { patch({ error: UNKNOWN }); return; }
      const draft = readerProfileKeptDraft(overlay.draft);
      const payload = { displayName: name, bio: draft.bio, links: draft.links.filter(link => link.url.trim()).map(link => ({ label: link.label.trim(), url: link.url.trim() })),
        ...(draft.avatarChanged ? { avatar: draft.avatar } : {}) };
      kept = { v: 1, subaccountId: String(overlay.profile.subaccountId), operation: { scope: READER_PROFILE_OPERATION, id: crypto.randomUUID() }, payload, draft };
      if (!recoveryStore.put(accountId, key, kept, 'mutation')) throw Error('Your changes could not be saved on this device. Copy them before leaving.');
      setPending(kept);
      if (!await recoveryStore.flush()) throw Error('Your changes could not be saved on this device. Copy them before leaving.');
      if (!run.current()) return;
      dispatched = true;
      const response = await axios.patch(`/verses/${encodeURIComponent(verseId)}/reader/profiles/me`, payload,
        { headers: { 'Idempotency-Key': kept.operation.id }, signal: run.signal });
      if (!run.current()) return;
      const held = readerProfileHeldReceipt(response, verseId, payload, kept.operation);
      if (held) { review.accept(held); patch({ error: held.deliveryUnconfirmed ? UNKNOWN : '' }); return; }
      const profile = readerProfileCanonical(response.data, kept.subaccountId);
      await clearPending(run);
      if (!run.current()) return;
      applyCanonical({ ...profile, savedWorks: overlay.profile.savedWorks || [] });
      patch({ editing: false, draft: null, error: '' }); showToast('Profile saved');
    } catch (error) {
      if (!run.current()) return;
      const refusal = textScreeningOutcome(error) || readerProfileUnsentFailure(error);
      if (dispatched && refusal && !error?.response?.data?.heldId) {
        try { await clearPending(run); } catch { if (run.current()) patch({ error: UNKNOWN }); return; }
        if (run.current()) patch({ error: refusal.message });
      } else if (dispatched) {
        try { await recover(kept, run); } catch { if (run.current()) patch({ error: UNKNOWN }); }
      } else patch({ error: 'Your changes could not be saved on this device. Copy them before leaving.' });
    } finally { if (run.current()) { flight.current = null; patch({ busy: false }); } }
  };
  return { open, save, check, retire, pending, review, hasPending: () => owns() && Boolean(recoveryStore.get(accountId, key)) };
}
