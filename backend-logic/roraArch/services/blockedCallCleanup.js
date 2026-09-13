import {supabase} from '../../shared/db.js';
import {RoomServiceClient} from 'livekit-server-sdk';
export async function removeBlockedCallParticipants({db=supabase,roomClient=null}={}) {
 const {data,error}=await db.rpc('blocked_call_participants_v1');if(error)throw error;
 if(!data?.length)return {completed:0};
 const env=process.env;
 const url=env.LIVEKIT_URL||env.LIVEKIT_WS_URL;
 if(!roomClient&&(!url||!env.LIVEKIT_API_KEY||!env.LIVEKIT_API_SECRET))throw Object.assign(Error('Call cleanup not configured'),{code:'call_cleanup_unconfigured'});
 const client=roomClient||new RoomServiceClient(url.replace(/^ws/,'http'),env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET,{requestTimeout:10});
 let completed=0;
 for(const row of data){
  const participants=await client.listParticipants(row.room);
  if(participants.some(p=>p.identity===row.identity))await client.removeParticipant(row.room,row.identity);
  completed++;
 }
 return {completed};
}
