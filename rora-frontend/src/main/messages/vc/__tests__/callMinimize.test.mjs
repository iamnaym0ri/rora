import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';

test('minimized actual call overlay retains remote audio and its deafen flag', () => {
  const Audio = () => null;
  const Overlay = sourceFunction('main/messages/vc/VcRoomOverlay.jsx','VcRoomOverlay',{
    useState: value=>[value,()=>{}],useEffect:()=>{},useCallback:fn=>fn,useMemo:fn=>fn(),
    useSharedCallTitle:()=>({title:'Call'}),useCallInputGain:()=>({level:.75}),CallScene:()=>null,CallBubble:()=>null,Volume2:()=>null,VcChatPanel:()=>null,
    useCallDeafen:()=>({deafened:true,peers:new Map()}),useCallAudioLevels:()=>({output:.25,people:new Map(),muted:new Set()}),RemoteAudioRenderer:Audio,
    React:{Fragment:'fragment',createElement:(type,props,...children)=>({type,props,children})},
  });
  const room={fixture:true},output=Overlay({open:false,room});
  const find = node => node?.type === Audio ? node : node?.children?.map(find).find(Boolean);
  const audio = find(output); assert.ok(audio); assert.equal(audio.props.room,room);assert.equal(audio.props.deafened,true);assert.equal(audio.props.outputVolume,.25);
});
