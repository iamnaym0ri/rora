import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import axios from '../axios.jsx';
import { useAuth } from '../useAuth.js';
import { withNextQuery } from '../main/utils/authNext.js';
import { contentSharePath, contentDestination } from '../platform/contentLinks.js';

export default function ContentShareLanding() {
  const { type, id } = useParams();
  const { user, loading } = useAuth();
  const location = useLocation(), navigate = useNavigate();
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const path = contentSharePath(`/s/${type}/${encodeURIComponent(id || '')}`);
  useEffect(() => {
    if (loading) return;
    if (!path) { setError('This link is incomplete.'); return; }
    // No public content resolution before authentication, including profiles.
    if (!user) { navigate(withNextQuery('/register', path), { replace: true, state: location.state }); return; }
    const controller = new AbortController();
    setError('');
    const open = async () => {
      const share = ['verse', 'post'].includes(type) ? (await axios.get(`/api/share/resolve/${type}/${id}`, { signal: controller.signal })).data?.share : null;
      const destination = contentDestination(type, encodeURIComponent(id), share);
      if (!destination) throw Error('Invalid shared destination');
      if (!controller.signal.aborted) navigate(destination, { replace: true, state: { ...location.state, contentSharePath: path } });
    };
    void open().catch(() => { if (!controller.signal.aborted) setError('We couldn’t open this link. Please try again.'); });
    return () => controller.abort();
  }, [type, id, path, user, loading, navigate, location.state, attempt]);
  return <main className="main-content-link-state" aria-live="polite">
    {error ? <><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Try again</button></> : <p>Opening Rora…</p>}
  </main>;
}
