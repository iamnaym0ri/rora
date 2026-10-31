import { REPORT_SUBJECT_TYPES } from '../../../moderation/reportCatalog.js';
import { resolveCallProfile } from './vcProfile.js';

const positiveId = value => /^[1-9]\d*$/.test(String(value ?? '')) && Number.isSafeInteger(Number(value));

// Only server-issued LiveKit identities identify a participant. Display names,
// tile SIDs and profile lookups are labels, never substitutes for a subject ID.
export function callReportSubject(participant, context, profilesByIdentity) {
  if (!context || participant?.isLocal || !positiveId(context.sessionId)) return null;
  const match = /^(user|sub):([1-9]\d*)$/.exec(String(participant?.identity || ''));
  if (!match || !positiveId(match[2])) return null;
  const main = context.scope === 'main';
  if (!main && context.scope !== 'verse') return null;
  if (match[1] !== (main ? 'user' : 'sub')) return null;
  const self = main ? context.viewerId : context.selfSubaccountId;
  if (!positiveId(self) || match[2] === String(self)) return null;
  if (!main && !context.verseKey) return null;
  const profile = resolveCallProfile(profilesByIdentity, participant);
  return {
    subjectType: main ? REPORT_SUBJECT_TYPES.USER : REPORT_SUBJECT_TYPES.VERSE,
    subjectId: match[2],
    originArchitecture: context.scope,
    verseType: main ? null : context.verseKey,
    subaccountId: main ? null : self,
    callSessionId: String(context.sessionId),
    displayName: profile.displayName || null,
    username: profile.username || null,
  };
}
