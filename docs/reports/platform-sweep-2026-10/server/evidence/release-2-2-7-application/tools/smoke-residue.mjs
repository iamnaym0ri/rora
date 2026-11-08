// Release 2.2.7 smoke residue read (READ ONLY, rolled back; counts and states only): the two staged objects of the
// reversed [sweep-test] post, by their recorded sha256, owner 28.
import fs from 'node:fs';import {ro,save,BASE} from './db.mjs';
const fx=JSON.parse(fs.readFileSync(BASE+'/smoke/fixtures.json'));const shas=fx.post.sources.map(s=>s.sha256);
const r=await ro('operator',async q=>({
 stages:await q(`SELECT status,count(*)::int n FROM public.media_upload_stages WHERE owner_user_id=28 AND sha256=ANY($1) GROUP BY 1 ORDER BY 1`,[shas]),
 objects:await q(`SELECT count(*)::int n FROM storage.objects o WHERE EXISTS (SELECT 1 FROM public.media_upload_stages s WHERE s.owner_user_id=28 AND s.sha256=ANY($1) AND s.bucket=o.bucket_id AND s.object_key=o.name)`,[shas]),
 posts:await q(`SELECT count(*)::int n FROM public.rora_posts WHERE id=$1`,[fx.post.postId]),
 consumers:await q(`SELECT c.parent_table,count(*)::int n FROM public.composer_stage_consumers c JOIN public.media_upload_stages s ON s.id=c.stage_id WHERE s.owner_user_id=28 AND s.sha256=ANY($1) GROUP BY 1`,[shas]),
 heldNow:await q(`SELECT count(*)::int n FROM public.media_admissions WHERE state='awaiting_review'`),
}));
const o={at:new Date().toISOString(),postId:fx.post.postId,...r,pass:r.posts[0].n===0&&r.objects[0].n===0};
save('smoke/residue.json',o);console.log(JSON.stringify(o));if(!o.pass)process.exitCode=1;
