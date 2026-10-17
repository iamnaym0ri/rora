import { readerErrorMessage } from '../../blocks/features/reader/readerRuntimeModel.js';

// Read presentation only. Native 404s also cover inaccessible/private work;
// reuse Reader's established copy rather than asserting that it was deleted.
// No generic-route fallback or mutation retry belongs in this disposition.
export function commentReadFailure(error, recipeKey) {
  const status = Number(error?.response?.status || 0);
  const fallback = 'Comments could not be loaded. Try again.';
  return {
    message: recipeKey === 'reader' ? readerErrorMessage(error, fallback)
      : error?.response?.data?.message || error?.response?.data?.error || error?.message || fallback,
    canRetry: ![400, 401, 403, 404, 429].includes(status),
    unavailable: [403, 404].includes(status),
  };
}
