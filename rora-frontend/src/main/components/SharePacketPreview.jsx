import { getVerseMeta } from '../utils/verseVisuals.js';
import JoinedFeedPost from '../feed/JoinedFeedPost.jsx';

// Same Main renderer as Joined feed; preview actions belong to the share sheet.
export default function SharePacketPreview({ packet, meta }) {
  return <div className="main-share-packet-preview" inert><JoinedFeedPost packet={packet} meta={meta || getVerseMeta(packet?.verse?.verseKey)} mobileMode staticPreview /></div>;
}
