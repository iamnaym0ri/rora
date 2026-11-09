// Release 2.2.9 retarget of release-2-2-8-application/tools/smoke-residue.mjs (42d2423b…; unchanged code, evidence path from db.mjs). Its header: Release 2.2.8 smoke residue read (new; READ ONLY, rolled back; counts only): account 30's like on the target post,
// the [sweep-test] comment, the board item (and the smoke's own board), the official account's activity rows, and
// account 30's live sessions minted by the smoke (all dropped).
import fs from 'node:fs';import {ro,save,BASE} from './db.mjs';
const fx=JSON.parse(fs.readFileSync(BASE+'/smoke/fixtures.json'));const OID=Number(JSON.parse(fs.readFileSync(BASE+'/p0/catalog.json')).operator.official.id);
const t=fx.reads.target;
const r=await ro('operator',async q=>({
 likeRows:await q(`SELECT count(*)::int n FROM public.rora_post_likes WHERE post_id=$1 AND user_id=30`,[t.postId]),
 commentRows:await q(`SELECT count(*)::int n FROM public.rora_comments WHERE id=$1`,[fx.comment.commentId]),
 sweepTestComments:await q(`SELECT count(*)::int n FROM public.rora_comments WHERE post_id=$1 AND user_id=30`,[t.postId]),
 boardItems:await q(`SELECT count(*)::int n FROM public.verse_board_items WHERE board_id=$1::uuid`,[fx.board.boardId]),
 targetSaves:await q(`SELECT count(*)::int n FROM public.verse_board_items i JOIN public.verse_boards b ON b.id=i.board_id JOIN public.verse_sub_accounts s ON s.id=b.subaccount_id WHERE i.post_id=$1 AND s.user_id=30`,[t.postId]),
 smokeBoard:await q(`SELECT count(*)::int n FROM public.verse_boards WHERE id=$1::uuid`,[fx.board.boardId]),
 officialActivity:await q(`SELECT count(*)::int n FROM public.verse_activity_events WHERE recipient_sub_acc_id IN (SELECT id FROM public.verse_sub_accounts WHERE user_id=$1)`,[OID]),
}));
const o={at:new Date().toISOString(),postId:t.postId,commentId:fx.comment.commentId,boardId:fx.board.boardId,boardCreatedBySmoke:fx.board.created,...r,
 pass:r.likeRows[0].n===0&&r.sweepTestComments[0].n===0&&r.boardItems[0].n===0&&r.targetSaves[0].n===0&&(!fx.board.created||r.smokeBoard[0].n===0)&&r.officialActivity[0].n===fx.reads.officialActivityBefore};
save('smoke/residue.json',o);console.log(JSON.stringify(o));if(!o.pass)process.exitCode=1;
