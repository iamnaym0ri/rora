import {supabase} from '../../shared/db.js';
export async function learningCleanupState(userId,db=supabase) {
 const {data,error}=await db.from('learning_cleanup_state').select('pending,erased_before,completed_at').eq('user_id',userId).maybeSingle();
 if(error)throw error;return data||{pending:false,erased_before:null};
}
export async function runLearningCleanup(db=supabase) {
 const {data,error}=await db.rpc('run_learning_cleanup_v1',{p_limit:20});if(error)throw error;return data;
}
