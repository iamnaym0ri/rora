import { postMediaView } from '../main/contracts/postAdmission.js';
import InfoLink from '../pages/legal/InfoLink.jsx';

// Inherit the Verse's own typography and colours; no Main surface styling.
export default function VersePostNotice({ post }) {
  const view = postMediaView(post);
  return <div role="status" data-role="verse-post-notice" style={{ padding: 24 }}>
    <p>{view.removed ? 'This post is unavailable.' : 'This post is under review.'}</p>
    {view.guidelines ? <InfoLink to="/community-guidelines" style={{ color: 'inherit', textDecoration: 'underline' }}>Community guidelines</InfoLink> : null}
  </div>;
}
