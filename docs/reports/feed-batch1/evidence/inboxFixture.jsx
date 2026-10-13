import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import MainInboxOverlay from '../../../src/main/components/MainInboxOverlay.jsx';
let root,host;
export function mount(){
  root?.unmount(); host?.remove();
  host=document.createElement('div');document.querySelector('.main-shell-root').append(host);
  window.__feedInbox={reads:0,refreshes:0,ok:true};
  function Fixture(){
    const [open,setOpen]=useState(true);const [error,setError]=useState('');
    const wait=()=>new Promise(r=>setTimeout(r,550));
    const probe=window.__feedInbox;
    return <MainInboxOverlay open={open} mobileMode filter="all" unreadCount={4} error={error}
      events={[{id:'event:1',type:'friend_request',created_at:new Date().toISOString(),actor:{username:'Mock person'},title:'Mock event',status:'unread'}]}
      onClose={()=>setOpen(false)}
      onMarkAllRead={async()=>{probe.reads++;await wait();if(!probe.ok)setError('Mock request failed');return probe.ok;}}
      onRefresh={async()=>{probe.refreshes++;await wait();}}
    />;
  }
  root=createRoot(host);root.render(<Fixture/>);
}
