import { useCallback, useEffect, useRef, useState } from 'react';
import { useProtectedMedia } from '../../platform/useProtectedMedia.js';
import useReducedMotion from '../../pages/auth/useReducedMotion.js';
import { overviewMediaSources, overviewPanelSources } from '../utils/overviewMedia.js';
import { resolveMediaUrl } from '../../blocks/features/showcase/showcaseMedia.js';
import './overviewVerseBackground.css';

function StillFrame({ src, onError }) {
  const canvas = useRef(null);
  useEffect(() => {
    let live = true;
    const image = new Image();
    image.onload = () => {
      if (!live || !canvas.current) return;
      const context = canvas.current.getContext('2d');
      if (!context || !image.naturalWidth || !image.naturalHeight) { onError(); return; }
      // One bounded decorative frame; no export or cross-origin byte extraction.
      const scale = Math.max(360 / image.naturalWidth, 180 / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      context.drawImage(image, (360 - w) / 2, (180 - h) / 2, w, h);
      image.onload = null; image.onerror = null; image.src = '';
    };
    image.onerror = () => { if (live) onError(); };
    image.src = src;
    return () => { live = false; image.onload = null; image.onerror = null; image.src = ''; };
  }, [src, onError]);
  return <canvas ref={canvas} width={360} height={180} />;
}

function Background({ banner, hero, reduced }) {
  const [failed, setFailed] = useState([]);
  // Motion preference freezes the selected artwork; it must not turn a
  // configured GIF into a black card simply because there is no second image.
  const candidates = [banner, hero];
  const source = candidates.find(value => value && !failed.includes(value)) || '';
  const media = useProtectedMedia(source);
  const unavailable = media.state === 'error' || media.state === 'unsupported';
  // A late error belongs to its original source, never to the fallback image
  // that may already have replaced it (WebKit can deliver both asynchronously).
  const fail = useCallback(() => {
    if (source) setFailed(old => old.includes(source) ? old : [...old, source]);
  }, [source]);
  useEffect(() => { if (unavailable) fail(); }, [unavailable, source, fail]);
  return <span className="main-overview-verse-background" aria-hidden="true"
    data-banner-state={!banner ? 'absent' : failed.includes(banner) ? 'unavailable' : reduced ? 'reduced-motion' : 'configured'}
    data-media-state={source ? unavailable ? 'unavailable' : media.state : failed.length ? 'unavailable' : 'absent'}>
    {source && media.url && !unavailable ? reduced
      ? <StillFrame key={source} src={media.url} onError={fail} />
      : <img key={source} src={media.url} alt="" onError={fail} decoding="async" /> : null}
  </span>;
}

export default function OverviewVerseBackground({ row, payload, accountId, panel = false }) {
  const reduced = useReducedMotion();
  // Release 2.2.19g (owner): the selected Verse's panel paints its own hero; the
  // Verse's card in the row above keeps the banner. The one source goes in
  // `banner`, the slot the renderer tries first.
  const { banner, hero } = panel
    ? { banner: overviewPanelSources(row, payload).background, hero: '' }
    : overviewMediaSources(row, payload);
  const sources = { banner: resolveMediaUrl(banner), hero: resolveMediaUrl(hero) };
  return <Background key={`${accountId}:${row?.verseId}:${row?.id}:${sources.banner}:${sources.hero}:${reduced}`}
    {...sources} reduced={reduced} />;
}
