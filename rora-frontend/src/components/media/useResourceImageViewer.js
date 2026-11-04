import { useCallback, useContext, useEffect, useState } from 'react';
import { AuthContext } from '../../authContext.js';

// Selection holds coordinates only. The mounted viewer owns the access read,
// so closing it cannot leave an asynchronous window.open waiting to fire.
export default function useResourceImageViewer(verseId, ownerScope) {
  const { user } = useContext(AuthContext) || {};
  const scope = `${user?.id}:${verseId}:${ownerScope}`;
  const [selection, setSelection] = useState(null);
  useEffect(() => { setSelection(null); }, [scope]);
  const open = useCallback(resource => setSelection({ scope, resourceId: resource.id, name: resource.title || 'Image' }), [scope]);
  return { open, viewerProps: selection?.scope === scope ? {
    verseId: verseId || 0, resourceId: selection.resourceId, name: selection.name, onClose: () => setSelection(null),
  } : null };
}
