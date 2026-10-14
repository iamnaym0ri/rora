import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router';
import AccountStateScreen from '/src/components/AccountStateScreen.jsx';
import {resolveAccountState, clearsAccountScope} from '/src/main/contracts/accountState.js';
import {resolveGateDecision} from '/src/main/contracts/accountGate.js';

function Fixture() {
  const [input,setInput]=useState({status:503,code:'database_unavailable'});
  const [retries,setRetries]=useState(0);
  const probe=input.success?{settled:true,user:{id:30}}:{settled:true,failure:input.transport?{}:{response:{status:input.status,data:{code:input.code}}},lastKnownUser:input.warm?{id:30}:null};
  const state=resolveAccountState({probe,legalKnown:true,legalStatus:{acceptedAll:true}});
  const gate=resolveGateDecision(state,{currentPath:'/app'});
  window.__availabilityProbe={setInput,projection:()=>({status:state.status,code:state.code,gate:gate.kind,clear:clearsAccountScope(state.status),user:state.user?.id??null,retries})};
  return <><output data-testid="projection">{JSON.stringify(window.__availabilityProbe.projection())}</output>
    {gate.kind==='offline'||gate.kind==='restricted'?<AccountStateScreen status={state.status} code={state.code} onRetry={async()=>setRetries(n=>n+1)} onSignOut={()=>{throw Error('Unexpected sign-out')}}/>:
    <main>{gate.kind==='render'?'Existing authorized content':gate.kind}</main>}</>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><Fixture/></MemoryRouter>);
