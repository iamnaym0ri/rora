import axios from "../../axios.jsx";
import { birthDateInputError } from "./birthdayPolicy.js";
import { currentPrivacyDocumentId, loadLegalSelection } from '../legal/currentLegal.js';

export async function screenBirthday(birthDate) {
  const invalid = birthDateInputError(birthDate);
  if (invalid) throw new Error(invalid);
  // REFINEMENT 2.2.19z (#2700): the Privacy Policy the server has in force; a refusal as stale reads it again.
  const privacy = await currentPrivacyDocumentId();
  const { data } = await axios.post("/rora/main/auth/signup/eligibility", { birthDate }, { withCredentials: true, headers: { 'X-Rora-Privacy-Document': privacy } })
    .catch(error => { if (error?.response?.data?.code === "legal_version_stale") void loadLegalSelection({ refresh: true }); throw error; });
  if (data?.eligible !== true) throw new Error("We cannot check your birthday right now. Please try again later.");
}
export function birthdayScreenMessage(error) {
  return error?.response?.data?.message || error.message || "We cannot check your birthday right now.";
}
