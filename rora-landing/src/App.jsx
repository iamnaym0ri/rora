import { useEffect } from "react";
import SiteHeader from "./components/SiteHeader.jsx";
import Hero from "./components/landing/Hero.jsx";
import {
  Archetypes,
  FAQ,
  GetStarted,
  UnderTheHood,
  WhatIsRora,
  WhatIsVerse,
  WhyRora,
} from "./components/landing/ContentSections.jsx";
import CTA from "./components/landing/CTA.jsx";
import Footer from "./components/landing/Footer.jsx";

export default function App() {
  useEffect(() => {
    document.querySelectorAll('.reveal[data-state="hidden"]').forEach((el) => {
      const delay = Number.parseInt(el.style.getPropertyValue("--delay"), 10) || 0;
      window.setTimeout(() => el.setAttribute("data-state", "visible"), delay + 100);
    });
  }, []);

  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <div className="container">
          <div className="rule" />
        </div>
        <WhatIsRora />
        <WhatIsVerse />
        <WhyRora />
        <Archetypes />
        <UnderTheHood />
        <GetStarted />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </>
  );
}
