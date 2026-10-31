import InfoLink from '../../../pages/legal/InfoLink.jsx';
import { MEDIA_REMOVED_MESSAGE } from '../lib/admissionState.js';

export default function MediaRemoval({ guidelines = false }) {
  return <div className="main-chat-row-status" role="status">
    <span>{MEDIA_REMOVED_MESSAGE}</span>
    {guidelines && <> <InfoLink to="/community-guidelines">Community guidelines</InfoLink></>}
  </div>;
}
