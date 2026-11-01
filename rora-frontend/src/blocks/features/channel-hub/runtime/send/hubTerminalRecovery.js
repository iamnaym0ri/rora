import { unusableFileCode, unusableFileMessage } from '../../../../../platform/mediaRefusal.js';

// Only a definite terminal result permits local dismissal. Unknown delivery,
// an active hold, and a readable receipt keep their existing recovery paths.
export const isHubTerminalState = state => ['committed_unavailable', 'cancelled', 'refused', 'content_refused', 'review_unsent', 'refusal'].includes(state)
  || Boolean(unusableFileCode(state));
export const hubTerminalState = row => !row?.receipt && (isHubTerminalState(row?.stopped) ? row.stopped
  : unusableFileCode(row?.refusal) ? row.refusal : null);
export const hubTerminalMessage = state => state === 'committed_unavailable' ? 'This message is no longer available.'
  : unusableFileCode(state) ? unusableFileMessage(state)
  : "This message couldn't be sent. Dismiss to return the text to your draft; pick attachments again before sending.";
