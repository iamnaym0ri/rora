// Channel Hub Switchboard — reliable composer hook (Phase 4A-R4B).
//
// A thin React binding over `createComposerSession`. It constructs exactly one
// session per account/Verse lifecycle, subscribes for the mapped snapshot,
// forwards scope/connectivity/write truth, exposes stable typed-event actions
// and a canonical-stage observer, and disposes on unmount or account/Verse
// change. No networking or state-machine logic lives here.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createComposerSession, EMPTY_COMPOSER_SNAPSHOT } from "./composerSession.js";
import { reliableSendTransport } from "./browserReliableSendTransport.js";

// The browser default: the real credentialed Axios/CSRF transport. Isolated
// here (not in the pure session) so Node contract tests never load the `.jsx`
// Axios client. Tests pass their own `createSession`.
const defaultCreateSession = () => createComposerSession({ transport: reliableSendTransport });

export function useReliableComposer({
  accountId = null,
  verseId = null,
  roomId = null,
  channelId = null,
  canWrite = false,
  online = true,
  createSession = defaultCreateSession,
} = {}) {
  const accountVerseKey = accountId && verseId ? `${accountId}:${verseId}` : null;
  const sessionRef = useRef(null);
  const [snapshot, setSnapshot] = useState(EMPTY_COMPOSER_SNAPSHOT);

  // One session per account/Verse lifecycle. Recreated (and the prior one
  // disposed) when the account/Verse identity changes, guaranteeing exact
  // cross-account/Verse state clearing (§6.14) without fighting bind semantics.
  useEffect(() => {
    if (!accountVerseKey) {
      sessionRef.current = null;
      setSnapshot(EMPTY_COMPOSER_SNAPSHOT);
      return undefined;
    }
    const session = createSession();
    sessionRef.current = session;
    const unsubscribe = session.subscribe(setSnapshot);
    setSnapshot(session.getSnapshot());
    session.update({ accountId, verseId, roomId, channelId, online, canWrite });
    return () => {
      unsubscribe();
      session.dispose();
      if (sessionRef.current === session) sessionRef.current = null;
    };
    // Session identity is deliberately keyed only on account/Verse. Scope and
    // connectivity changes are applied by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountVerseKey, createSession]);

  // Propagate channel scope / connectivity / write truth to the live session.
  useEffect(() => {
    const session = sessionRef.current;
    if (session) session.update({ accountId, verseId, roomId, channelId, online, canWrite });
  }, [accountId, verseId, roomId, channelId, online, canWrite]);

  const observeCanonicalStage = useCallback((stage) => {
    const session = sessionRef.current;
    if (session) session.observeCanonicalStage(stage);
  }, []);

  const actions = useMemo(() => ({
    changeDraft: (text) => sessionRef.current?.changeDraft(text),
    setReply: (messageId) => sessionRef.current?.setReply(messageId),
    send: () => sessionRef.current?.send(),
    retry: () => sessionRef.current?.retry(),
    cancel: () => sessionRef.current?.cancel(),
    abandon: () => sessionRef.current?.abandon(),
    selectFiles: (files) => sessionRef.current?.selectFiles(files),
    removeAttachment: () => sessionRef.current?.removeAttachment(),
    retryAttachment: () => sessionRef.current?.retryAttachment(),
  }), []);

  return { composer: snapshot, actions, observeCanonicalStage };
}
