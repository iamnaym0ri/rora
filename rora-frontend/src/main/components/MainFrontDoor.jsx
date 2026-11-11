import { useEffect, useState, useSyncExternalStore } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import LoadingState from "../../components/LoadingState.jsx";
import { isNativeTrial } from "../../platform/native.js";
import { isWebPhone } from "../../webPhone/zone.js";

// The phone apps' build defines VITE_MOBILE_BUNDLED as '1', so it keeps exactly the app's expression below
// (rora-frontend/PHONE-FREEZE.md). Read here, not in the component, so source-level tests can bind it.
const PHONE_APP_BUILD = import.meta.env.VITE_MOBILE_BUNDLED === '1';
import { MAIN_HOME_PATH } from "../utils/mainHome.js";
import { resolveFrontDoor } from "../tutorial/tutorialModel.js";
import {
  ensureTutorialLoaded,
  getTutorialState,
  subscribeTutorial,
  wasAnsweredOnThisDevice,
} from "../tutorial/tutorialStore.js";

// How long the door waits for the server to say whether the tour is due. A
// slow or failed answer opens the usual door (the profile) rather than holding
// someone on a spinner.
const FRONT_DOOR_PATIENCE_MS = 2500;

/**
 * `/app`: where sign-in, sign-up, OAuth and every "go home" land.
 *
 * Installed apps open Feed. On the website, someone whose tour is due goes to
 * the Verse Hub; everyone else goes to their own profile.
 * The answer comes from the same store <TutorialHost> reads,
 * so asking here costs no second request.
 */
export default function MainFrontDoor() {
  const { user } = useAuth();
  const tutorial = useSyncExternalStore(subscribeTutorial, getTutorialState, getTutorialState);
  const [outOfPatience, setOutOfPatience] = useState(false);
  const userId = Number(user?.id) || null;
  const username = String(user?.username || "").replace(/^@/, "").trim();
  // The website on a phone opens like the app (owner, 10 Nov 2026); the app's own expression is unchanged.
  const native = PHONE_APP_BUILD ? isNativeTrial() : isWebPhone();

  useEffect(() => {
    if (userId) ensureTutorialLoaded(userId);
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setOutOfPatience(true), FRONT_DOOR_PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const door = resolveFrontDoor({
    loaded: tutorial.userId === userId && tutorial.loaded,
    data: tutorial.data,
    answeredHere: userId ? wasAnsweredOnThisDevice(userId, tutorial.data?.tutorial?.offeredAt) : false,
  });

  if (!native && !door && !outOfPatience) return <LoadingState fullScreen />;
  // No username to build a profile path from: the hub is still a home.
  // Installed app cold opens land at Feed. Explicit links/taps have their own
  // owner and never pass through this ordinary front-door decision.
  const destination = native ? '/main/feed' : door === "hub" || !username
    ? MAIN_HOME_PATH
    : `/profile/${encodeURIComponent(username)}`;
  const redirect = <Navigate to={destination} replace />;
  // In the installed app the start screen stays up while the redirect lands.
  // <Navigate> draws nothing and navigates after paint, so returned alone it
  // put an empty black frame on screen for as long as the destination's first
  // render took: about a second on a cold start (8B device test). The website
  // redirects exactly as before; the start screen is an app feature only.
  return native ? <><LoadingState fullScreen />{redirect}</> : redirect;
}
