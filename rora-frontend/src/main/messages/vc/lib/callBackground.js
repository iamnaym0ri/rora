// Calls keep running while Rora is in the background (owner, 9 Nov 2026): the
// call's audio stays up, held by an Android foreground service and iOS's audio
// background mode. Phones do not let an app keep its camera in the background,
// so Rora turns the camera off when it leaves the screen and back on when it
// returns, if it was on. The others in the call see the camera go off meanwhile.
export function createBackgroundCamera() {
  let paused = null;
  return {
    // Returns true when this call's camera was on and has been turned off.
    async leave(room, turnOff) {
      if (!room?.localParticipant?.isCameraEnabled) return false;
      paused = room;
      try { await turnOff(); } catch { /* The phone stops a background camera anyway. */ }
      return true;
    },
    // True once, for the call whose camera was turned off on leaving.
    returnTo(room) {
      const resume = Boolean(room) && paused === room;
      paused = null;
      return resume;
    },
    forget() { paused = null; },
  };
}

// A call that is admitted and has a room stays up in the background; a call
// still being set up (admission, token, connect) is cancelled, as before.
export const keepsCallInBackground = ({ session, room, flight }) => Boolean(session && room && !flight);
