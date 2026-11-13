// Release 2.2.18 (owner item 10): a Verse can be the default or not, and there may be no default at all.
//   POST   /rora/main/verses/subaccounts/default { verseType, verseId? }   this Verse is the default
//   DELETE /rora/main/verses/subaccounts/default                          no default Verse
export const DEFAULT_VERSE_PATH = "/rora/main/verses/subaccounts/default";

export function sendDefaultVerse(client, on, { verseType, verseId } = {}) {
  if (!on) return client.delete(DEFAULT_VERSE_PATH);
  const id = Number(verseId);
  return client.post(DEFAULT_VERSE_PATH, { verseType, ...(Number.isSafeInteger(id) && id > 0 ? { verseId: id } : {}) });
}

export const DEFAULT_SWITCH_ERROR = "Couldn't change your default Verse. Try again.";

/**
 * The inset switch's behaviour (the Aesthetic like's rule, verses/postCountsStore.js): a tap moves the switch at
 * once; one request is in flight at a time and another follows only if the person changed their mind meanwhile.
 * The wanted state is held until `afterSuccess` has brought the server's answer in, so the switch never flickers
 * back; a refusal drops it, so the switch returns to what the server last said, with the error in place.
 *
 * publish({ wanted, pending, error }) — wanted is null when the server's own state is what shows.
 */
export function createDefaultSwitch({ send, afterSuccess = async () => {}, publish }) {
  let wanted = null;
  let running = null;
  const run = async (confirmed) => {
    let current = confirmed === true;
    try {
      while (wanted !== null && wanted !== current) {
        const target = wanted;
        await send(target);
        current = target;
      }
      await afterSuccess(current);
      wanted = null;
      publish({ wanted: null, pending: false, error: "" });
      return { ok: true, value: current };
    } catch (error) {
      wanted = null;
      publish({ wanted: null, pending: false, error: DEFAULT_SWITCH_ERROR });
      return { ok: false, error };
    } finally {
      running = null;
    }
  };
  return {
    /** `shown` is what the switch shows now; `confirmed` is the server's last word. */
    toggle(shown, confirmed) {
      wanted = !shown;
      publish({ wanted, pending: true, error: "" });
      if (!running) running = run(confirmed);
      return running;
    },
  };
}
