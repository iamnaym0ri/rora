import { useContext, useEffect, useState } from 'react';
import { BookOpen, ImageOff } from 'lucide-react';
import { AuthContext } from '../../../authContext.js';
import axios from '../../../axios.jsx';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { useProtectedMedia } from '../../../platform/useProtectedMedia.js';
import { workImageSrc } from '../../../blocks/features/showcase/showcaseImage.js';
import { isImageMime, isImageUrl, normalizeAttachmentRows } from '../lib/messageNormalize.js';
import { lookIntoWorkCoordinate, lookIntoWorkProjection } from '../lib/lookIntoWorkPreview.js';

function PreviewImage({ src, title }) {
  const media = useProtectedMedia(src);
  const [decoded, setDecoded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed || ['error', 'unsupported'].includes(media.state)) {
    return <span className="main-work-preview-fallback"><ImageOff size={22} aria-hidden="true" /><small>Image unavailable</small></span>;
  }
  return <>
    {!decoded ? <span className="main-work-preview-fallback" role="status">Loading image…</span> : null}
    {media.url ? <img src={media.url} alt={title} referrerPolicy="no-referrer" data-decoded={decoded}
      onLoad={event => { if (event.currentTarget.naturalWidth > 0) setDecoded(true); else setFailed(true); }}
      onError={() => setFailed(true)} /> : null}
  </>;
}

function WorkPreview({ target, coordinate, accountId }) {
  const [read, setRead] = useState({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { path, recipe, verseId, workId } = coordinate || {};
  useEffect(() => {
    if (!path || !accountId || String(nativeSessionBoundary.account()) !== String(accountId)) return undefined;
    const controller = new AbortController();
    const generation = nativeSessionBoundary.capture();
    const current = () => !controller.signal.aborted && nativeSessionBoundary.current(generation);
    const unsubscribe = nativeSessionBoundary.onReset(() => { controller.abort(); setRead({ status: 'unavailable' }); });
    setRead({ status: 'loading' });
    axios.get(path, { signal: controller.signal }).then(response => {
      if (!current()) return;
      const work = lookIntoWorkProjection({ recipe, verseId, workId }, response.data?.work);
      setRead(work ? { status: 'ready', work } : { status: 'unavailable' });
    }).catch(error => {
      if (!current()) return;
      const status = Number(error?.response?.status || 0);
      setRead({ status: 'unavailable', retry: ![400, 401, 403, 404, 429].includes(status) });
    });
    return () => { controller.abort(); unsubscribe(); };
  }, [path, recipe, verseId, workId, accountId, attempt]);

  const reader = coordinate?.recipe === 'reader';
  const detail = target?.native || {};
  const work = read.work;
  const title = work?.title || target?.title || 'Untitled work';
  const image = reader ? normalizeAttachmentRows(work?.media).find(item => item.url
    && (item.type === 'image' || isImageMime(item.type) || isImageUrl(item.url)))?.url : workImageSrc(work?.image);
  const unavailable = !path || !accountId || read.status === 'unavailable';
  return <section className={`main-native-conversation-context main-work-preview ${reader ? 'is-reader' : 'is-showcase'}`} aria-label="Work preview" data-work-path={path}>
    <div className="main-work-preview-media">
      {image ? <PreviewImage key={image} src={image} title={title} /> : <span className="main-work-preview-fallback">
        {reader && !unavailable ? <BookOpen size={22} aria-hidden="true" /> : <ImageOff size={22} aria-hidden="true" />}
        <small>{unavailable ? 'Preview unavailable' : read.status === 'loading' ? 'Loading preview…' : reader ? 'Text work' : 'Image unavailable'}</small>
      </span>}
    </div>
    <div className="main-work-preview-copy">
      <span className="main-native-context-kicker">{work?.kicker || (reader ? detail.topic || detail.sourceLabel || 'Reader work' : [detail.medium, detail.year].filter(Boolean).join(' · ') || 'Showcase work')}</span>
      <h4>{title}</h4>
      {!unavailable && (work?.detail || (reader ? detail.excerpt : detail.statement)) ? <p>{work?.detail || (reader ? detail.excerpt : detail.statement)}</p> : null}
      {read.retry ? <button type="button" className="main-inline-btn" onClick={() => setAttempt(value => value + 1)}>Try again</button> : null}
    </div>
  </section>;
}

export default function LookIntoWorkPreview({ target }) {
  const accountId = useContext(AuthContext)?.user?.id;
  const coordinate = lookIntoWorkCoordinate(target);
  return <WorkPreview key={`${accountId}:${coordinate?.path || 'unavailable'}`} {...{ target, coordinate, accountId }} />;
}
