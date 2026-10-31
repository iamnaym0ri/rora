import { externalHttp } from '../platform/urlPolicy.js';

export const RESOURCE_URL_ERROR = 'Use a web address starting with http:// or https://, without a username or password.';

// Validate at the navigation boundary too: signed-access responses and legacy
// stored links must not bypass the same policy used by resource creation.
export function openResourceUrl(value) {
  const url = externalHttp(value);
  if (!url || typeof window === 'undefined') return false;
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  } catch { return false; }
}
