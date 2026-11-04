import { useContext } from 'react';
import { VerseContext } from '../../verseContext.js';
import axios from '../../axios.jsx';
import useCommandRead from '../../commands/pages/useCommandRead.js';
import { contentPolicyId, readContentPolicy } from './contentPolicy.js';

export default function useImageSavePolicy(explicitVerseId, enabled = true, paused = false) {
  const context = useContext(VerseContext);
  // undefined inherits a Verse; explicit null is Main. An unresolved Verse
  // uses 0, never the Main allowance or a guessed default-true policy.
  const verseId = explicitVerseId === undefined ? (context ? context.verseId || 0 : null) : explicitVerseId;
  const id = contentPolicyId(verseId);
  const path = `/verses/${id}/content-policy`;
  const read = useCommandRead(`content-policy:${verseId}`, async ({ signal }) => {
    const { data } = await axios.get(path, { signal, timeout: 15000, roraLocalVerseRead: true });
    return readContentPolicy(data, id);
  }, enabled && id !== null, paused);
  return { ...read, verseId, path, allowed: verseId === null || (read.state === 'ready' && read.data?.allowImageSave === true),
    restricted: read.state === 'ready' && read.data?.allowImageSave === false };
}
