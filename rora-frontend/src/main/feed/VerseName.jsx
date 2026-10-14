import { getPacketVerseIdentity } from './joinedVerseBundles.js';

export default function VerseName({ packet, presentation }) {
  return <span className={`main-feed-verse-name ${presentation?.title.className || ''}`}
    style={presentation?.title.style}>{getPacketVerseIdentity(packet).verseName}</span>;
}
