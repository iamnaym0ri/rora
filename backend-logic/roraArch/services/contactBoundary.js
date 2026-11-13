import {checkDirectMessagePolicy,cachedMinorModeFor} from '../contracts/directMessagePolicy.js';
import {supabase} from '../../shared/db.js';
import {isBlocked} from '../models/blockModel.js';
export async function filterContactContent(items,viewerId,kind,getId=item=>item.id,db=supabase) {
 if(!viewerId||!items?.length)return items||[]; // Public content stays public anonymously.
 const allowed=new Set();
 for(let start=0;start<items.length;start+=200){
  const {data,error}=await db.rpc('allowed_contact_content_v1',{p_viewer:Number(viewerId),p_kind:kind,p_ids:items.slice(start,start+200).map(item=>String(getId(item)))});
  if(error)throw Object.assign(new Error('Contact permissions unavailable'),{code:'contact_authority_unavailable'});
  for(const id of data||[])allowed.add(String(id));
 }
 return items.filter(item=>allowed.has(String(getId(item))));
}
export async function assertContactUsers(actorId,targets,check=isBlocked) {
 for(const id of [...new Set(targets.map(Number))]){
  if(!Number.isSafeInteger(id)||id<=0)throw Object.assign(new Error('Contact permissions unavailable'),{code:'contact_authority_unavailable',status:503});
  if(id!==Number(actorId)&&await check(actorId,id))throw Object.assign(new Error('Contact is unavailable'),{code:'blocked_contact',status:403});
 }
}
export async function assertContactPersonas(actorId,personaIds,db=supabase,check=isBlocked) {
 const ids=[...new Set(personaIds.map(Number))];if(!ids.length)return;
 const {data,error}=await db.from('verse_sub_accounts').select('id,user_id').in('id',ids);
 if(error||data?.length!==ids.length)throw Object.assign(new Error('Contact permissions unavailable'),{code:'contact_authority_unavailable',status:503});
 await assertContactUsers(actorId,data.map(row=>row.user_id),check);
}

// Verse direct messages: each other member account's own setting, and the 16-6 follow rule between the actor's
// persona and each other persona, in both directions (PS-SAFE-API-014 v2: a teen's persona follows the other
// persona). For an adult recipient whose audience is "friends" (or unset), a Verse follow in either direction meets
// it, as does a Main friendship (release 2.2.17, owner item 7). One rules read per account. Fails closed.
export async function assertDirectMessagePersonas(actorId,personaIds,db=supabase,policy=checkDirectMessagePolicy){
 const ids=[...new Set(personaIds.map(Number))];
 const {data,error}=await db.from('verse_sub_accounts').select('id,user_id,acc_settings').in('id',ids);
 if(error||data?.length!==ids.length)throw Object.assign(Error('Contact permissions unavailable'),{code:'contact_authority_unavailable',status:503});
 const mine=data.filter(row=>Number(row.user_id)===Number(actorId)),others=data.filter(row=>Number(row.user_id)!==Number(actorId));
 if(others.length&&!mine.length)throw Object.assign(Error('Contact permissions unavailable'),{code:'contact_authority_unavailable',status:503});
 const rulesFor=cachedMinorModeFor();
 for(const row of others)for(const me of mine){
  const decision=await policy(Number(row.user_id),Number(actorId),{scope:'verse',requester:{userId:Number(actorId),ref:me},other:{userId:Number(row.user_id),ref:row},rulesFor});
  if(!decision.allowed)throw Object.assign(Error(decision.reason),{code:'dm_policy_blocked',status:403});
 }
}
