import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { Phone } from 'lucide-react';
import { useAuth } from '../../../useAuth.js';
import axios from '../../../axios.jsx';
import ProtectedImage from '../../../components/media/ProtectedImage.jsx';
import { DEFAULT_PFP_URL } from '../../utils/profileDefaults.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { useCall } from '../CallContext.js';
import { callTimestamp } from '../vc/lib/callDuration.js';
import { createIncomingRing } from '../vc/lib/incomingRing.js';
import { isMediaActive, observeMediaActivity } from '../../../platform/mediaLifecycle.js';
import { createDoorbellPoll } from '../../lib/doorbellPoll.js';
import { callsDoorbell } from '../../lib/callsDoorbell.js';
import { readThrough, resourceCache } from '../../../platform/resourceCache.js';
import { conversationMemory } from '../lib/conversationMemory.js';
import './incoming-call-island.css';

// Incoming call island (owner, 6 Nov): wherever the person is in the app, a
// ringing call drops in from the top like the message island: picture,
// "{username} is calling" ("is video calling") on one line (owner, 8 Nov), and a green pick-up button with a
// shaking phone. Swiping it up hides it and stops the vibration;
// the call keeps ringing as usual. It leaves on its own once ringing is over
// (the caller's last unanswered minute is shown in the conversation instead).
// The server lists only calls this account may join (/calls/incoming); the
// caller's name and picture come from the account's own thread list.
const POLL_MS = 5000, LEAVE_MS = 260, SWIPE_PX = 36;
const key = value => String(value ?? '').trim();

function callerProfile(thread, callerId) {
  const person = (thread?.participantProfiles || []).find(row => key(row.id) === key(callerId))
    || (key(thread?.counterpart?.id) === key(callerId) ? thread.counterpart : null);
  if (!person) return null;
  const username = String(person.username || '').replace(/^@+/, '').trim();
  return { name: username ? `@${username}` : String(person.name || '').trim() || 'Someone', avatar: person.pfp || person.profilePicture || null };
}

// One line (owner, 8 Nov): "{name} is calling" ("is video calling") and the live
// dots sit on ONE line inside the island, never wrapped, clipped or cut off with
// an ellipsis. When the line is wider than the island's text box the type (and
// the dots with it) shrinks, measured, until it fits; when it fits it is left
// exactly as styled. Returns the fitted size in px, or null when nothing changed.
function fitCallLine(box, line) {
  if (!box || !line) return null;
  line.style.removeProperty('font-size');
  line.style.removeProperty('--incoming-call-line-scale');
  const room = box.getBoundingClientRect().width;
  let width = line.getBoundingClientRect().width;
  if (!(room > 0) || !(width > room)) return null;
  const base = parseFloat(getComputedStyle(line).fontSize);
  if (!(base > 0)) return null;
  let scale = room / width, size = base;
  for (let step = 0; step < 24; step += 1) {
    size = Math.max(1, Math.floor(base * scale * 100) / 100);
    line.style.fontSize = `${size}px`;
    line.style.setProperty('--incoming-call-line-scale', String(size / base));
    width = line.getBoundingClientRect().width;
    if (width <= room || size === 1) break;
    scale = (size / base) * (room / width) - 0.002;
  }
  return size;
}

// The line's ref (React 19 returns the cleanup): fit now, again whenever the
// text box changes width (rotation, split screen) and once the fonts are ready.
// The line is keyed by its words, so another caller remounts and refits it. The
// box's size never depends on the type (fixed line height), so a refit never
// resizes what it measures.
function fitCallLineRef(line) {
  if (!line) return undefined;
  const box = line.parentElement;
  let live = true;
  const fit = () => { if (live) fitCallLine(box, line); };
  fit();
  document.fonts?.ready?.then(fit, () => {});
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  observer?.observe(box);
  return () => { live = false; observer?.disconnect(); };
}

