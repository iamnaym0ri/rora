import FeedSection from "./sections/FeedSection.jsx";
import MessagesSection from "./sections/MessagesSection.jsx";
import VersesSection from "./sections/VersesSection.jsx";
import OverviewSection from "./sections/OverviewSection.jsx";
import { useMain } from "./useMain.js";

const SECTIONS = {
  feed: FeedSection,
  messages: MessagesSection,
  verses: VersesSection,
  overview: OverviewSection,
};

export default function MainContent() {
  const { activeSection } = useMain();
  const Section = SECTIONS[activeSection] || SECTIONS.feed;
  return <Section />;
}
