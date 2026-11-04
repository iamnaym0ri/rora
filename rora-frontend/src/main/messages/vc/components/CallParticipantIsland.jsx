import { Video } from 'lucide-react';
import { CallAvatar } from './CallPersonMedia.jsx';

const handle = person => `@${String(person.username || person.label || person.name || 'Participant').replace(/^@+/, '')}`;

export default function CallParticipantIsland({ people, speakers = people, onPerson, onIsland, islandLabel = 'Return to call', hiddenCameras = [] }) {
  const talking = speakers.filter(person => person.isSpeaking);
  const text = talking.length === 1 ? `${handle(talking[0])} is talking`
    : talking.length === 2 ? `${handle(talking[0])} and ${handle(talking[1])} are talking`
      : talking.length > 2 ? `${handle(talking[0])}, ${handle(talking[1])} and others are talking` : '';
  return <div className="call-participant-cluster">
    <div className="call-participant-island">
      {onIsland ? <button className="call-island-hit" aria-label={islandLabel} onClick={onIsland} /> : null}
      <div className="call-participant-scroll">
        {people.map(person => <button type="button" key={person.sid} className={`call-mini-person${person.isSpeaking ? ' is-speaking' : ''}${hiddenCameras.includes(person.sid) ? ' is-feed-hidden' : ''}`}
          aria-label={person.camOn ? `${hiddenCameras.includes(person.sid) ? 'Show' : 'Video from'} ${person.label || person.name}` : `${person.label || person.name}`}
          onClick={() => onPerson(person)}>
          <CallAvatar person={person} />{person.camOn ? <span className="call-mini-camera"><Video size={18} /></span> : null}
        </button>)}
      </div>
    </div>
    {text ? <div className="call-speaking-caption" aria-live="polite" title={text}>{text}</div> : null}
  </div>;
}
