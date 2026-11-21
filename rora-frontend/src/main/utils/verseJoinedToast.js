import { confirmRora } from '../../platform/confirmRora.js';
import { verseJoinedText } from './verseJoinedText.js';

export { verseJoinedText, inviteJoinWasNew } from './verseJoinedText.js';

// The join toast (refinement list 01): a celebrating Rora confirmation, after the join is confirmed.
export function confirmVerseJoined(name) {
  return confirmRora(verseJoinedText(name), { celebrate: true });
}
