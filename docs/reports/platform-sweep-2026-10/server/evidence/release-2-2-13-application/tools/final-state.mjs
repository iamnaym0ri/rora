// Release 2.2.13: release-2-2-9-application/tools/final-state.mjs (bbc8067b…) unchanged (its evidence path comes from db.mjs).
// READ ONLY: the account-deletion worker state and the pending verifications (counts).
import {ro,save} from './db.mjs';
const r=await ro('operator',async q=>({deletionWorker:await q(`SELECT name,error_code FROM public.essential_worker_state WHERE name='essential.account_deletion'`),verifications:await q(`SELECT state,count(*)::int n,count(*) FILTER (WHERE completed_at IS NOT NULL)::int completed FROM public.account_deletion_verifications GROUP BY state ORDER BY state`)}));
save('deploy/account-deletion-state.json',r);console.log(JSON.stringify(r));
