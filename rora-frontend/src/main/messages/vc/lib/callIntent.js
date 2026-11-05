// Durable submission identity only; never provider credentials or conversation text.
export function createCallIntents({ store, boundary, ready = Promise.resolve(), uuid = () => crypto.randomUUID() }) {
  const key = target => `call-intent:${JSON.stringify(target)}`;
  const guardFor = account => { const generation = boundary.capture(); return () => {
    if (!boundary.current(generation) || String(boundary.account()) !== String(account)) throw Error('Call account changed');
  }; };
  return {
    async complete(account, target, sessionId) {
      const guard = guardFor(account), prior = store.get(account, key(target));
      if (!prior || String(prior.sessionId) !== String(sessionId)) return;
      guard();
      if (!store.put(account, key(target), { ...prior, terminal: true }, 'action') || !await store.flush()) throw Error('Could not save call ending');
      guard();
    },
    async freeze(account, target) {
      const guard = guardFor(account); await ready; guard();
      const prior = store.get(account, key(target));
      const intent = prior && !prior.terminal && !prior.rejected ? prior : { operationId: uuid(), target: { ...target } };
      if (!store.put(account, key(target), intent, 'action') || !await store.flush()) throw Error('Could not save call intent');
      guard(); return intent;
    },
    async receipt(account, target, operationId, { sessionId, terminal = false, rejected = false }) {
      const guard = guardFor(account), prior = store.get(account, key(target));
      if (!prior || prior.operationId !== operationId) throw Error('Call intent changed');
      if (!store.put(account, key(target), { ...prior, sessionId: sessionId == null ? prior.sessionId : String(sessionId), terminal, rejected }, 'action') || !await store.flush()) throw Error('Could not save call receipt');
      guard();
    },
  };
}
