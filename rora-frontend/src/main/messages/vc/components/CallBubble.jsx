import { resolveCallProfile } from '../lib/vcProfile.js';
import { DEFAULT_PFP_URL, normalizeAvatarSource } from '../../../utils/profileDefaults.js';
import './callScene.css';

export default function CallBubble({ participants = [], profilesByIdentity, onRestore }) {
  const people = participants.map(person => ({ ...person, ...resolveCallProfile(profilesByIdentity, person) }));
  const speakers = people.filter(person => person.isSpeaking).map(person => person.displayName || person.name || 'Participant');
  return <div className="call-floating">
    <button className="call-bubble" aria-label="Return to call" onClick={onRestore}>
      {people.slice(0, 2).map(person => <img key={person.sid} className={person.isSpeaking ? 'is-speaking' : ''} src={normalizeAvatarSource(person.avatar)} alt={person.displayName || person.name || 'Participant'} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = DEFAULT_PFP_URL; }} />)}
    </button>
    {speakers.length ? <span className="call-bubble-speaker">{speakers.slice(0, 2).join(', ')}{speakers.length > 2 ? ' and others' : ''} talking</span> : null}
  </div>;
}
