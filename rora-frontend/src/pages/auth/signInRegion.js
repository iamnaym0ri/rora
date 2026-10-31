import { US_REGIONS } from './signupGates.js';

export const SIGN_IN_REGION_PATH = '/rora/main/auth/region';
export const signInRegionRequired = error => error?.response?.status === 428 && error.response.data?.code === 'region_required';

// Fixed by signup-gates .4. Never follow a response/URL as an endpoint.
// Eligibility and session creation belong to the server.
export async function confirmSignInRegion(http, region, { signal, current = () => true } = {}) {
  if (!US_REGIONS.some(([value]) => value === region)) throw Error('Choose your state to continue.');
  if (!current() || signal?.aborted) throw Error('Sign-in changed. Start again to continue.');
  const response = await http.post(SIGN_IN_REGION_PATH, { region }, { withCredentials: true, signal });
  if (!current() || signal?.aborted) throw Error('Sign-in changed. Start again to continue.');
  if (response.status !== 200 || response.data?.successful !== true || !response.data?.user?.id) {
    throw Error('Sign-in could not be confirmed. Try signing in again.');
  }
  return response.data;
}
