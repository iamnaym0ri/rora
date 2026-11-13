import { signInRegionRequired } from './signInRegion.js';

export const RESET_SIGNED_IN = "Password reset. You're signed in.";
export const RESET_TWO_FACTOR = "Password reset. Enter the code we emailed you to finish signing in.";
export const RESET_REGION = "Password reset. One more detail is needed to finish signing in.";
export const RESET_SIGN_IN_YOURSELF = "Password reset. Sign in with your new password.";

/**
 * Release 2.2.17 (owner item 1): a successful reset signs the person in with the new password.
 *
 * The server's reset ends every session and creates none, so this is the ordinary password login, made once.
 * Where it goes next mirrors Login: 2FA continues on Login (its code step turns on from the session's pending
 * challenge), the region gate continues on Login's region step, and anything else falls back to Login with the
 * reset confirmed, as before 2.2.17.
 *
 * @param {(identifier: string, password: string, source?: string) => Promise<object>} login  Auth's login
 * @returns {Promise<{to: string, notice: string}>}
 */
export async function signInAfterPasswordReset(login, email, newPassword) {
  let result;
  try {
    result = await login(email, newPassword, "login");
  } catch (error) {
    if (signInRegionRequired(error)) return { to: "/login?error=region_required", notice: RESET_REGION };
    return { to: "/login", notice: RESET_SIGN_IN_YOURSELF };
  }
  if (result?.twoFactorRequired) return { to: "/login", notice: RESET_TWO_FACTOR };
  if (!result?.user?.id) return { to: "/login", notice: RESET_SIGN_IN_YOURSELF };
  return { to: "/app", notice: RESET_SIGNED_IN };
}
