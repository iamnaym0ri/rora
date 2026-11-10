import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import toast from 'react-hot-toast';
import axios from '../../axios.jsx';
import { useAuth } from '../../useAuth.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { CallContext } from './CallContext.js';
import useCallController from './vc/hooks/useCallController.js';
import VcRoomOverlay from './vc/VcRoomOverlay.jsx';
import CallNoticeIsland from './vc/components/CallNoticeIsland.jsx';
import { isCaptureAccessOff } from './vc/lib/callDevice.js';
import { accessSettingsAction } from './vc/lib/callNotice.js';
import { RoraDevice } from '../../platform/roraDevice.js';
import { Capacitor } from '@capacitor/core';
import { defaultCallTitle } from './vc/lib/callTitle.js';
import { useUserModeration } from '../moderation/userModerationContext.js';

// Call outcomes are passing news, shown once as the app's own notice and gone
// after a moment (owner, 6 Nov: no message that stays on screen). "Connected"
// needs no notice: the call screen itself shows it.
const CALL_QUIET = new Set(['Connected to voice room.', 'Connected to video room.']);
const CALL_INFO = new Set(['Call ended.', 'The earlier call ended.', 'A call is already active. Choose Join to enter.']);
// The call screen shows problems only; "Connected to voice room" stayed on it
// for the whole call (owner, 6 Nov).
const callScreenNotice = text => (text && !CALL_QUIET.has(text) && !CALL_INFO.has(text) ? text : '');

