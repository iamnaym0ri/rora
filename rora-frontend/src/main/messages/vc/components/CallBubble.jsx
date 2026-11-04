import { useState } from 'react';
import { resolveCallProfile } from '../lib/vcProfile.js';
import CallParticipantIsland from './CallParticipantIsland.jsx';
import CallPersonMedia from './CallPersonMedia.jsx';
import useCallDock from '../hooks/useCallDock.js';
import './callScene.css';

export default function CallBubble({ participants = [], profilesByIdentity, onRestore, dockCorner, onDockCorner }) {
  const [selected, setSelected] = useState(null);
  const dock = useCallDock(dockCorner, onDockCorner);
  const people = participants.map(person => { const profile = resolveCallProfile(profilesByIdentity, person); return { ...person, ...profile, label: profile.displayName || person.name || 'Participant' }; });
  const focused = people.find(person => person.sid === selected);
  return <div className={`call-floating call-corner-dock${focused ? ' has-video' : ''}`} {...dock.props}>
    {focused ? <button className="call-mini-video" aria-label="Return to full call" onClick={onRestore}><CallPersonMedia person={focused} /><span>{focused.label}</span></button> : null}
    <CallParticipantIsland people={focused && people.length > 1 ? people.filter(person => person.sid !== focused.sid) : people} speakers={people}
      islandLabel={focused ? 'Collapse video preview' : 'Return to call'}
      onIsland={() => focused ? setSelected(null) : onRestore?.()}
      onPerson={person => person.camOn ? setSelected(person.sid === focused?.sid ? null : person.sid) : focused ? setSelected(null) : onRestore?.()} />
  </div>;
}
