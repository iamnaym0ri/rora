import { Outlet, useOutletContext } from "react-router";
import FeedSection from "./sections/FeedSection.jsx";
import MessagesSection from "./sections/MessagesSection.jsx";
import OverviewSection from "./sections/OverviewSection.jsx";
import VersesSection from "./sections/VersesSection.jsx";
import { lazy, Suspense, useSyncExternalStore } from 'react';
import { MAIN_TABLET_MEDIA_QUERY } from './utils/tabletMedia.js';

// Routing seam only: desktop implementation stays in src/desktop. The two
// build flags erase this seam from the app and the frozen phone/tablet build.
const DesktopVersesRoute = import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0'
  ? lazy(() => import('../desktop/VersesRoute.jsx')) : null;
function isDesktopViewport() {
  return !window.matchMedia('(max-width: 599.98px)').matches && !window.matchMedia(MAIN_TABLET_MEDIA_QUERY).matches;
}
function subscribeDesktopViewport(listener) {
  const queries = [window.matchMedia('(max-width: 599.98px)'), window.matchMedia(MAIN_TABLET_MEDIA_QUERY)];
  queries.forEach(query => query.addEventListener('change', listener));
  return () => queries.forEach(query => query.removeEventListener('change', listener));
}

function useMainShellOutletContext() {
  const context = useOutletContext() || {};
  return {
    versePriorityContext: context.versePriorityContext || null,
    refreshVersePriorityContext: context.refreshVersePriorityContext || null,
  };
}

export function MainFeedRoute() {
  const { versePriorityContext, refreshVersePriorityContext } = useMainShellOutletContext();
  return (
    <FeedSection
      versePriorityContext={versePriorityContext}
      refreshVersePriorityContext={refreshVersePriorityContext}
    />
  );
}

export function MainMessagesRoute() {
  const { versePriorityContext, refreshVersePriorityContext } = useMainShellOutletContext();
  return (
    <MessagesSection
      versePriorityContext={versePriorityContext}
      refreshVersePriorityContext={refreshVersePriorityContext}
    />
  );
}

export function MainVersesRoute() {
  const { versePriorityContext, refreshVersePriorityContext } = useMainShellOutletContext();
  // These conditions are build constants, so the hook order cannot change.
  if (import.meta.env.VITE_MOBILE_BUNDLED !== '1' && import.meta.env.VITE_RORA_DESKTOP !== '0') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const desktop = useSyncExternalStore(subscribeDesktopViewport, isDesktopViewport, () => false);
    if (desktop) return <Suspense fallback={<div role="status" className="main-inline-loader is-verse-center">Loading verses…</div>}>
      <DesktopVersesRoute {...{ versePriorityContext, refreshVersePriorityContext }} />
    </Suspense>;
  }
  return (
    <VersesSection
      versePriorityContext={versePriorityContext}
      refreshVersePriorityContext={refreshVersePriorityContext}
    />
  );
}

export function MainOverviewRoute() {
  const { versePriorityContext, refreshVersePriorityContext } = useMainShellOutletContext();
  return (
    <OverviewSection
      versePriorityContext={versePriorityContext}
      refreshVersePriorityContext={refreshVersePriorityContext}
    />
  );
}

export default function MainContent({ versePriorityContext = null, refreshVersePriorityContext = null }) {
  return (
    <Outlet context={{ versePriorityContext, refreshVersePriorityContext }} />
  );
}
