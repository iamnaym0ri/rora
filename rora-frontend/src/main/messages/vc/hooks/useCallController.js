import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import axios from '../../../../axios.jsx';
import { createDoorbellPoll } from "../../../lib/doorbellPoll.js";
import { callsDoorbell } from "../../../lib/callsDoorbell.js";
import { nativeSessionBoundary } from '../../../../platform/sessionBoundary.js';
import { isMediaActive, observeMediaActivity } from '../../../../platform/mediaLifecycle.js';
import useLiveKitRoom from './useLiveKitRoom.js';
import { exitCall } from '../lib/callExit.js';
import { recoveryStore, recoveryReady } from '../../../../platform/browserRecovery.js';
import { createCallIntents } from '../lib/callIntent.js';
import { callCard, sessionFromCard } from '../lib/callLifecycle.js';
import { isCallAdmissionRefused, normalizeCallFailure, noticeFromTokenStatus } from '../lib/vcFormat.js';
import { ensureCallPermissions } from '../lib/callDevice.js';
import { keepsCallInBackground } from '../lib/callBackground.js';

const intents = createCallIntents({ store: recoveryStore, boundary: nativeSessionBoundary, ready: recoveryReady });

// Mounted above the router. Selection is pinned for the whole admission/session;
// navigation cannot retarget credentials, termination, or an in-flight response.
export default function useCallController() {
  const [selection, setSelection] = useState(null);
  const selectionRef = useRef(null), latest = useRef(null);
  const [activeCall, setActiveCall] = useState(null);
  const [callNotice, setCallNotice] = useState('');
  const [callBusy, setCallBusy] = useState(false);
  const [callRefused, setCallRefused] = useState(false);
  const [callSession, setCallSession] = useState(null);
  const [lkSession, setLkSession] = useState({ wsUrl: '', token: '', roomName: '' });
  const [vcOverlayOpen, setVcOverlayOpen] = useState(false);
  const [admissionOpen, setAdmissionOpen] = useState(false);
  const admissionRef = useRef(false);
  const [canonicalCard, setCanonicalCard] = useState(null), [exitReceipt, setExitReceipt] = useState(null);
  const [historyRevision, setHistoryRevision] = useState(0);
  const callSessionRef = useRef(null), callExitRef = useRef(new Map()), callAttemptRef = useRef(0);
  const pendingJoinRef = useRef(false), admissionMediaRef = useRef(null);
  const callFlightRef = useRef(null), callRefusedRef = useRef(false), callContextRef = useRef('');
  callSessionRef.current = callSession;
  const runtime = useLiveKitRoom();
  const { roomStatus, lastError: roomError, connectRoom, disconnectRoom, clearError: clearRoomError } = runtime;
  const liveRoomRef = useRef(null);
  liveRoomRef.current = runtime.room;
  const configure = useCallback(next => {
    latest.current = next;
    if (callSessionRef.current || callFlightRef.current || admissionRef.current) return;
    const previous = selectionRef.current; selectionRef.current = next;
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    setSelection(next);
  }, []);
  useEffect(() => {
    if (!callSession && !callBusy && !admissionOpen && latest.current?.key !== selection?.key) {
      selectionRef.current = latest.current; setSelection(latest.current);
    }
  }, [callSession, callBusy, selection, admissionOpen]);
  const activeCallThreadId = selection?.threadId;
  const buildCallScopeParams = useCallback(() => selection?.scope || null, [selection]);
  const callContextKey = selection?.key || '';
  callContextRef.current = callContextKey;
  const clearVcRoomState = useCallback((closeOverlay = true) => {
    callAttemptRef.current++;
    callFlightRef.current = null;
    admissionRef.current = false; setAdmissionOpen(false);
    setCallBusy(false);
    disconnectRoom();
    callSessionRef.current = null;
    pendingJoinRef.current = false; admissionMediaRef.current = null;
    setCallSession(null);
    setCanonicalCard(null);
    setLkSession({ wsUrl: "", token: "", roomName: "" });
    clearRoomError();
    if (closeOverlay) setVcOverlayOpen(false);
  }, [clearRoomError, disconnectRoom]);

  useEffect(() => {
    const attempts = callAttemptRef;
    const stopMedia = observeMediaActivity(active => {
      if (active || keepsCallInBackground({ session: callSessionRef.current, room: liveRoomRef.current, flight: callFlightRef.current })) return;
      clearVcRoomState();
    });
    const stopAccount = nativeSessionBoundary.onReset(() => { clearVcRoomState(); setExitReceipt(null); latest.current = null; selectionRef.current = null; setSelection(null); });
    return () => { attempts.current++; stopMedia(); stopAccount(); };
  }, [clearVcRoomState]);

  useEffect(() => {
    if (callFlightRef.current?.context === callContextKey) return;
    callRefusedRef.current = false;
    setCallRefused(false);
    setActiveCall(null);
    setCallNotice("");
    clearVcRoomState();
  }, [callContextKey, clearVcRoomState]);

  const beginCallAttempt = useCallback(() => {
    if (callFlightRef.current || callRefusedRef.current || !isMediaActive()) return null;
    if (!callSessionRef.current && selectionRef.current?.captureReturn) {
      const pinned = { ...selectionRef.current, returnTo: selectionRef.current.captureReturn() };
      selectionRef.current = pinned; setSelection(pinned);
    }
    const ticket = ++callAttemptRef.current;
    const generation = nativeSessionBoundary.capture(), context = callContextRef.current;
    const attempt = {
      context,
      current: () => ticket === callAttemptRef.current && context === callContextRef.current
        && nativeSessionBoundary.current(generation) && isMediaActive(),
      finish: () => {
        if (callFlightRef.current !== attempt) return;
        callFlightRef.current = null;
        setCallBusy(false);
      },
    };
    callFlightRef.current = attempt;
    setCallBusy(true);
    setCallNotice("");
    return attempt;
  }, []);

  const refuseCallAdmission = useCallback(() => {
    // Stop tracks and forget credentials before rendering the refusal. No leave,
    // end, join or token request is needed to release the local media session.
    clearVcRoomState();
    callRefusedRef.current = true;
    setCallRefused(true);
    setActiveCall(null);
    const message = "This call isn't available.";
    setCallNotice(message);
    toast.error(message);
  }, [clearVcRoomState]);

  const connectToTokenRoom = useCallback(async (payload, fallbackSession = null, { micEnabled = true, camEnabled = false, attempt } = {}) => {
    const tokenStatus = String(payload?.status || "").trim().toLowerCase();
    if (tokenStatus === "provider_not_configured") {
      setCallNotice(noticeFromTokenStatus(tokenStatus, "Voice provider not configured."));
      return { ok: false, status: tokenStatus };
    }
    if (tokenStatus !== "ready") {
      const notice = noticeFromTokenStatus(tokenStatus, "Voice room is not ready.");
      setCallNotice(notice);
      return { ok: false, status: tokenStatus };
    }

    const wsUrl = String(payload?.wsUrl || "").trim();
    const token = String(payload?.token || "").trim();
    const roomName = String(payload?.roomName || "").trim();
    if (!wsUrl || !token) {
      setCallNotice("Voice room credentials are missing.");
      return { ok: false, status: "missing_credentials" };
    }

    const sessionShape = payload?.session || fallbackSession || null;
    if (sessionShape) {
      setCallSession((prev) => ({
        ...(prev || {}),
        ...sessionShape,
        id: sessionShape.id ?? prev?.id ?? null,
      }));
    }
    setLkSession({ wsUrl, token, roomName });
    setVcOverlayOpen(true);

    const connected = await connectRoom({
      wsUrl,
      token,
      roomName,
      micEnabled,
      camEnabled: !!camEnabled,
    });
    if (!attempt?.current()) return { ok: false, status: "interrupted" };
    if (!connected?.ok) {
      setCallNotice("Voice room connection failed. Retry from the room overlay.");
      return { ok: false, status: "connect_failed" };
    }
    setCallNotice(camEnabled ? "Connected to video room." : "Connected to voice room.");
    return { ok: true, status: tokenStatus };
  }, [connectRoom]);

  const acquireTokenAndConnect = useCallback(async (sessionId, scopeParams, fallbackSession = null, { micEnabled = true, camEnabled = false, attempt } = {}) => {
    if (!attempt?.current()) return { ok: false, status: "interrupted" };
    const tokenRes = await axios.post("/rora/main/calls/token", {
      sessionId,
      ...(scopeParams || {}),
    });
    if (!attempt.current()) return { ok: false, status: "interrupted" };
    return connectToTokenRoom(tokenRes.data || {}, fallbackSession, { micEnabled, camEnabled, attempt });
  }, [connectToTokenRoom]);

  // Explicit pickup can originate on any route. Pin its authority and return
  // surface here, then re-read the canonical call before any permission/join.
  // Rendering the global overlay requires no detour through a DM route.
  const answerIncomingCall = useCallback(async (incoming, returnTo) => {
    if (callSessionRef.current || callFlightRef.current || admissionRef.current || !isMediaActive()) return;
    const account = nativeSessionBoundary.account();
    if (!account || String(incoming?.account) !== String(account)
      || !/^[1-9]\d*$/.test(String(incoming?.sessionId)) || !/^[1-9]\d*$/.test(String(incoming?.threadId))) return;
    const scope = { scope: 'main' }, threadId = String(incoming.threadId);
    const next = { key: JSON.stringify([account, scope, threadId]), account, scope, threadId, kind: 'dm',
      title: incoming.name || 'Call', returnTo };
    selectionRef.current = next; callContextRef.current = next.key; setSelection(next);
    callRefusedRef.current = false; setCallRefused(false);
    const attempt = beginCallAttempt();
    if (!attempt) return;
    admissionRef.current = true; setAdmissionOpen(true); setVcOverlayOpen(true);
    try {
      const { data } = await axios.get('/rora/main/calls/state', { params: { sessionId: incoming.sessionId } });
      if (!attempt.current()) return;
      const card = callCard(data?.call, { ...scope, threadId }, incoming.sessionId);
      if (!card?.canJoin) { refuseCallAdmission(); return; }
      const video = card.video === true;
      const permission = await ensureCallPermissions({ video });
      if (!attempt.current()) return;
      if (!permission.ok) { setCallNotice(permission.message); return; }
      const joining = sessionFromCard(card);
      // Keep a known session if the join response is lost: the existing End
      // recovery checks its canonical state instead of silently abandoning it.
      callSessionRef.current = joining; setCallSession(joining); setCanonicalCard(card);
      pendingJoinRef.current = true; admissionMediaRef.current = { micEnabled: true, camEnabled: video };
      await axios.post('/rora/main/calls/join', { sessionId: joining.id, ...scope });
      if (!attempt.current()) return;
      pendingJoinRef.current = false;
      setHistoryRevision(value => value + 1);
      await acquireTokenAndConnect(joining.id, scope, joining, { camEnabled: video, attempt });
    } catch (error) {
      if (!attempt.current()) return;
      if (isCallAdmissionRefused(error)) { refuseCallAdmission(); return; }
      setCallNotice(normalizeCallFailure(error, 'Could not answer this call.').message);
    } finally { attempt.finish(); }
  }, [acquireTokenAndConnect, beginCallAttempt, refuseCallAdmission]);

  const dismissAdmission = useCallback(() => {
    if (callFlightRef.current || callSessionRef.current) return false;
    clearVcRoomState(); return true;
  }, [clearVcRoomState]);

  const refreshActiveCall = useCallback(async (threadId = activeCallThreadId, { silent = false, signal } = {}) => {
    if (callRefusedRef.current || !isMediaActive() || document.visibilityState === 'hidden') return null;
    const context = callContextRef.current, ticket = callAttemptRef.current;
    const generation = nativeSessionBoundary.capture();
    const current = () => context === callContextRef.current && ticket === callAttemptRef.current
      && nativeSessionBoundary.current(generation) && !callRefusedRef.current && !signal?.aborted;
    if (!threadId) {
      setActiveCall(null);
      return null;
    }
    const scopeParams = buildCallScopeParams();
    if (!scopeParams) {
      setActiveCall(null);
      return null;
    }
    try {
      const res = await axios.get("/rora/main/calls/active", {
        signal,
        params: {
          threadId: String(threadId),
          ...scopeParams,
        },
      });
      if (!current()) return null;
      if (!res.data || !Object.hasOwn(res.data, 'activeCall')) return null;
      const next = res.data.activeCall;
      setActiveCall(next);
      // An empty/new active lookup is not a terminal receipt for our session.
      return next;
    } catch (error) {
      if (!silent) {
        if (!current()) return null;
        const failure = normalizeCallFailure(error, "Failed to load call status.");
        setCallNotice(failure.message);
        toast.error(failure.message);
      }
      return null;
    }
  }, [activeCallThreadId, buildCallScopeParams]);

  useEffect(() => {
    if (!callSession?.id) return;
    const id = callSession.id, target = { ...selection.scope, threadId: String(selection.threadId) };
    const generation = nativeSessionBoundary.capture();
    let live = true, running = false, timer;
    const current = () => live && nativeSessionBoundary.current(generation) && String(callSessionRef.current?.id) === String(id);
    const read = async () => {
      clearTimeout(timer);
      if (!current() || running || document.visibilityState === 'hidden') return;
      running = true; let delay = 3000;
      try {
        const { data } = await axios.get('/rora/main/calls/state', { params: { sessionId: id } });
        if (!current()) return;
        const card = callCard(data?.call, target, id);
        if (!card) throw Error('Invalid call state');
        setCanonicalCard(card);
        const ending = [...callExitRef.current.values()].some(attempt => attempt.pending && String(attempt.sessionId) === String(id));
        if (card.status === 'ended' && !callFlightRef.current && !ending) {
          void intents.complete(nativeSessionBoundary.account(), { ...target, mode: 'vc' }, id).catch(() => {});
          setActiveCall(value => String(value?.id) === String(id) ? null : value);
          setExitReceipt({ sessionId: id, returnTo: selection.returnTo });
          setHistoryRevision(value => value + 1); clearVcRoomState(); setCallNotice('Call ended.');
          return;
        }
        const life = card.lifecycle;
        if (life) {
          const deadline = life.state === 'ringing' ? life.ringingUntil : life.state === 'waiting' ? life.unansweredUntil : null;
          const until = Date.parse(deadline) - Date.parse(life.serverNow);
          if (until > 0) delay = Math.min(delay, until + 50);
        }
      } catch (error) {
        delay = 15000;
        if (current() && [401, 403].includes(error?.response?.status)) { refuseCallAdmission(); return; }
        if (current()) setCallNotice('Call status could not be confirmed.');
      } finally {
        running = false; if (current()) timer = setTimeout(read, delay);
      }
    };
    void read(); document.addEventListener('visibilitychange', read);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', read); };
  }, [callSession?.id, selection, roomStatus, clearVcRoomState, refuseCallAdmission]);

  useEffect(() => {
    if (!activeCallThreadId) {
      setActiveCall(null);
      setCallNotice("");
      clearVcRoomState(false);
      return undefined;
    }
    // An admitted session already has the authoritative /state reader. Idle
    // conversation reads are serial and stop when their consumer goes away.
    if (callSession?.id || callBusy || callRefused) return;
    // Refinement list 03 part 2: the `calls.incoming` doorbell rings this read
    // when a call in this conversation changes (doorbellPoll.js); the 30 s poll
    // is the fallback while it cannot ring, and every 60 s while it can.
    let live = true, controller;
    const read = async () => {
      if (!live || document.visibilityState === 'hidden' || !isMediaActive()) return;
      controller = new AbortController();
      await refreshActiveCall(activeCallThreadId, { silent: true, signal: controller.signal });
    };
    // The doorbell is shared with the incoming-call island (callsDoorbell.js):
    // a subscription of its own was never confirmed, so this stayed at 30 s.
    const poll = createDoorbellPoll({ read, fastMs: 30000, doorbell: callsDoorbell,
      concerns: (data) => data?.threadId == null || String(data.threadId) === String(activeCallThreadId),
      visible: () => document.visibilityState !== 'hidden' && isMediaActive() });
    const visibility = () => {
      if (document.visibilityState === 'hidden' || !isMediaActive()) controller?.abort();
      else poll.ring();
    };
    const stopActivity = observeMediaActivity(visibility);
    document.addEventListener('visibilitychange', visibility);
    poll.start();
    return () => { live = false; poll.stop(); stopActivity(); controller?.abort(); document.removeEventListener('visibilitychange', visibility); };
  }, [activeCallThreadId, callSession?.id, callBusy, callRefused, clearVcRoomState, refreshActiveCall]);

  const startCall = useCallback(async ({ camEnabled = false } = {}) => {
    if (!activeCallThreadId) return;
    const scopeParams = buildCallScopeParams();
    if (!scopeParams) {
      toast.error("Select a verse thread before starting a call.");
      return;
    }

    const attempt = beginCallAttempt();
    if (!attempt) return;
    const target = { ...scopeParams, threadId: String(activeCallThreadId), mode: 'vc' };
    const account = nativeSessionBoundary.account();
    let intent;
    try {
      const permission = await ensureCallPermissions({ video: camEnabled });
      if (!attempt.current()) return;
      if (!permission.ok) { setCallNotice(permission.message); return; }
      intent = await intents.freeze(account, target);
      if (!attempt.current()) return;
      let session;
      if (intent.sessionId) {
        const { data } = await axios.get('/rora/main/calls/state', { params: { sessionId: intent.sessionId } });
        if (!attempt.current()) return;
        const card = callCard(data?.call, target, intent.sessionId);
        if (!card) throw Error('Call status could not be confirmed');
        if (card.status === 'ended') {
          // PS-FUNC-IOS-751: a call that ended while the app was in the
          // background left its saved intent open. The server confirms this
          // exact session ended: record that and start the new call the tap
          // asked for, instead of answering "The earlier call ended."
          await intents.receipt(account, target, intent.operationId, { sessionId: intent.sessionId, terminal: true });
          if (!attempt.current()) return;
          intent = await intents.freeze(account, target);
          if (!attempt.current()) return;
        } else session = sessionFromCard(card);
      }
      if (!session) {
        // `video` is outside the frozen intent: it only labels the ring.
        const created = await axios.post('/rora/main/calls/create', { ...intent.target, operationId: intent.operationId, video: camEnabled === true });
        if (!attempt.current()) return;
        session = created.data?.session;
      }
      if (!attempt.current()) return;
      const sessionId = session?.id;
      if (!sessionId) throw new Error("Call session not created");
      await intents.receipt(account, target, intent.operationId, { sessionId, terminal: session.status === 'ended' });
      if (!attempt.current()) return;
      setHistoryRevision(value => value + 1);
      if (session.status === 'ended') { setCallNotice('The earlier call ended.'); setExitReceipt({ sessionId, returnTo: selectionRef.current.returnTo }); return; }
      setCallSession(session);
      callSessionRef.current = session;
      admissionRef.current = true; setAdmissionOpen(true); setVcOverlayOpen(true);
      pendingJoinRef.current = true; admissionMediaRef.current = { micEnabled: true, camEnabled };
      await axios.post("/rora/main/calls/join", { sessionId, ...scopeParams });
      if (!attempt.current()) return;
      pendingJoinRef.current = false;
      await acquireTokenAndConnect(sessionId, scopeParams, session, { camEnabled, attempt });
      if (attempt.current()) await refreshActiveCall(activeCallThreadId, { silent: true });
    } catch (error) {
      if (!attempt.current()) return;
      if (error?.response?.status === 409 && error.response.data?.code === 'call_already_active') {
        if (intent) await intents.receipt(account, target, intent.operationId, { rejected: true }).catch(() => {});
        if (!attempt.current()) return;
        setActiveCall(error.response.data.session || null); setCallNotice('A call is already active. Choose Join to enter.'); return;
      }
      if (isCallAdmissionRefused(error)) { refuseCallAdmission(); return; }
      const failure = normalizeCallFailure(error, "Failed to start call.");
      setCallNotice(failure.message);
      toast.error(failure.message);
      if (attempt.current()) await refreshActiveCall(activeCallThreadId, { silent: true });
    } finally {
      attempt.finish();
    }
  }, [acquireTokenAndConnect, activeCallThreadId, beginCallAttempt, buildCallScopeParams, refreshActiveCall, refuseCallAdmission]);

  const joinCall = useCallback(async ({ camEnabled, card } = {}) => {
    if (callRefusedRef.current) return;
    if ((roomStatus === "connected" || roomStatus === "connecting" || roomStatus === "error") && callSession?.id) {
      setVcOverlayOpen(true);
      if (camEnabled && roomStatus === 'connected' && !runtime.mediaState.camEnabled) await runtime.toggleCamera();
      return;
    }
    const requested = card ? callCard(card, { ...buildCallScopeParams(), threadId: String(activeCallThreadId) }) : null;
    if (card && !requested?.canJoin) return;
    const sessionId = requested?.sessionId || activeCall?.id;
    if (!sessionId || String(selectionRef.current?.account) !== String(nativeSessionBoundary.account())) return;
    const scopeParams = buildCallScopeParams();
    if (!scopeParams) {
      toast.error("Select a verse thread before joining a call.");
      return;
    }
    const attempt = beginCallAttempt();
    if (!attempt) return;
    admissionRef.current = true; setAdmissionOpen(true); setVcOverlayOpen(true);
    try {
      const { data } = await axios.get('/rora/main/calls/state', { params: { sessionId } });
      if (!attempt.current()) return;
      const canonical = callCard(data?.call, { ...scopeParams, threadId: String(activeCallThreadId) }, sessionId);
      if (!canonical?.canJoin) { refuseCallAdmission(); return; }
      // Timeline Answer follows the caller's canonical video intent. An explicit
      // video/voice control may choose a different local camera state.
      const video = typeof camEnabled === 'boolean' ? camEnabled : canonical.video === true;
      const permission = await ensureCallPermissions({ video });
      if (!attempt.current()) return;
      if (!permission.ok) { setCallNotice(permission.message); return; }
      const joining = sessionFromCard(canonical);
      callSessionRef.current = joining; setCallSession(joining); setCanonicalCard(canonical);
      pendingJoinRef.current = true; admissionMediaRef.current = { micEnabled: true, camEnabled: video };
      await axios.post("/rora/main/calls/join", {
        sessionId: joining.id,
        ...scopeParams,
      });
      if (!attempt.current()) return;
      pendingJoinRef.current = false;
      setHistoryRevision(value => value + 1);
      await acquireTokenAndConnect(joining.id, scopeParams, joining, { camEnabled: video, attempt });
      if (attempt.current()) await refreshActiveCall(activeCallThreadId, { silent: true });
    } catch (error) {
      if (!attempt.current()) return;
      if (isCallAdmissionRefused(error)) { refuseCallAdmission(); return; }
      const failure = normalizeCallFailure(error, "Failed to join call.");
      setCallNotice(failure.message);
      toast.error(failure.message);
      if (attempt.current()) await refreshActiveCall(activeCallThreadId, { silent: true });
    } finally {
      attempt.finish();
    }
  }, [
    acquireTokenAndConnect,
    activeCall,
    activeCallThreadId,
    beginCallAttempt,
    buildCallScopeParams,
    callSession?.id,
    refuseCallAdmission,
    refreshActiveCall,
    roomStatus,
    runtime,
  ]);

  // Single entry-point: tap voice/video. If a call exists join it; otherwise start one.
  const handleVoiceCallClick = useCallback(() => {
    if (activeCall?.id || ((roomStatus === "connected" || roomStatus === "connecting" || roomStatus === "error") && callSession?.id)) {
      void joinCall({ camEnabled: false });
      return;
    }
    void startCall({ camEnabled: false });
  }, [activeCall?.id, callSession?.id, joinCall, roomStatus, startCall]);

  const handleVideoCallClick = useCallback(() => {
    if (activeCall?.id || ((roomStatus === "connected" || roomStatus === "connecting" || roomStatus === "error") && callSession?.id)) {
      void joinCall({ camEnabled: true });
      return;
    }
    void startCall({ camEnabled: true });
  }, [activeCall?.id, callSession?.id, joinCall, roomStatus, startCall]);

  const terminateCurrentCall = useCallback(async (endpoint) => {
    const scope = buildCallScopeParams();
    const sessionId = callSession?.id || activeCall?.id;
    const context = callContextRef.current;
    const generation = nativeSessionBoundary.capture();
    const current = () => context === callContextRef.current && nativeSessionBoundary.current(generation);
    clearRoomError();
    disconnectRoom();
    const key = JSON.stringify([generation, scope, sessionId, endpoint]);
    if (!callExitRef.current.has(key)) callExitRef.current.set(key, { count: 0, busy: false });
    const attempt = callExitRef.current.get(key);
    if (attempt.busy) return;
    setCallBusy(true);
    setCallNotice("");
    try {
      const result = await exitCall({ sessionId, threadId: activeCallThreadId, scope, endpoint,
        get: (...args) => axios.get(...args), post: (...args) => axios.post(...args), attempt });
      if (!current()) return;
      if (!result.confirmed) {
        setCallNotice("You are disconnected. Call ending has not been confirmed. Use End to check again.");
        return;
      }
      clearVcRoomState(true);
      if (result.terminal) void intents.complete(nativeSessionBoundary.account(), { ...scope, threadId: String(activeCallThreadId), mode: 'vc' }, sessionId).catch(() => {});
      setHistoryRevision(value => value + 1);
      setCallNotice("Call ended.");
      await refreshActiveCall(activeCallThreadId, { silent: true });
      return true;
    } catch {
      if (current()) setCallNotice("You are disconnected. Call ending could not be confirmed. Use End to check again.");
    } finally {
      if (current()) setCallBusy(false);
    }
  }, [activeCall?.id, activeCallThreadId, buildCallScopeParams, callSession?.id,
    clearRoomError, disconnectRoom, clearVcRoomState, refreshActiveCall]);

  // /leave ends a direct conversation for both. The server classifies membership;
  // two connected participants do not turn a group into a direct conversation.
  const leaveCurrentCall = useCallback(() => terminateCurrentCall("/rora/main/calls/leave"), [terminateCurrentCall]);
  const cancelCall = useCallback(() => terminateCurrentCall("/rora/main/calls/end"), [terminateCurrentCall]);

  const retryCallConnection = useCallback(async () => {
    const scopeParams = buildCallScopeParams();
    const sessionId = callSession?.id || activeCall?.id;
    if (!sessionId) return;
    const attempt = beginCallAttempt();
    if (!attempt) return;
    clearRoomError();
    try {
      const { data } = await axios.get('/rora/main/calls/state', { params: { sessionId } });
      if (!attempt.current()) return;
      const card = callCard(data?.call, { ...scopeParams, threadId: String(selectionRef.current?.threadId) }, sessionId);
      if (!card?.canJoin) { refuseCallAdmission(); return; }
      const mediaIntent = lkSession.token ? runtime.getMediaIntent() : admissionMediaRef.current || runtime.getMediaIntent();
      const permission = await ensureCallPermissions({ audio: mediaIntent.micEnabled, video: mediaIntent.camEnabled });
      if (!attempt.current()) return;
      if (!permission.ok) { setCallNotice(permission.message); return; }
      if (pendingJoinRef.current) {
        await axios.post('/rora/main/calls/join', { sessionId, ...scopeParams });
        if (!attempt.current()) return;
        pendingJoinRef.current = false; setHistoryRevision(value => value + 1);
      }
      const result = await acquireTokenAndConnect(sessionId, scopeParams, callSession || activeCall || null, { ...mediaIntent, attempt });
      if (!attempt.current()) return;
      if (!result?.ok && result?.status === "provider_not_configured") setVcOverlayOpen(false);
    } catch (error) {
      if (!attempt.current()) return;
      if (isCallAdmissionRefused(error)) { refuseCallAdmission(); return; }
      const failure = normalizeCallFailure(error, "Failed to reconnect call.");
      setCallNotice(failure.message);
      toast.error(failure.message);
    } finally {
      attempt.finish();
    }
  }, [acquireTokenAndConnect, activeCall, beginCallAttempt, buildCallScopeParams, callSession, clearRoomError, refuseCallAdmission, runtime, lkSession.token]);

  const closeVcOverlay = useCallback(() => {
    setVcOverlayOpen(false);
  }, []);

  const requestEscOverlayClose = useCallback(() => {
    setVcOverlayOpen(false);
  }, []);

  useEffect(() => {
    if (!roomError) return;
    setCallNotice(roomError);
  }, [roomError]);
  // Swiping the call's notice island away clears what it showed.
  const dismissCallNotice = useCallback(() => { clearRoomError(); setCallNotice(''); }, [clearRoomError]);


  return { ...runtime, selection, configure, activeCall, callNotice, callBusy, callRefused, callSession, lkSession, canonicalCard, exitReceipt, historyRevision,
    admissionOpen, answerIncomingCall, dismissAdmission,
    vcOverlayOpen, setVcOverlayOpen, handleVoiceCallClick, handleVideoCallClick, joinCall, cancelCall,
    leaveCurrentCall, retryCallConnection, refreshActiveCall, closeVcOverlay, requestEscOverlayClose, dismissCallNotice };
}
