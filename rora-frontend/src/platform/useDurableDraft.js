import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../authContext.js';
import { recoveryStore, recoveryOwner } from './browserRecovery.js';
import { subscribeRestoredDraft } from './restoredDraft.js';
const identity = value => value;
// Scope includes immutable destination/recipe identity. Files are deliberately
// encoded by the surface as metadata and restored with a reselection notice.
export function useDurableDraft(scope, initial, { accountId, encode = identity, decode = identity, storageType = 'draft', isEmpty } = {}) {
  const auth = useContext(AuthContext);
  const account = accountId || auth?.user?.id;
  const key = scope ? `draft:${scope}` : null;
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const [entry, setEntry] = useState(() => ({ account, key, value: decode(recoveryStore.get(account, key)) ?? initial }));
  const [notice, setNotice] = useState('');
  const entryRef = useRef(entry);
  const current = entry.account === account && entry.key === key ? entry : { account, key, value: decode(recoveryStore.get(account, key)) ?? initialRef.current };
  entryRef.current = current;
  const liveRef = useRef(null);
  liveRef.current = recoveryOwner(account);
  useEffect(() => { setEntry(current); setNotice(''); }, [account, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeRestoredDraft((owner, restoredKey) => {
    if (String(owner) !== String(account) || restoredKey !== key || !liveRef.current?.()) return;
    const value = decode(recoveryStore.get(account, key));
    if (value == null) return;
    const updated = { account, key, value }; entryRef.current = updated; setEntry(updated);
  }), [account, key, decode]);
  useEffect(() => {
    if (account && key && liveRef.current?.() && isEmpty?.(recoveryStore.get(account, key))) {
      recoveryStore.remove(account, key);
      void recoveryStore.flush();
    }
  }, [account, key, isEmpty]);
  const set = useCallback(next => {
    if (account && key && !liveRef.current?.()) return;
    const old = entryRef.current;
    if (old.account !== account || old.key !== key) return;
    const value = typeof next === 'function' ? next(old.value) : next;
    const updated = { account, key, value };
    entryRef.current = updated;
    setEntry(updated);
    const unavailable = 'This draft cannot be saved on this device. Keep this screen open or copy your text.';
    const type = typeof storageType === 'function' ? storageType(value) : storageType;
    const empty = isEmpty?.(value) === true;
    const stored = !!(account && key && (empty ? recoveryStore.remove(account, key) : recoveryStore.put(account, key, encode(value), type)));
    if (account && key && !stored) setNotice(unavailable);
    else {
      setNotice('');
      if (account && key) void recoveryStore.flush().then(saved => {
        if (!saved && liveRef.current?.() && entryRef.current.account === account && entryRef.current.key === key) setNotice(unavailable);
      });
    }
    return stored;
  }, [account, key, encode, storageType, isEmpty]);
  const discard = useCallback(() => {
    if (!liveRef.current?.() || entryRef.current.key !== key || entryRef.current.account !== account) return;
    recoveryStore.remove(account, key);
    const updated = { account, key, value: initialRef.current };
    entryRef.current = updated;
    setEntry(updated);
  }, [account, key]);
  // A surface may release an operation only after its replacement draft is durable.
  const persist = async value => {
    if (!account || !key || !liveRef.current?.()) return false;
    return set(value) === true && await recoveryStore.flush() && liveRef.current?.();
  };
  return [current.value, set, { discard, persist, notice, hasSaved: recoveryStore.get(account, key) !== null }];
}
