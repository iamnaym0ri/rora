import { useContext } from 'react';
import { VerseContext } from '../../verseContext.js';
import axios from '../../axios.jsx';
import useCommandRead from '../../commands/pages/useCommandRead.js';
import { contentPolicyId, readContentPolicy, readPublicImagePolicy } from './contentPolicy.js';

export default function useImageSavePolicy(explicitVerseId, enabled = true, paused = false, publicShowcaseSlug = null) {
  const context = useContext(VerseContext);
  // undefined inherits a Verse; explicit null is Main. An unresolved Verse
  // uses 0, never the Main allowance or a guessed default-true policy.
  const verseId = explicitVerseId === undefined ? (context ? context.verseId || 0 : null) : explicitVerseId;
  const id = contentPolicyId(verseId);
  const publicWall = typeof publicShowcaseSlug === 'string' && publicShowcaseSlug.trim().length > 0;
  const path = `/verses/${id}/content-policy`;
  const publicPath = `/verses/showcase/public/${encodeURIComponent(publicShowcaseSlug)}/wall`;
  const readFresh = async (signal) => {
    if (publicWall) return (await axios.get(publicPath, { signal, timeout: 15000, roraLocalVerseRead: true,
      params: { limit: 1, imagePolicyRead: Date.now() }, headers: { 'Cache-Control': 'no-cache' },
    })).data;
    return (await axios.get(path, { signal, timeout: 15000, roraLocalVerseRead: true })).data;
  };
  const read = useCommandRead(`content-policy:${verseId}:public:${publicShowcaseSlug}`, async ({ signal }) => {
    const data = await readFresh(signal);
    return publicWall ? readPublicImagePolicy(data) : readContentPolicy(data, id);
  }, enabled && (publicShowcaseSlug !== null ? publicWall : id !== null), paused);
  return { ...read, verseId, path, readFresh, allowed: (publicShowcaseSlug === null && verseId === null) || (read.state === 'ready' && read.data?.allowImageSave === true),
    restricted: read.state === 'ready' && read.data?.allowImageSave === false };
}
