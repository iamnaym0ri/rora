import { textScreeningOutcome } from '../../../platform/textScreeningOutcome.js';

// These two writes have independent outcomes. A fulfilled HTTP request alone
// (notably a 202) is not proof that either profile or favourites were saved.
export function curatorSaveOutcome(result, { kind, subaccountId } = {}) {
  const profile = kind === 'profile';
  const label = profile ? 'Profile' : 'Favourite works';
  if (result?.status === 'fulfilled') {
    const { status, data } = result.value || {};
    const valid = status === 200 && data?.ok === true && !data.held && !data.code && (profile
      ? subaccountId != null && String(data.curator?.subaccountId) === String(subaccountId)
        && typeof data.curator?.displayName === 'string' && typeof data.curator?.bio === 'string'
        && Array.isArray(data.curator?.links)
      : Array.isArray(data.favouriteWorkIds) && data.favouriteWorkIds.length <= 3
        && data.favouriteWorkIds.every(id => typeof id === 'string' && id.length > 0));
    if (valid) return { saved: true, value: profile ? data.curator : data.favouriteWorkIds, message: `${label} saved.` };
  } else {
    const data = result?.reason?.response?.data;
    if (data?.committed === true || data?.state === 'released' || data?.reason === 'operation_committed') {
      return { saved: false, message: `${label} couldn't be confirmed.` };
    }
    const screening = textScreeningOutcome(result?.reason);
    if (screening) return { saved: false, message: screening.message, guidelinesPath: screening.guidelinesPath };
    const status = Number(result?.reason?.response?.status || 0);
    if ([400, 401, 403, 404, 409, 413, 415, 422, 429].includes(status)) {
      return { saved: false, message: `${label} not saved. Check the details and try again.` };
    }
  }
  return { saved: false, message: `${label} couldn't be confirmed.` };
}
