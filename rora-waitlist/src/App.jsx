import AmbientBackdrop from "./components/AmbientBackdrop.jsx";
import LandingHero from "./components/LandingHero.jsx";
import WaitlistCard from "./components/WaitlistCard.jsx";
import {
  WAITLIST_CONTENT,
  WAITLIST_INSTAGRAM_URL,
} from "./lib/waitlistContent.js";

export default function App() {
  return (
    <div className="waitlist-app">
      <AmbientBackdrop />

      <main className="waitlist-layout">
        <LandingHero content={WAITLIST_CONTENT} />
        <WaitlistCard
          content={WAITLIST_CONTENT}
          instagramUrl={WAITLIST_INSTAGRAM_URL}
        />
      </main>
    </div>
  );
}
