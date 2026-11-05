/* eslint-disable react-refresh/only-export-components */
// Local browser fixture: generated tones and real LiveKit RemoteAudioTrack,
// no microphone, camera, network, auth, RTC connection or other person's media.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { RemoteAudioTrack } from 'livekit-client';
import VcRoomOverlay from '../../src/main/messages/vc/VcRoomOverlay.jsx';
function AudioCheck() {
  const [room, setRoom] = useState(null), [open, setOpen] = useState(true);
  useEffect(() => () => window.__callAudioProbe?.dispose(), []);
  const start = async () => {
    const capture = new AudioContext(), playback = new AudioContext(), sources = [];
    await Promise.all([capture.resume(), playback.resume()]);
    const listeners = new Map(), remoteParticipants = new Map();
    const localParticipant = { sid:'local',identity:'Alex',isLocal:true,name:'Alex',isMicrophoneEnabled:true,
      publishData:async()=>{},setMicrophoneEnabled:async value=>{localParticipant.isMicrophoneEnabled=value;} };
    const next = { options:{webAudioMix:true},state:'connected',remoteParticipants,localParticipant,
      on(e,fn){if(!listeners.has(e))listeners.set(e,new Set());listeners.get(e).add(fn);},off(e,fn){listeners.get(e)?.delete(fn);},startAudio:()=>playback.resume() };
    for(const [index, name] of ['David','Earl'].entries()) {
      const oscillator = capture.createOscillator(), gain = capture.createGain(), destination = capture.createMediaStreamDestination();
      oscillator.frequency.value=220+index*220; gain.gain.value=.015; oscillator.connect(gain).connect(destination);oscillator.start();sources.push(oscillator);
      const track = new RemoteAudioTrack(destination.stream.getAudioTracks()[0],name,undefined,playback);
      const person = {sid:name,identity:name,name,audioTrackPublications:new Map([[name,{track,isSubscribed:true}]])};remoteParticipants.set(name,person);
    }
    window.__callAudioProbe={room:next,read:()=>[...remoteParticipants.values()].map(person=>{const track=person.audioTrackPublications.get(person.sid).track;return {identity:person.identity,volume:track.getVolume(),webAudioGain:track.gainNode?.gain.value,elementMuted:track.attachedElements[0]?.muted,elements:track.attachedElements.length};}),dispose:()=>{sources.forEach(s=>s.stop());void capture.close();void playback.close();}};
    setRoom(next);
  };
  const people = room ? [room.localParticipant,...room.remoteParticipants.values()].map(p=>({...p,camOn:false,isMuted:p.isLocal ? !p.isMicrophoneEnabled:false})) : [];
  return <div style={{height:'100dvh'}}>{!room ? <button onClick={start}>Start audio probe</button> : <>
    <VcRoomOverlay open={open} room={room} roomStatus="connected" participants={people} callTitle="Audio check" mediaState={{micEnabled:true,camEnabled:false}} onClose={()=>setOpen(false)} onLeave={()=>setOpen(false)} />
    {!open ? <button onClick={()=>setOpen(true)}>Restore audio check</button> : null}
  </>}</div>;
}
createRoot(document.getElementById('root')).render(<AudioCheck />);
