import { useEffect, useState } from 'react';
import { actorAvatar, actorId, actorName, avatarUrl } from './activityModel.js';

export default function ActivityAvatar({ actor = {}, loadActor }) {
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState('');
  const id = actorId(actor);
  const source = avatarUrl(actorAvatar(profile || actor), import.meta.env.VITE_API_BASE_URL || window.location.origin);
  const needsProfile = !source || failed === source;

  useEffect(() => {
    if (!needsProfile || !id) return undefined;
    let alive = true;
    loadActor(id).then(value => { if (alive && value) setProfile(value); });
    return () => { alive = false; };
  }, [id, loadActor, needsProfile]);

  const name = actorName(profile || actor);
  return source && failed !== source
    ? <img src={source} alt={`${name}'s profile picture`} loading="lazy" draggable={false} onError={() => setFailed(source)} />
    : <span className="activity-avatar-fallback" role="img" aria-label={`${name}'s profile picture unavailable`}>{name.slice(0, 1).toUpperCase()}</span>;
}
