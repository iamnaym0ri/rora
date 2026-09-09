import {beforeEach,expect,test,vi} from 'vitest';
const state=vi.hoisted(()=>({events:[],previous:null}));
vi.mock('../mediaArch/mediaInvalidation.js',()=>({dispatchMediaInvalidation:async()=>{state.events.push('dispatch');return {state:'retry_required'};}}));
vi.mock('../moderationArch/moderation/repository.js',()=>({getSubjectState:async()=>state.previous,upsertSubjectState:async row=>{state.events.push('commit-suppression-and-outbox');return row;}}));
vi.mock('../moderationArch/shared/audit.js',()=>({recordSystemEvent:async()=>{}}));
vi.mock('../shared/logger.js',()=>({logger:{warn:()=>{},error:()=>{},info:()=>{}}}));
vi.mock('../moderationArch/moderation/policyService.js',()=>({}));
const {applyDecision}=await import('../moderationArch/moderation/decisionService.js');
beforeEach(()=>{state.events=[];state.previous=null;});
test('suppression persists before dispatch; failed purge does not undo it',async()=>{
 const row=await applyDecision({subject_type:'post',subject_id:'synthetic'}, {visibility:'quarantined',decision:'pending_review',reasonCodes:[]});
 expect(row.visibilityState).toBe('quarantined');expect(state.events).toEqual(['commit-suppression-and-outbox','dispatch']);
});
test('an already-hidden subject can dispatch pending work; no transition-only retry bug',async()=>{
 state.previous={visibility_state:'removed'};await applyDecision({subject_type:'post',subject_id:'synthetic'},{visibility:'removed',decision:'actioned',reasonCodes:[]});expect(state.events).toContain('dispatch');
});
