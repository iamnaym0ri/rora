import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { obtainStepUpToken } from '../lib/stepUp.js';
import InlineStepUpPanel from './InlineStepUpPanel.jsx';
import { usePortal } from '../portal/PortalContext.jsx';
export default function TaskContactLookup(){
 const {can}=usePortal();const allowed=can('lookup_user_contact');
 const [enabled,setEnabled]=useState(false),[task,setTask]=useState(''),[user,setUser]=useState(''),[contact,setContact]=useState(null),[open,setOpen]=useState(false);
 useEffect(()=>{if(allowed)api.get('/users/contact-availability').then(r=>setEnabled(r.available===true)).catch(()=>setEnabled(false));},[allowed]);
 if(!allowed)return null;
 return <section className="form-panel form-panel--compact"><h2>Task contact lookup</h2>
 {!enabled?<p className="screen-note">Contact lookup is paused pending its purpose and access approval. General search does not expose email addresses.</p>:<>
 <label className="field"><span>Assigned task</span><input value={task} onChange={e=>{setTask(e.target.value);setContact(null);}} autoComplete="off" /></label>
 <label className="field"><span>Account ID or exact email in this task</span><input value={user} onChange={e=>{setUser(e.target.value);setContact(null);}} autoComplete="off" /></label>
 <button className="button button--ghost" onClick={()=>setOpen(true)} disabled={!task||!user}>Verify and look up</button>
 {open?<InlineStepUpPanel title="Verify this contact task" confirmLabel="Look up contact" onCancel={()=>setOpen(false)} onSubmit={async credentials=>{
  const stepUpToken=await obtainStepUpToken(credentials);const result=await api.post('/users/contact-lookup',{taskId:task,...(user.includes('@')?{email:user.trim()}:{userId:Number(user)}),stepUpToken});setContact(result.contact);setOpen(false);
 }}/>:null}
 {contact?<p role="status">{contact.email}<button className="button button--ghost" onClick={()=>setContact(null)}>Hide</button></p>:null}
 </>}</section>;
}
