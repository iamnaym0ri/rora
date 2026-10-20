import useVerseEngagement from './useVerseEngagement.js';

export default function useVerseIdentity(verse = {}, accountId) {
  verse ||= {};
  const supplied = verse.identity;
  // A server card/notification already has the complete projection. Other
  // sources subscribe to the existing batched engagement read, never N+1.
  const complete = supplied?.name && (Object.hasOwn(supplied, 'descriptionState') || verse.identityOnly);
  const model = useVerseEngagement(complete ? null : verse.verseId || verse.verse_id, accountId);
  return model.item?.identity ? { ...verse, identity: model.item.identity } : verse;
}
