import axios from '../../axios.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { buildSavePayload } from '../contracts/contentPacket.js';
import { getPacketFeedPresentation, getPacketVerseIdentity } from '../feed/joinedVerseBundles.js';
import { sharedPostReadPath, validateSharedPostRead } from '../messages/lib/sharedPostRead.js';

const flights = new Set(), uncertain = new Set();
nativeSessionBoundary.onReset(() => { flights.clear(); uncertain.clear(); });

// A profile owner's Saved snapshot is not the current viewer's save state.
// Read the viewer's packet before changing it; an uncertain toggle gets a
// read-only recovery on the next tap, never another blind toggle.
export async function changeSavedPost(packet, viewerId, saved, onConfirmed) {
  const id = String(packet?.content?.contentId || '');
  const key = `${nativeSessionBoundary.capture()}:${id}:${packet?.content?.contentType}`;
  const owns = recoveryOwner(viewerId);
  if (!owns() || flights.has(key)) return;
  flights.add(key);
  try {
    const { data } = await axios.get(sharedPostReadPath({ contentId: id }));
    if (!owns()) return;
    validateSharedPostRead(data, id);
    if (data.access !== 'member' || typeof data.packet?.meta?.isSaved !== 'boolean') throw Error('Save state unavailable');
    const current = data.packet;
    if (uncertain.has(key) || current.meta.isSaved === saved) {
      uncertain.delete(key);
      onConfirmed(current, current.meta.isSaved);
      return;
    }
    const { verseId } = getPacketVerseIdentity(current);
    uncertain.add(key);
    const response = getPacketFeedPresentation(current).recipeKey === 'reader' && verseId
      ? await axios.put(`/verses/${encodeURIComponent(verseId)}/reader/works/${encodeURIComponent(id)}/save`, { saved })
      : await axios.post('/rora/main/saved/toggle', buildSavePayload(current));
    if (!owns()) return;
    if (typeof response.data?.saved !== 'boolean') throw Error('Save acknowledgment missing');
    uncertain.delete(key);
    onConfirmed(current, response.data.saved);
  } catch (error) {
    if (!owns()) return;
    if ([400, 403, 404, 409, 422, 429].includes(error?.response?.status)) uncertain.delete(key);
    throw error;
  } finally { flights.delete(key); }
}
