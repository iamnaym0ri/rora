import { getVerseMeta } from '../utils/verseVisuals.js';
import JoinedFeedPost from '../feed/JoinedFeedPost.jsx';
import { MainPreviewScope } from '../useMain.js';

// The share sheet also opens inside a Verse, outside MainProvider (2.2.19k F1).
// A static preview acts for no one, so it needs no account.
const STATIC_PREVIEW_MAIN = Object.freeze({ user: null });

// Same Main renderer as Joined feed; preview actions belong to the share sheet.
export default function SharePacketPreview({ packet, meta }) {
  return <MainPreviewScope.Provider value={STATIC_PREVIEW_MAIN}>
    <div className="main-share-packet-preview" inert><JoinedFeedPost packet={packet} meta={meta || getVerseMeta(packet?.verse?.verseKey)} mobileMode staticPreview /></div>
  </MainPreviewScope.Provider>;
}
