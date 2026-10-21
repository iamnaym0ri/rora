import { useContext, useRef, useState } from 'react';
import { AuthContext } from '../../authContext.js';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';

// Submission metadata uses the existing account-scoped journal. No automatic replay.
export default function useCommandOperation(scope) {
  const { user } = useContext(AuthContext) || {};
  const account = user?.id;
  const key = `command:${scope}`;
  const [, render] = useState(0);
  const flight = useRef(false);
  const pending = recoveryStore.get(account, key);
  const settle = async () => {
    const live = recoveryOwner(account);
    if (!live()) return false;
    const removed = await recoveryStore.removeAndFlush(account, key);
    if (live()) render(value => value + 1);
    return removed;
  };
  const begin = async value => {
    const live = recoveryOwner(account);
    if (!live() || flight.current || recoveryStore.get(account, key)) return false;
    flight.current = true;
    try {
      if (!recoveryStore.put(account, key, value, 'action') || !await recoveryStore.flush()) return false;
      return live();
    } finally { flight.current = false; if (live()) render(value => value + 1); }
  };
  return { pending, begin, settle, current: () => recoveryStore.get(account, key), live: recoveryOwner(account) };
}
