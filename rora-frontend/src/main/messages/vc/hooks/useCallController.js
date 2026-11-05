import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import axios from '../../../../axios.jsx';
import { nativeSessionBoundary } from '../../../../platform/sessionBoundary.js';
import { isMediaActive, observeMediaActivity } from '../../../../platform/mediaLifecycle.js';
import useLiveKitRoom from './useLiveKitRoom.js';
import { exitCall } from '../lib/callExit.js';
import { isCallAdmissionRefused, normalizeCallFailure, noticeFromTokenStatus } from '../lib/vcFormat.js';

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
  const callSessionRef = useRef(null), callExitRef = useRef(new Map()), callAttemptRef = useRef(0);
  const callFlightRef = useRef(null), callRefusedRef = useRef(false), callContextRef = useRef('');
  callSessionRef.current = callSession;
  const runtime = useLiveKitRoom();
  const { roomStatus, lastError: roomError, connectRoom, disconnectRoom, clearError: clearRoomError } = runtime;
  const configure = useCallback(next => {
    latest.current = next;
    if (callSessionRef.current || callFlightRef.current) return;
    const previous = selectionRef.current; selectionRef.current = next;
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    setSelection(next);
  }, []);
  useEffect(() => {
    if (!callSession && !callBusy && latest.current?.key !== selection?.key) {
      selectionRef.current = latest.current; setSelection(latest.current);
    }
  }, [callSession, callBusy, selection]);
  const activeCallThreadId = selection?.threadId;
  const buildCallScopeParams = useCallback(() => selection?.scope || null, [selection]);
  const callContextKey = selection?.key || '';
  callContextRef.current = callContextKey;
  const clearVcRoomState = useCallback((closeOverlay = true) => {
    callAttemptRef.current++;
    callFlightRef.current = null;
    setCallBusy(false);
    disconnectRoom();
    callSessionRef.current = null;
    setCallSession(null);
    setLkSession({ wsUrl: "", token: "", roomName: "" });
    clearRoomError();
    if (closeOverlay) setVcOverlayOpen(false);
  }, [clearRoomError, disconnectRoom]);

  useEffect(() => {
    const attempts = callAttemptRef;
    const stopMedia = observeMediaActivity(active => { if (!active) clearVcRoomState(); });
    const stopAccount = nativeSessionBoundary.onReset(() => { clearVcRoomState(); latest.current = null; selectionRef.current = null; setSelection(null); });
    return () => { attempts.current++; stopMedia(); stopAccount(); };
  }, [clearVcRoomState]);

  useEffect(() => {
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

  const connectToTokenRoom = useCallback(async (payload, fallbackSession = null, { camEnabled = false, attempt } = {}) => {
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
      micEnabled: true,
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

  const acquireTokenAndConnect = useCallback(async (sessionId, scopeParams, fallbackSession = null, { camEnabled = false, attempt } = {}) => {
    if (!attempt?.current()) return { ok: false, status: "interrupted" };
    const tokenRes = await axios.post("/rora/main/calls/token", {
      sessionId,
      ...(scopeParams || {}),
    });
    if (!attempt.current()) return { ok: false, status: "interrupted" };
    return connectToTokenRoom(tokenRes.data || {}, fallbackSession, { camEnabled, attempt });
  }, [connectToTokenRoom]);

  const refreshActiveCall = useCallback(async (threadId = activeCallThreadId, { silent = false } = {}) => {
    if (callRefusedRef.current) return null;
    const context = callContextRef.current, ticket = callAttemptRef.current;
    const generation = nativeSessionBoundary.capture();
    const current = () => context === callContextRef.current && ticket === callAttemptRef.current
      && nativeSessionBoundary.current(generation) && !callRefusedRef.current;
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
        params: {
          threadId: String(threadId),
          ...scopeParams,
        },
      });
      if (!current()) return null;
      if (!res.data || !Object.hasOwn(res.data, 'activeCall')) return null;
      const next = res.data.activeCall;
      setActiveCall(next);
      if (callSessionRef.current?.id && (!next || String(next.id) !== String(callSessionRef.current.id)) && !callFlightRef.current
        && ![...callExitRef.current.values()].some(attempt => attempt.pending && String(attempt.sessionId) === String(callSessionRef.current.id))) {
        clearVcRoomState(true);
        setCallNotice("Call ended.");
      }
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
  }, [activeCallThreadId, buildCallScopeParams, clearVcRoomState]);

  useEffect(() => {
    if (!activeCallThreadId) {
      setActiveCall(null);
      setCallNotice("");
      clearVcRoomState(false);
      return undefined;
    }
    refreshActiveCall(activeCallThreadId, { silent: true });
    const timer = setInterval(() => {
      refreshActiveCall(activeCallThreadId, { silent: true });
    }, 15000);
    return () => clearInterval(timer);
  }, [activeCallThreadId, clearVcRoomState, refreshActiveCall]);

  const startCall = useCallback(async ({ camEnabled = false } = {}) => {
    if (!activeCallThreadId) return;
    const scopeParams = buildCallScopeParams();
    if (!scopeParams) {
      toast.error("Select a verse thread before starting a call.");
      return;
    }

    const attempt = beginCallAttempt();
    if (!attempt) return;
    try {
      const created = await axios.post("/rora/main/calls/create", {
        ...scopeParams,
        threadId: String(activeCallThreadId),
        mode: "vc",
      });
      if (!attempt.current()) return;
      const sessionId = created.data?.session?.id;
      if (!sessionId) throw new Error("Call session not created");

      setCallSession(created.data?.session || { id: sessionId, ...scopeParams, thread_id: String(activeCallThreadId) });

      await axios.post("/rora/main/calls/join", { sessionId, ...scopeParams });
      if (!attempt.current()) return;
      await acquireTokenAndConnect(sessionId, scopeParams, created.data?.session || null, { camEnabled, attempt });
      if (attempt.current()) await refreshActiveCall(activeCallThreadId, { silent: true });
    } catch (error) {
      if (!attempt.current()) return;
      if (isCallAdmissionRefused(error)) { refuseCallAdmission(); return; }
      const failure = normalizeCallFailure(error, "Failed to start call.");
      setCallNotice(failure.message);
      toast.error(failure.message);
      if (attempt.current()) await refreshActiveCall(activeCallThreadId, { silent: true });
    } finally {
      attempt.finish();
    }
  }, [acquireTokenAndConnect, activeCallThreadId, beginCallAttempt, buildCallScopeParams, refreshActiveCall, refuseCallAdmission]);

  const joinCall = useCallback(async ({ camEnabled = false } = {}) => {
    if (callRefusedRef.current) return;
    if ((roomStatus === "connected" || roomStatus === "connecting" || roomStatus === "error") && callSession?.id) {
      setVcOverlayOpen(true);
      return;
    }
    if (!activeCall?.id) return;
    const scopeParams = buildCallScopeParams();
    if (!scopeParams) {
      toast.error("Select a verse thread before joining a call.");
      return;
    }
    const attempt = beginCallAttempt();
    if (!attempt) return;
    try {
      await axios.post("/rora/main/calls/join", {
        sessionId: activeCall.id,
        ...scopeParams,
      });
      if (!attempt.current()) return;
      setCallSession(activeCall);
      await acquireTokenAndConnect(activeCall.id, scopeParams, activeCall, { camEnabled, attempt });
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
      setCallNotice("Call ended.");
      await refreshActiveCall(activeCallThreadId, { silent: true });
      return true;
    } catch (error) {
      if (current()) setCallNotice(normalizeCallFailure(error, "You are disconnected. Call ending could not be confirmed.").message);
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
      const result = await acquireTokenAndConnect(sessionId, scopeParams, callSession || activeCall || null, { attempt });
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
  }, [acquireTokenAndConnect, activeCall, beginCallAttempt, buildCallScopeParams, callSession, clearRoomError, refuseCallAdmission]);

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


  return { ...runtime, selection, configure, activeCall, callNotice, callBusy, callRefused, callSession, lkSession,
    vcOverlayOpen, setVcOverlayOpen, handleVoiceCallClick, handleVideoCallClick, joinCall, cancelCall,
    leaveCurrentCall, retryCallConnection, refreshActiveCall, closeVcOverlay, requestEscOverlayClose };
}
