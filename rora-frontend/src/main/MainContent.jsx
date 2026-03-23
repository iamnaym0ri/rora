import { Outlet, useOutletContext } from "react-router-dom";
import FeedSection from "./sections/FeedSection.jsx";
import MessagesSection from "./sections/MessagesSection.jsx";
import OverviewSection from "./sections/OverviewSection.jsx";
import VersesSection from "./sections/VersesSection.jsx";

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
