import { beforeEach, expect, test, vi } from 'vitest';
const fixture=vi.hoisted(()=>({row:{},rpc:vi.fn()}));
vi.mock('../shared/db.js',()=>({supabase:{
 from:()=>({select:()=>({eq:()=>({single:async()=>({data:fixture.row})})})}),rpc:fixture.rpc,
}}));
import { accountNeedsReview } from '../roraArch/models/signupEligibilityModel.js';
beforeEach(()=>{fixture.row={};fixture.rpc.mockReset();fixture.rpc.mockResolvedValue({data:'synthetic-hold'});});
test('a missing birthday can be collected; a stored ineligible date cannot be replaced to escape review',async()=>{
 expect(await accountNeedsReview(42)).toBe(false);
 fixture.row={birth_date:'2020-01-01',eligibility_review_required:false};
 expect(await accountNeedsReview(42)).toBe(true);
 expect(fixture.rpc).toHaveBeenCalledWith('hold_account_eligibility_v1',{p_user_id:42,p_reason:'self_declared_under_13'});
});
test('an invalid stored future date requires correction instead of falsely completing the form',async()=>{
 fixture.row={birth_date:'2999-01-01',eligibility_review_required:false};
 expect(await accountNeedsReview(42)).toBe(true);
 expect(fixture.rpc).toHaveBeenCalledWith('hold_account_eligibility_v1',{p_user_id:42,p_reason:'invalid_stored_birthday'});
 fixture.rpc.mockResolvedValueOnce({error:{code:'unavailable'}});
 await expect(accountNeedsReview(42)).rejects.toMatchObject({code:'unavailable'});
});