export default function IncomingCallIsland() {
  const { user, accountState } = useAuth();
  const call = useCall();
  const location = useLocation();
  const [incoming, setIncoming] = useState(null);
  const [shown, setShown] = useState(null), [leaving, setLeaving] = useState(false), [drag, setDrag] = useState(0);
  const dismissed = useRef(new Set()), profiles = useRef(new Map()), dragStart = useRef(null);
  const ring = useRef(null);
  if (!ring.current) ring.current = createIncomingRing();
  const [foreground, setForeground] = useState(() => isMediaActive() && document.visibilityState === 'visible');
  useEffect(() => {
    const controller = ring.current;
    const visible = () => setForeground(isMediaActive() && document.visibilityState === 'visible');
    const stop = observeMediaActivity(visible);
    const reset = nativeSessionBoundary.onReset(() => controller.reset());
    document.addEventListener('visibilitychange', visible);
    return () => { stop(); reset(); controller.stop(); document.removeEventListener('visibilitychange', visible); };
  }, []);
  const enabled = Boolean(user?.id) && accountState?.status === 'active'
    && /^\/(?:main(?:\/|$)|verse\/|profile(?:\/|$)|settings(?:\/|$)|verse-settings(?:\/|$)|app$)/.test(location.pathname);

  useEffect(() => {
    if (!enabled) { setIncoming(null); return undefined; }
    const generation = nativeSessionBoundary.capture(), account = key(user.id);
    let live = true;
    const current = () => live && nativeSessionBoundary.current(generation) && key(nativeSessionBoundary.account()) === account;
    // Refinement list 03 part 2: the `calls.incoming` doorbell rings this read
    // (doorbellPoll.js); the 5 s poll is now only the fallback while it cannot
    // (no stream, or a server without the topic), and every 60 s while it can.
    const read = async () => {
      if (!current() || document.visibilityState !== 'visible') return;
      try {
        const { data } = await axios.get('/rora/main/calls/incoming', { timeout: 10000 });
        if (!current()) return;
        const rows = data?.available === true && Array.isArray(data.calls) ? data.calls : [];
        const ringing = rows.find(row => row?.lifecycle?.state === 'ringing' && !dismissed.current.has(key(row.sessionId)));
        if (!ringing) { setIncoming(null); return; }
        let profile = profiles.current.get(key(ringing.threadId));
        // The caller from the thread list this device already holds (a ring is
        // shown about a second sooner on the A16 than after a list read).
        if (!profile) {
          const kept = resourceCache.data(account, 'messages.threads')?.threads || conversationMemory.threads(account) || [];
          profile = callerProfile(kept.find(row => key(row.id) === key(ringing.threadId)), ringing.callerUserId);
          if (profile) profiles.current.set(key(ringing.threadId), profile);
        }
        if (!profile) {
          // The thread list with its ETag (a 304 when unchanged).
          const threads = await readThrough(axios, account, 'messages.threads', '/rora/main/messages/threads', { timeout: 15000 });
          if (!current()) return;
          const thread = (threads?.threads || []).find(row => key(row.id) === key(ringing.threadId));
          profile = callerProfile(thread, ringing.callerUserId);
          if (profile) profiles.current.set(key(ringing.threadId), profile);
        }
        if (!profile) { setIncoming(null); return; }
        // The local clock only ends ringing early between two reads.
        const offset = (callTimestamp(ringing.lifecycle.serverNow) ?? Date.now()) - Date.now();
        setIncoming({ account, sessionId: key(ringing.sessionId), threadId: key(ringing.threadId), ...profile, video: ringing.video === true,
          ringUntil: (callTimestamp(ringing.lifecycle.ringingUntil) ?? Date.now()) - offset });
      } catch {
        if (current()) setIncoming(null);
      }
    };
    // One calls.incoming doorbell with the open conversation's call controller (callsDoorbell.js).
    const poll = createDoorbellPoll({ read, fastMs: POLL_MS, doorbell: callsDoorbell });
    poll.start();
    const reset = nativeSessionBoundary.onReset(() => { setIncoming(null); profiles.current.clear(); dismissed.current.clear(); });
    return () => { live = false; poll.stop(); reset(); };
  }, [enabled, user?.id]);

  // Ringing ends on time even between two reads.
  useEffect(() => {
    if (!incoming) return undefined;
    const timer = setTimeout(() => setIncoming(old => (old === incoming ? null : old)), Math.max(0, incoming.ringUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [incoming]);

  const inThisCall = Boolean(incoming && call?.callSession?.id && key(call.callSession.id) === incoming.sessionId);
  const wanted = incoming && !inThisCall ? incoming : null;
  // Keep the island on screen while it animates out; a notice that comes back
  // while it leaves cancels the leave.
  useEffect(() => {
    if (wanted) {
      if (leaving || !shown || shown.sessionId !== wanted.sessionId || shown.name !== wanted.name || shown.avatar !== wanted.avatar || shown.video !== wanted.video) { setShown(wanted); setLeaving(false); setDrag(0); }
      return;
    }
    if (shown && !leaving) { setLeaving(true); setDrag(0); }
  }, [wanted, shown, leaving]);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => { setShown(null); setLeaving(false); setDrag(0); }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  // The phone vibrates while the island asks (owner, 6 Nov). Swiping it away,
  // picking up, or the ring ending stops it; the caller still hears it ring.
  // Never over a call this phone is already in.
  const inAnyCall = call?.callBusy || ['connected', 'connecting'].includes(call?.roomStatus);
  const ringSession = wanted && !inAnyCall ? wanted.sessionId : null;
  const ringUntil = wanted?.ringUntil;
  useEffect(() => {
    ring.current.update({ sessionId: ringSession, foreground, ringUntil });
  }, [ringSession, foreground, ringUntil]);
  if (!shown) return null;
  const hide = () => { ring.current.stop(); dismissed.current.add(shown.sessionId); setIncoming(null); };
  const join = () => {
    const target = shown;
    hide();
    void call.answerIncomingCall(target, { path: location.pathname + location.search + location.hash, state: location.state });
  };
  const onPointerDown = event => { if (event.button === 0 || event.pointerType !== 'mouse') dragStart.current = { y: event.clientY, id: event.pointerId }; };
  const onPointerMove = event => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    setDrag(Math.min(0, event.clientY - dragStart.current.y));
  };
  const onPointerEnd = event => {
    if (!dragStart.current || dragStart.current.id !== event.pointerId) return;
    const moved = event.clientY - dragStart.current.y;
    dragStart.current = null;
    if (moved <= -SWIPE_PX) hide(); else setDrag(0);
  };
  const style = drag ? { transform: `translate3d(-50%, ${drag}px, 0)`, transition: 'none', opacity: Math.max(0.2, 1 + drag / 140) } : undefined;
  return createPortal(<aside className={`incoming-call-island${leaving ? ' is-leaving' : ''}`} style={style}
    aria-label="Incoming call" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
    <ProtectedImage className="incoming-call-island-avatar" src={shown.avatar || DEFAULT_PFP_URL} alt="" />
    <span className="incoming-call-island-copy" role="status" aria-live="assertive" aria-atomic="true">
      <span className="incoming-call-island-line" key={`${shown.name}\n${shown.video}`} ref={fitCallLineRef}>
        <strong>{shown.name}</strong>{' '}<span className="incoming-call-island-phrase">{shown.video ? 'is video calling' : 'is calling'}
        {/* A live call: three dots wave after the words (owner, 7 Nov), on the same line (owner, 8 Nov). */}
        <span className="incoming-call-island-dots" aria-hidden="true"><i /><i /><i /></span>
        </span>
      </span>
    </span>
    <button className="incoming-call-island-join" type="button" aria-label={`Pick up the ${shown.video ? 'video call' : 'call'} from ${shown.name}`} onClick={join}
      onPointerDown={event => event.stopPropagation()}>
      <Phone size={21} aria-hidden="true" />
    </button>
  </aside>, document.body);
}
