import { supabase } from '../shared/db.js';
import { logger } from '../shared/logger.js';
import { OPERATION_RETENTION_MS } from '../roraArch/reliability/operationIdentity.js';
const {error}=await supabase.from('client_operation_receipts').delete().lt('created_at',new Date(Date.now()-OPERATION_RETENTION_MS).toISOString());
if(error){logger.error({context:'reliableActions.retention',code:error.code},'Receipt cleanup failed');process.exitCode=1;}
else logger.info({context:'reliableActions.retention'},'Expired submission receipts cleared');
