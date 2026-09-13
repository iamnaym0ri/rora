import { validateBirthDate, declaredAgeBand } from "../contracts/birthdayPolicy.js";
import { supabase } from "../../shared/db.js";
async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}
export const recordDecision = (key, birthHash, rejected) => rpc("record_signup_eligibility_v1", {
  p_key: key, p_birth_hash: birthHash, p_rejected: rejected,
});
export const readDecision = key => rpc("read_signup_eligibility_v1", { p_key: key });
export const bindPending = (key, token) => rpc("bind_signup_eligibility_v1", { p_key: key, p_token: token });
export const holdAccount = (userId, reason) => rpc("hold_account_eligibility_v1", { p_user_id: userId, p_reason: reason });
export async function accountNeedsReview(userId) {
  const { data, error } = await supabase.from("rora").select("birth_date,birth_date_enc,age_band,is_minor,eligibility_review_required").eq("id", userId).single();
  if (error) throw error;
  if (data.eligibility_review_required === true) return true;
  if (!data.birth_date && data.birth_date_enc) {
    // Sealed representation: the band decides, without opening the date.
    if (data.age_band === "under_16") { await holdAccount(userId, "self_declared_under_16"); return true; }
    if (!data.age_band) { await holdAccount(userId, "invalid_stored_birthday"); return true; }
    return false;
  }
  const result = validateBirthDate(data.birth_date);
  if (result.code === "age_requirement_not_met") {
    await holdAccount(userId, declaredAgeBand(data.birth_date));
    return true;
  }
  if (data.birth_date && !result.valid) {
    await holdAccount(userId, "invalid_stored_birthday");
    return true;
  }
  return false;
}

export const closeAccount = (userId, reference, caseRef) => rpc("close_confirmed_underage_account_v1", { p_user_id: userId, p_reference: reference, p_case_ref: caseRef });
export const correctAccount = (userId, birthDate, reference) => rpc("review_account_birthday_v1", { p_user_id: userId, p_birth_date: birthDate, p_reference: reference });
export const correctQueuedClosure = (userId, birthDate, reference, caseRef) => rpc("correct_queued_eligibility_closure_v1", { p_user_id: userId, p_birth_date: birthDate, p_reference: reference, p_case_ref: caseRef });
