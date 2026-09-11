// Channel Hub — the ONE observer behind the setup checklist.
//
// WHY THIS EXISTS. Before it, a Channel Hub step was "done" only if the owner
// had clicked the row that wrote a `verse_setup_tasks` record. An owner who had
// already posted, already pinned, already added a channel still saw three
// untouched to-dos, because nothing ever looked at the Verse to check. Reader
// and Showcase both derive their checklist from what the Verse actually
// contains; this is the same idea for the recipe that never got one.
//
// WHY SERVER-SIDE. There are two readers — the floating checklist on the Verse
// and the Command Panel's Setup section — and they must never disagree about
// whether a step is finished. A client-side derivation would have to be written
// twice, once in a recipe runtime and once in a panel that is forbidden from
// holding recipe knowledge. One projection, read by both, cannot drift.
//
// WHAT IS AND IS NOT DERIVABLE. Four of the five steps have an observer in
// state the recipe-state read already holds. `copy-invite` does not: creating a
// link leaves no trace on the Verse, so it stays persisted-only, and this
// module deliberately reports NOTHING for it rather than guessing. The caller
// merges: derived truth wins where it exists, the persisted record covers the
// rest.

/**
 * Which starter-generated channels exist, by id, so "a channel of your own"
 * means one the owner made and not one the recipe shipped.
 */
function starterChannelIds(generatedChannels) {
  const ids = new Set();
  for (const row of Array.isArray(generatedChannels) ? generatedChannels : []) {
    const id = Number(row?.id);
    if (Number.isSafeInteger(id) && id > 0) ids.add(id);
  }
  return ids;
}

function hasOwnChannel({ liveChannels, generatedChannels }) {
  const starter = starterChannelIds(generatedChannels);
  return (Array.isArray(liveChannels) ? liveChannels : []).some((row) => {
    const id = Number(row?.id);
    if (!Number.isSafeInteger(id) || id <= 0) return false;
    return !starter.has(id);
  });
}

/**
 * A topic the OWNER wrote. A starter channel arrives with the starter's topic
 * already on it, so counting any non-empty topic would mark this step done
 * before the Verse was one second old. Only a channel the owner created, or a
 * starter channel whose topic no longer matches what the starter shipped,
 * counts — and the second half of that is what makes editing a starter
 * channel's topic (the step's own label) actually finish the step.
 */
function hasAuthoredTopic({ liveChannels, generatedChannels, starterTopicById }) {
  const starter = starterChannelIds(generatedChannels);
  return (Array.isArray(liveChannels) ? liveChannels : []).some((row) => {
    const id = Number(row?.id);
    const topic = String(row?.topic || "").trim();
    if (!topic) return false;
    if (!starter.has(id)) return true;
    const shipped = String(starterTopicById?.get?.(id) ?? "").trim();
    return shipped !== "" && shipped !== topic;
  });
}

/**
 * The derived half of the Channel Hub checklist.
 *
 * Returns rows of `{ key, done }` for the steps that HAVE an observer. A key
 * absent from the result is not "not done" — it is "not observed here", and the
 * caller must fall back to the persisted record for it.
 */
export function deriveChannelHubSetupProgress({
  liveChannels = [],
  generatedChannels = [],
  starterTopicById = null,
  pins = [],
  messageCount = 0,
} = {}) {
  return [
    {
      key: "create-first-channel",
      done: hasOwnChannel({ liveChannels, generatedChannels }),
    },
    {
      key: "post-first",
      done: Number(messageCount || 0) > 0,
    },
    {
      key: "set-channel-topic",
      done: hasAuthoredTopic({ liveChannels, generatedChannels, starterTopicById }),
    },
    {
      key: "pin-welcome",
      done: (Array.isArray(pins) ? pins : []).length > 0,
    },
  ];
}

/**
 * The starter's own topic per live channel id, read from the compiled manifest.
 *
 * The manifest describes starter channels by `roomSlug/channelSlug`; the live
 * rows carry ids. Matching on the slug pair is what lets `hasAuthoredTopic`
 * tell "the starter wrote this" from "the owner rewrote it".
 */
export function starterTopicsByChannelId({ compiledPayload, liveRooms = [], liveChannels = [] }) {
  const chatrooms = compiledPayload?.manifest?.recipe?.starterStructure?.chatrooms;
  if (!Array.isArray(chatrooms)) return new Map();

  const roomSlugById = new Map();
  for (const room of Array.isArray(liveRooms) ? liveRooms : []) {
    const id = Number(room?.id);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    roomSlugById.set(id, String(room?.name || room?.slug || "").trim().toLowerCase());
  }

  const shippedByPair = new Map();
  // Renaming a room is an ordinary thing an owner does, and it breaks the
  // room-qualified key. The slug-only index is the fallback so a renamed room
  // does not make an already-authored topic read as untouched.
  const shippedBySlug = new Map();
  for (const room of chatrooms) {
    const roomSlug = String(room?.slug || room?.name || "").trim().toLowerCase();
    for (const channel of Array.isArray(room?.channels) ? room.channels : []) {
      const channelSlug = String(channel?.slug || "").trim().toLowerCase();
      if (!channelSlug) continue;
      const topic = String(channel?.topic || "").trim();
      if (roomSlug) shippedByPair.set(`${roomSlug}/${channelSlug}`, topic);
      if (!shippedBySlug.has(channelSlug)) shippedBySlug.set(channelSlug, topic);
    }
  }

  const out = new Map();
  for (const channel of Array.isArray(liveChannels) ? liveChannels : []) {
    const id = Number(channel?.id);
    if (!Number.isSafeInteger(id) || id <= 0) continue;
    const roomSlug = roomSlugById.get(Number(channel?.room_id)) || "";
    const channelSlug = String(channel?.slug || "").trim().toLowerCase();
    if (!channelSlug) continue;
    const shipped = (roomSlug ? shippedByPair.get(`${roomSlug}/${channelSlug}`) : undefined)
      ?? shippedBySlug.get(channelSlug);
    if (shipped !== undefined) out.set(id, shipped);
  }
  return out;
}
