import { Video } from 'lucide-react';
import { useRef } from 'react';
import useCallTileMotion from '../hooks/useCallTileMotion.js';
import { CallMuteBadge, callAvatarState } from './CallParticipantStatus.jsx';
import { CallAvatar } from './CallPersonMedia.jsx';

export default function CallParticipantIsland({ people, onPerson, onIsland, islandLabel = 'Return to call', hiddenCameras = [] }) {
  const strip = useRef(null);
  useCallTileMotion(strip, people.map(person => person.sid).join('|'));
  const shown = Math.min(4, people.length);
  return <div className="call-participant-cluster">
    <div className="call-participant-island" style={{ width: 12 + shown * 32 + Math.max(0, shown - 1) * 4 }}>
      {onIsland ? <button className="call-island-hit" aria-label={islandLabel} onClick={onIsland} /> : null}
      <div className="call-participant-scroll" ref={strip}>
        {people.map(person => <button type="button" key={person.sid} data-person-sid={person.sid} className={`call-mini-person${callAvatarState(person)}${hiddenCameras.includes(person.sid) ? ' is-feed-hidden' : ''}`}
          aria-label={person.camOn ? `${hiddenCameras.includes(person.sid) ? 'Show' : 'Video from'} ${person.label || person.name}` : `${person.label || person.name}`}
          onClick={() => onPerson(person)}>
          <CallAvatar person={person} />{person.camOn ? <span className="call-mini-camera"><Video size={18} /></span> : null}<CallMuteBadge person={person} />
        </button>)}
      </div>
    </div>
  </div>;
}