export default function CallProvider({ children }) {
  const call = useCallController(), navigate = useNavigate(), location = useLocation(), { user } = useAuth();
  const { openReport } = useUserModeration();
  const [profiles, setProfiles] = useState({}), [navigationError, setNavigationError] = useState('');
  const messageFlight = useRef(false);
  const excursion = useRef(null), current = useRef(call); current.current = call;
  const returnedReceipt = useRef(null);
  const { setVcOverlayOpen } = call;
  // Outcomes ("Call ended.") stay a passing notice. Problems show in the call's island (owner, 9 Nov 2026: like the
  // message island, from the top, swiped up), on the call screen when it is open and here otherwise, e.g. a call
  // that failed before its screen opened or a minimized call.
  useEffect(() => {
    const text = call.callNotice;
    if (text && CALL_INFO.has(text)) toast(text.replace(/\.$/, ''), { id: 'call-notice', duration: 2500 });
  }, [call.callNotice]);
  const selection = call.selection, sessionId = call.callSession?.id;
  const participantKey = call.participants.map(person => person.identity).sort().join('|');
  useEffect(() => {
    if (!call.exitReceipt || returnedReceipt.current === call.exitReceipt) return;
    returnedReceipt.current = call.exitReceipt;
    const back = call.exitReceipt.returnTo;
    if (back) navigate(back.path, { state: back.state });
  }, [call.exitReceipt, navigate]);
  useEffect(() => {
    let live = true, loading = false;
    const generation = nativeSessionBoundary.capture();
    setProfiles({});
    if (!sessionId) return;
    // Only provider-bound Main identities can name a Main account. Verse persona
    // identities are not account IDs and are never looked up through this path.
    const ids = participantKey.split('|').filter(id => /^user:[1-9]\d*$/.test(id)).slice(0, 64);
    const load = async () => {
      if (loading || !live) return;
      loading = true;
      try {
        const friends = await axios.get('/rora/main/friends').then(response => new Set((response.data?.friends || [])
          .map(row => String(row.friend_id ?? row.friendId ?? row.userId ?? row.id)))).catch(() => new Set());
        const next = {};
        // Bounded sequential authorized reads; no public fallback on denial.
        for (const identity of ids) {
          if (!live || !nativeSessionBoundary.current(generation)) return;
          const id = identity.slice(5);
          try {
            const { data } = await axios.get(`/rora/main/profile/${id}`, { params: { contentLimit: 1, savedLimit: 1 } });
            if (String(data?.core?.userId ?? data?.core?.id) !== id) continue;
            next[identity] = { ...data.core, userId: Number(id), banner: data.banner?.bannerPicture || '', isFriend: friends.has(id) };
          } catch { /* Private/unavailable profiles stay anonymous and non-navigable. */ }
        }
        if (live && nativeSessionBoundary.current(generation)) setProfiles(next);
      } finally { loading = false; }
    };
    void load();
    const timer = setInterval(() => { void load(); }, 30000);
    return () => { live = false; clearInterval(timer); };
  }, [sessionId, participantKey]);
  useEffect(() => {
    const saved = excursion.current;
    if (saved && saved.sessionId === sessionId && location.pathname + location.search + location.hash === saved.path) {
      excursion.current = null; setVcOverlayOpen(true);
    }
  }, [location.pathname, location.search, location.hash, sessionId, setVcOverlayOpen]);
  const origin = () => ({ path: location.pathname + location.search + location.hash, state: location.state });
  const goProfile = person => {
    const profile = profiles[person.identity];
    if (!profile?.username) return;
    const saved = { ...origin(), sessionId, section: 'messages', historyIndex: window.history.state?.idx };
    excursion.current = saved; call.setVcOverlayOpen(false);
    navigate(`/profile/${encodeURIComponent(profile.username)}`, { state: { mainProfileReturn: saved } });
  };
  const message = async person => {
    const profile = profiles[person.identity], generation = nativeSessionBoundary.capture();
    if (!profile?.userId || person.isLocal || messageFlight.current) return;
    messageFlight.current = true; setNavigationError('');
    try {
      // This user action invokes the existing authoritative admission route.
      // Friendship never substitutes for current block/minor/follow/DM policy.
      const { data } = await axios.post('/rora/main/messages/thread', { kind: 'dm', targetUserId: profile.userId });
      if (!nativeSessionBoundary.current(generation) || current.current.callSession?.id !== sessionId) return;
      if (!data?.thread?.id) throw Error('Message permission could not be confirmed.');
      sessionStorage.setItem('main.messages.openThreadId', String(data.thread.id));
      call.setVcOverlayOpen(false); navigate('/main/messages', { state: { callReturn: origin() } });
    } catch (error) {
      if (nativeSessionBoundary.current(generation) && current.current.callSession?.id === sessionId)
        setNavigationError(error?.response?.status === 403 ? 'Messaging is not available for this account. You can view their profile.' : 'Could not open this conversation. Try again.');
    } finally { messageFlight.current = false; }
  };
  const hostId = call.callSession?.creator_user_id ?? call.activeCall?.creator_user_id;
  const initialTitle = defaultCallTitle({ kind: selection?.kind, groupName: selection?.title,
    initiatorUsername: profiles[`user:${hostId}`]?.username || selection?.profiles?.[`user:${hostId}`]?.username });
  const returnAfterExit = async endForAll => {
    const back = selection?.returnTo;
    if (!sessionId) { call.dismissAdmission(); return; }
    const ended = endForAll ? await call.cancelCall() : await call.leaveCurrentCall();
    if (back && ended) navigate(back.path, { state: back.state });
  };
  const callScreenShown = Boolean((sessionId || call.admissionOpen) && call.vcOverlayOpen);
  const offScreenText = callScreenShown ? '' : callScreenNotice(call.callNotice) || call.lastError || '';
  const { dismissCallNotice } = call;
  const offScreenNotice = useMemo(() => (offScreenText ? { key: 'call-off-screen', text: offScreenText, onDismiss: dismissCallNotice,
    action: accessSettingsAction(offScreenText, { native: Capacitor.isNativePlatform(), isAccessOff: isCaptureAccessOff, openSettings: () => RoraDevice.openSettings() }) } : null),
  [offScreenText, dismissCallNotice]);
  return <CallContext.Provider value={call}>{children}
    {offScreenNotice ? <CallNoticeIsland notice={offScreenNotice} /> : null}
    {sessionId || call.admissionOpen ? <VcRoomOverlay open={call.vcOverlayOpen} busy={call.callBusy}
      canEnd={Boolean(sessionId) && String(hostId) === String(user?.id)} room={call.room} roomStatus={call.callBusy && !call.room ? 'connecting' : call.roomStatus}
      participants={call.participants} mediaState={call.mediaState} chatMessages={call.chatMessages} canChat={call.canChat}
      callTitle={initialTitle} startedAt={call.canonicalCard?.startedAt || call.callSession?.created_at}
      lifecycle={call.canonicalCard?.lifecycle || call.callSession?.lifecycle}
      profilesByIdentity={profiles} onGoToProfile={goProfile} onMessage={message} messageNotice={navigationError}
      errorMessage={call.lastError || callScreenNotice(call.callNotice)} showRetry={!call.callRefused && !call.callBusy && (call.roomStatus === 'error'
        || call.admissionOpen && !!call.callSession?.id && call.roomStatus !== 'connected' && !!call.callNotice)}
      onRetry={call.retryCallConnection} onDismissError={call.dismissCallNotice} onClose={call.closeVcOverlay} onRestore={() => call.setVcOverlayOpen(true)}
      onEscRequestClose={call.requestEscOverlayClose} onLeave={() => returnAfterExit(false)} onEnd={() => returnAfterExit(true)}
      onToggleMic={call.toggleMic} onToggleCam={call.toggleCamera} onFlipCamera={call.flipCamera} cameraFacing={call.cameraFacing} onSendChat={call.sendChat}
      onReport={openReport} reportContext={{ sessionId, scope: selection?.scope?.scope, viewerId: user?.id,
        selfSubaccountId: selection?.selfSubaccountId, verseKey: selection?.scope?.verseKey }} /> : null}
  </CallContext.Provider>;
}
