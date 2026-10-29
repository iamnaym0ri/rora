import toast from 'react-hot-toast';
import InfoLink from '../pages/legal/InfoLink.jsx';

export function showTextScreeningNotice(outcome) {
  // Both the native notice host and the web Toaster render inside the router.
  // InfoLink keeps the composer mounted during a guidelines visit.
  toast.error(<span>{outcome.message}{outcome.guidelinesPath && <><br /><InfoLink to="/community-guidelines" onClick={() => toast.dismiss('content-screening')}>Community guidelines</InfoLink></>}</span>, { id: 'content-screening', duration: 10000 });
}
