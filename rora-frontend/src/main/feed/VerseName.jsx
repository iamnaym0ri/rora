import { getPacketVerseIdentity } from './joinedVerseBundles.js';
import { verseDisplayName } from '../utils/verseDisplay.js';

export default function VerseName({ packet, presentation }) {
  return <span className={`main-feed-verse-name ${presentation?.title.className || ''}`}
    style={presentation?.title.style}>{presentation?.name || verseDisplayName(getPacketVerseIdentity(packet))}</span>;
}
