import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';

test('minimized actual call overlay retains remote audio and its deafen flag', () => {
  const Audio = () => null;
  const Overlay = sourceFunction('main/messages/vc/VcRoomOverlay.jsx','VcRoomOverlay',{
    useState: value=>[value,()=>{}],useEffect:()=>{},useCallback:fn=>fn,useMemo:fn=>fn(),
    useCallDeafen:()=>({deafened:true}),useCallAudioLevels:()=>({output:.25,people:new Map(),muted:new Set()}),RemoteAudioRenderer:Audio,
    React:{createElement:(type,props)=>({type,props})},
  });
  const room={fixture:true},output=Overlay({open:false,room});
  assert.equal(output?.type,Audio);assert.equal(output.props.room,room);assert.equal(output.props.deafened,true);assert.equal(output.props.outputVolume,.25);
});
