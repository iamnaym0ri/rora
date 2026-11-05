import { useState, useEffect, useRef } from 'react';
import { DEFAULT_CALL_VOLUME, callAudioKey, clampCallVolume } from '../lib/callAudioLevels.js';

const initial = room => ({ room, output: DEFAULT_CALL_VOLUME, people: new Map(), muted: new Set() });
export default function useCallAudioLevels(room) {
  const owner = useRef(room);
  useEffect(() => { owner.current = room; return () => { owner.current = null; }; }, [room]);
  const [stored, setStored] = useState(() => initial(room));
  // Derive the fresh room synchronously; old settings never leak for a frame.
  const state = stored.room === room ? stored : initial(room);
  const change = update => { if (owner.current !== room) return; setStored(previous => update(previous.room === room ? previous : initial(room))); };
  return {
    output: state.output, people: state.people, muted: state.muted,
    setOutput: value => change(previous => ({ ...previous, output: clampCallVolume(value) })),
    setPerson: (person, value) => change(previous => ({ ...previous, people: new Map(previous.people).set(callAudioKey(person), clampCallVolume(value)) })),
    togglePerson: person => change(previous => {
      const muted = new Set(previous.muted), key = callAudioKey(person);
      if (muted.has(key)) muted.delete(key); else muted.add(key);
      return { ...previous, muted };
    }),
  };
}
