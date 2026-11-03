// Only known owner-controlled test account IDs from the pinned server/iPhone/Android receipts.
import fs from 'node:fs';
import {BASE,ro} from './db.mjs';
const out={at:new Date().toISOString(),...await ro('priv',async q=>({
 accounts:await q('SELECT id,username FROM public.rora WHERE id=ANY($1::bigint[]) ORDER BY id',[[28,30,50]]),
 memberships:await q('SELECT user_id,verse_id,subaccount_id,role,status FROM public.verse_memberships WHERE user_id=ANY($1::bigint[]) ORDER BY verse_id,user_id',[[28,30,50]]),
 rooms:await q("SELECT r.id,r.verse_id,r.is_private,r.status,v.status verse_status,v.owner_user_id,v.is_predefined,v.template_key FROM public.verse_chat_rooms r JOIN public.verses v ON v.verse_id=r.verse_id WHERE r.status='active' AND EXISTS(SELECT 1 FROM public.verse_memberships m WHERE m.user_id=50 AND m.verse_id=r.verse_id AND m.status='active') ORDER BY r.verse_id,r.id"),
 roomMemberships:await q('SELECT room_id,user_id,status FROM public.verse_chat_room_members WHERE user_id=ANY($1::bigint[]) ORDER BY room_id,user_id',[[28,30,50]]),
 personas:await q("SELECT id,user_id,versetype,verse_id,deactivated_at IS NOT NULL deactivated,purged_at IS NOT NULL purged FROM public.verse_sub_accounts WHERE user_id=ANY($1::bigint[]) AND (verse_id IS NULL OR verse_id IN (1,2,3,4,293)) ORDER BY user_id,id",[[28,30,50]]),
 benignChannelCandidates:await q("SELECT m.id,m.room_id,m.channel_id,a.user_id,o.id media_id,v.verse_id FROM public.verse_chat_messages m JOIN public.verse_sub_accounts a ON a.id=m.sender_subaccount_id JOIN public.verse_chat_rooms r ON r.id=m.room_id JOIN public.verses v ON v.verse_id=r.verse_id JOIN public.owned_media_objects o ON o.bucket=m.media_storage_bucket AND o.object_key=m.media_storage_object_key WHERE a.user_id=ANY($1::bigint[]) AND m.channel_id IS NOT NULL AND m.content LIKE '[sweep-test]%' ORDER BY m.created_at DESC LIMIT 20",[[28,30,50]])
 }))};
fs.writeFileSync(BASE+'/p0/identities.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
