import { verseDisplayName } from '../utils/verseDisplay.js';
import { verseTitlePresentation } from '../utils/verseCardData.js';
import { normalizeInboxActionPayload } from './inboxEventRegistry.js';

// Use the server's batched identity, including for actor-less outcomes. This
// never looks up an owner or an actor to fill an anonymous Verse notification.
export default function InboxVerseText({ event, text, nameOnly = false }) {
  const identity = event?.verse_identity;
  if (!identity?.name) return text;
  const name = verseDisplayName({ identity, verseKey: event?.nav_target?.verseSlug });
  const presentation = verseTitlePresentation({ payload: { identity } });
  const title = <span className={presentation.className} style={presentation.style}>{name}</span>;
  if (nameOnly) return title;
  if (event.event_type === 'verse_join_accepted') return <>{title} invitation request accepted</>;
  const raw = String(text || '');
  const payload = normalizeInboxActionPayload(event.action_payload) || {};
  const candidates = [identity.name, payload.verseName, payload.verse_name, event.nav_target?.verseName]
    .filter(value => typeof value === 'string' && value);
  const match = candidates.find(value => raw.includes(value));
  if (!match) return text;
  const pieces = raw.split(match);
  return <>{pieces.map((piece, index) => <span key={index}>{index ? title : null}{piece}</span>)}</>;
}
