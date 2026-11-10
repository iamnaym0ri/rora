import { SwitchCamera, Video } from 'lucide-react';
import { useRef, useState } from 'react';
import useCallTileMotion from '../hooks/useCallTileMotion.js';
import { CallMuteBadge, callAvatarState } from './CallParticipantStatus.jsx';
import { CallAvatar } from './CallPersonMedia.jsx';

// flip (call screen, own camera on): { facing: 'user'|'environment', run, disabled } -> a camera flip button, the same
// size as the avatars, always at the island's right end (owner, 10 Nov 2026).
export default function CallParticipantIsland({ people, onPerson, onIsland, islandLabel = 'Return to call', hiddenCameras = [], flip = null }) {
  const strip = useRef(null);
  const [flipping, setFlipping] = useState(false);
  useCallTileMotion(strip, people.map(person => person.sid).join('|'));
  const shown = Math.min(4, people.length);
  return <div className="call-participant-cluster">
    <div className={`call-participant-island${flip ? ' has-flip' : ''}`} style={{ width: 12 + shown * 32 + Math.max(0, shown - 1) * 4 + (flip ? 36 : 0) }}>
      {onIsland ? <button className="call-island-hit" aria-label={islandLabel} onClick={onIsland} /> : null}
      <div className="call-participant-scroll" ref={strip}>
        {people.map(person => <button type="button" key={person.sid} data-person-sid={person.sid} className={`call-mini-person${callAvatarState(person)}${hiddenCameras.includes(person.sid) ? ' is-feed-hidden' : ''}`}
          aria-label={person.camOn ? `${hiddenCameras.includes(person.sid) ? 'Show' : 'Video from'} ${person.label || person.name}` : `${person.label || person.name}`}
          onClick={() => onPerson(person)}>
          <CallAvatar person={person} />{person.camOn ? <span className="call-mini-camera"><Video size={18} /></span> : null}<CallMuteBadge person={person} />
        </button>)}
      </div>
      {flip ? <button type="button" className="call-flip-camera" data-role="call-flip-camera"
        aria-label={flip.facing === 'environment' ? 'Switch to the front camera' : 'Switch to the back camera'}
        aria-pressed={flip.facing === 'environment'} disabled={flip.disabled || flipping}
        onClick={() => { setFlipping(true); void Promise.resolve().then(flip.run).finally(() => setFlipping(false)); }}>
        <SwitchCamera size={17} strokeWidth={2} aria-hidden="true" />
      </button> : null}
    </div>
  </div>;
}
