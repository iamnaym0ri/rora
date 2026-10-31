// Contract: server fa6070fd, PS-SAFE-API-012. A timeout is not a refusal.
export const TAKEDOWN_ENDPOINT = '/rora/main/legal/takedown-requests';
export const TAKEDOWN_STORAGE_KEY = 'rora:takedown:pending:v1';
export const GOOD_FAITH_VERSION = 'takedown-good-faith-2026-10-29.1';
export const GOOD_FAITH_STATEMENT = 'I have a good-faith belief that the identified intimate image or video was shared without the depicted individual’s consent.';

export function noticePayload(values, clientRequestId) {
  const payload = {
    clientRequestId, requesterRole: values.requesterRole,
    signatureName: values.signatureName.trim(), contactEmail: values.contactEmail.trim(),
    contentLocations: values.contentLocations.split(/\r?\n/).map(value => value.trim()).filter(Boolean),
    description: values.description.trim(), goodFaithStatementVersion: GOOD_FAITH_VERSION,
    goodFaithConfirmed: values.goodFaithConfirmed === true,
  };
  if (values.contactPhone?.trim()) payload.contactPhone = values.contactPhone.trim();
  if (payload.contentLocations.length < 1 || payload.contentLocations.length > 20 || payload.contentLocations.some(value => value.length > 2048)) {
    throw new Error('Enter 1–20 content locations, one per line, with no more than 2,048 characters each.');
  }
  if (payload.signatureName.length < 2 || payload.signatureName.length > 200 || !payload.description || payload.description.length > 4000 || !payload.goodFaithConfirmed) {
    throw new Error('Complete the description, signature and good-faith statement.');
  }
  return payload;
}

function receipt(data) {
  if (data?.ok === true && /^TD-[A-Z0-9]+$/.test(data.reference || '') && typeof data.status === 'string') return data;
  throw new Error('The request receipt could not be confirmed.');
}

// Exactly one lookup on recovery, then at most one same-body POST if absent.
// The caller keeps the frozen snapshot across errors, navigation and reloads.
export async function deliverNotice(http, payload, { recover = false } = {}) {
  const config = { roraTakedownOutcome: true };
  if (recover) {
    try {
      return receipt((await http.post(`${TAKEDOWN_ENDPOINT}/lookup`, { clientRequestId: payload.clientRequestId }, config)).data);
    } catch (error) {
      if (error?.response?.status !== 404 || error?.response?.data?.code !== 'takedown_request_not_found') throw error;
    }
  }
  return receipt((await http.post(TAKEDOWN_ENDPOINT, payload, config)).data);
}

export function noticeFailure(error) {
  const status = error?.response?.status;
  const code = error?.response?.data?.code;
  if (status === 400 && code === 'validation_error') return { editable: true, message: 'Check the required fields and their length. Your request was not accepted.' };
  if (status === 429 && code === 'takedown_rate_limited') return { editable: false, message: 'Too many requests. Wait before checking this request again.' };
  if (status === 409 && code === 'takedown_request_conflict') return { editable: false, message: 'This request has an existing record. Check its receipt before making another request.' };
  return { editable: false, message: 'We could not confirm your request. Keep this tab open. Check and retry uses the same request and checks for a receipt first.' };
}

export function ownsTakedownOutcome(config, path) {
  return config.roraTakedownOutcome === true && String(config.method).toLowerCase() === 'post'
    && (path === TAKEDOWN_ENDPOINT || path === `${TAKEDOWN_ENDPOINT}/lookup`);
}
