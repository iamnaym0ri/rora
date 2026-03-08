import { useMemo } from "react";
import { useMain } from "./useMain.js";
import FeedSection from "./sections/FeedSection.jsx";
import MessagesSection from "./sections/MessagesSection.jsx";
import OverviewSection from "./sections/OverviewSection.jsx";
import ProfileSection from "./sections/ProfileSection.jsx";
import VersesSection from "./sections/VersesSection.jsx";

const SECTION_COMPONENTS = {
  feed: FeedSection,
  messages: MessagesSection,
  verses: VersesSection,
  overview: OverviewSection,
  profile: ProfileSection,
};

export default function MainContent({ versePriorityContext = null, refreshVersePriorityContext = null }) {
  const { activeSection } = useMain();
  const Section = useMemo(() => SECTION_COMPONENTS[activeSection] || FeedSection, [activeSection]);
  return (
    <Section
      versePriorityContext={versePriorityContext}
      refreshVersePriorityContext={refreshVersePriorityContext}
    />
  );
}
