import { signupCompleteProfileSchema } from "./signupCompleteProfileSchema.js";
import { birthDateSchema } from "./birthdaySchema.js";

// Release 2.2.16 (owner brief, provider sign-up): the birthday may be absent here, because a provider that shared a
// complete birthday (Google, behind RORA_GOOGLE_BIRTHDAY_ENABLED) already supplied it on the pending signup. A
// birthday that IS sent is validated exactly as before, and the handler still requires one whenever the pending signup
// carries none (oauthCompleteProfile: "Enter your full birthday.").
export const oauthCompleteProfileSchema = signupCompleteProfileSchema.extend({ birthDate: birthDateSchema.optional() });

// POST /auth/oauth/pending-signup: profile setup asks whether a birthday is still needed. Only the token travels.
export const oauthPendingSignupSchema = signupCompleteProfileSchema.pick({ signupToken: true }).strict();
