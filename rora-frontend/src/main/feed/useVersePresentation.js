import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import axios from '../../axios.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { readerPresentationStyle } from '../../blocks/features/reader/readerPresentationTokens.js';
import { showcasePresentationStyle } from '../../blocks/features/showcase/showcasePresentationTokens.js';
import { channelHubPresentationStyle } from '../../blocks/features/channel-hub/runtime/channelHubPresentationTokens.js';
import { verseTitlePresentation } from '../utils/verseCardData.js';
import { MainContext } from '../MainContext.jsx';
import { AuthContext } from '../../authContext.js';
import { getPacketFeedPresentation, getPacketVerseIdentity } from './joinedVerseBundles.js';
import { verseTitleCache } from './verseTitleCache.js';
import { getVerseMeta } from '../utils/verseVisuals.js';
import useVerseIdentity from '../engagement/useVerseIdentity.js';
import { verseDisplayName } from '../utils/verseDisplay.js';

const projectors = { reader: readerPresentationStyle, showcase_wall: showcasePresentationStyle, channel_hub: channelHubPresentationStyle };
const nativeDefaults = {
  tech: '"IBM Plex Mono", "Courier New", monospace',
  car: '"Sora", "Space Grotesk", sans-serif', anime: '"Sora", "Space Grotesk", sans-serif',
  channel_hub: '"Inter", "Space Grotesk", "IBM Plex Sans", system-ui, sans-serif',
  collection_atlas: '"Newsreader", Georgia, serif', discovery_loop: '"Archivo", "Space Grotesk", sans-serif',
  hearth: '"Cormorant Garamond", Georgia, serif', open_hours: '"Cormorant Garamond", Georgia, serif',
  reader: 'var(--rora-reader-identity-font)', showcase_wall: 'var(--rora-showcase-identity-font)',
  aesthetics: 'var(--rora-aesthetic-identity-font)', aesthetic: 'var(--rora-aesthetic-identity-font)', aesthetic_club: 'var(--rora-aesthetic-identity-font)' };

export default function useVersePresentation(packet, open = true, { workTitle = false } = {}) {
  const main = useContext(MainContext), auth = useContext(AuthContext);
  const user = main?.user || auth?.user;
  const verse = useVerseIdentity({ ...getPacketVerseIdentity(packet || {}),
    identity: packet?.verse?.identity || packet?.payload?.identity }, user?.id);
  const { verseId, verseKey } = verse;
  const { recipeKey } = getPacketFeedPresentation(packet || {});
  const kind = recipeKey || verseKey;
  const key = `${user?.id}:${verseId}:${kind}`;
  const compiled = useSyncExternalStore(verseTitleCache.subscribe, () => verseTitleCache.get(user?.id, verseId), () => null);
  const supplied = verse.identity;
  const nativeFont = supplied?.nativeFontFamily || compiled?.identity?.nativeFontFamily;
  const needsConfig = workTitle;
  const [resolved, setResolved] = useState(null);
  useEffect(() => {
    setResolved(null);
    if (!open || !needsConfig || !projectors[kind] || !verseId) return undefined;
    const controller = new AbortController();
    const current = recoveryOwner(user?.id);
    const stop = nativeSessionBoundary.onReset(() => { controller.abort(); setResolved(null); });
    // The native hosts use this same authenticated resolved map. Re-read on
    // reopen; never enter a Verse or poll Overview just to discover typography.
    void axios.get(`/verses/${verseId}/recipeState`, { signal: controller.signal }).then(response => {
      if (controller.signal.aborted || !current()) return;
      setResolved({ key, style: projectors[kind](response.data?.recipe_state?.presentation?.surfaces) });
    }).catch(() => { /* An unavailable/unbound map keeps the native default. */ });
    return () => { controller.abort(); stop(); };
  }, [key, kind, needsConfig, open, user?.id, verseId]);
  const style = resolved?.key === key ? resolved.style : null;
  // Reuse Main's existing title adapter with the authoritative recipe role.
  const title = verseTitlePresentation({ payload: { recipeKey: recipeKey || compiled?.recipeKey, identity: {
    ...compiled?.identity, ...supplied,
    fontClass: supplied?.fontClass || packet?.verse?.fontClass || compiled?.identity?.fontClass || getVerseMeta(kind)?.fontClass,
    nativeFontFamily: nativeFont,
  } } });
  return { title, name: verseDisplayName(verse), workFont: style?.['--rdz-work-title-font'] || nativeDefaults.reader };
}
