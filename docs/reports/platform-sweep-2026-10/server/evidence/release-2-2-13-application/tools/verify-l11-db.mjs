// Release 2.2.13 L11 database read (new; the 2.2.6 verify-L10-db read retargeted to r11): READ ONLY, rolled back, operator
// connection; ids, dates and counts only (no document text). The notice record after L11, the r11 row and the kept rows.
import {ro,save} from './db.mjs';
const r=await ro('operator',async q=>({
 notice:await q(`SELECT terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton`),
 r11:await q(`SELECT id,kind,version,sha256 FROM public.legal_documents WHERE id='privacy:2026-11-10.r11:d28d9ff3fd6170fe'`),
 r10:await q(`SELECT id FROM public.legal_documents WHERE id IN ('terms:2026-11-07.r10:061447ce159b0e4f','privacy:2026-11-07.r10:d9d31006a4682a3d') ORDER BY 1`),
 documents:await q(`SELECT kind,count(*)::int n FROM public.legal_documents GROUP BY 1 ORDER BY 1`)}));
const n=r.notice[0]||{};
const o={at:new Date().toISOString(),...r,pass:r.notice.length===1&&n.terms_id==='terms:2026-11-07.r10:061447ce159b0e4f'&&n.privacy_id==='privacy:2026-11-10.r11:d28d9ff3fd6170fe'&&n.notice_path==='/legal/upcoming'&&n.notice_interval_days===31&&new Date(n.published_at).toISOString()==='2026-10-31T15:47:40.000Z'&&new Date(n.notified_at).toISOString()==='2026-10-31T15:49:18.000Z'
 &&r.r11.length===1&&r.r11[0].sha256==='d28d9ff3fd6170fed64232cb1f815f30fd63336fd36542c43134bfb331f6893a'&&r.r11[0].version==='2026-11-10.r11'&&r.r10.length===2};
save('apply/verify-L11-db.json',o);console.log(JSON.stringify(o));if(!o.pass)process.exitCode=1;
