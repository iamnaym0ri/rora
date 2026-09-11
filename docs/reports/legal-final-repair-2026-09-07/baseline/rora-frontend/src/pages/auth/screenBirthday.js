import axios from "../../axios.jsx";
import { birthDateInputError } from "./birthdayPolicy.js";

export async function screenBirthday(birthDate) {
  const invalid = birthDateInputError(birthDate);
  if (invalid) throw new Error(invalid);
  const { data } = await axios.post("/rora/main/auth/signup/eligibility", { birthDate }, { withCredentials: true });
  if (data?.eligible !== true) throw new Error("We cannot check your birthday right now. Please try again later.");
}
export function birthdayScreenMessage(error) {
  return error?.response?.data?.message || error.message || "We cannot check your birthday right now.";
}
