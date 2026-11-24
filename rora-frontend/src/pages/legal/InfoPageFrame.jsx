import { useEffect, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import useDismissLayer from "../../platform/useDismissLayer.js";
import useMobileViewport from "../../main/mobile/useMobileViewport.js";
import { useSwipeBack } from "../../main/mobile/swipeGestures.js";
import roraLogo from "../../assets/RoraSM.png";
import InfoLink from "./InfoLink.jsx";
import { infoFallback, infoOrigin } from "./infoNavigation.js";
import { legalSelectionPending, useLegalSelection } from "./currentLegal.js";
import "./legal-document.css";

export default function InfoPageFrame({ title, updated, policyKey, children, documentNotice, className = "" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const heading = useRef(null);
  const scrollBody = useRef(null);
  const page = useRef(null);
  const { isPhone } = useMobileViewport();
  const { user, legalStatus, legalLoading, legalAccepting, legalError, acceptLegalPolicies } = useAuth();
  // REFINEMENT 2.2.19z (#2700): the Upcoming tab follows the server's selection; this frame never asks for it.
  const legalSelection = useLegalSelection({ read: false });
  const upcomingTab = Boolean(legalSelection.upcoming) && !legalSelectionPending(legalSelection);
  const acceptance = legalStatus?.[policyKey === "terms" ? "acceptedTerms" : "acceptedPrivacy"];
  const accepted = acceptance?.isCurrent;
  const acceptedDate = acceptance?.acceptedAt ? new Date(acceptance.acceptedAt) : null;
  const acceptedAt = acceptedDate && !Number.isNaN(acceptedDate.getTime()) ? acceptedDate.toLocaleString() : "";
  const origin = infoOrigin(location);
  function back() {
    const distance = window.history.state?.idx - location.state?.infoReturnIndex;
    if (origin && Number.isInteger(distance) && distance > 0) navigate(-distance);
    else navigate(origin ? `${origin.pathname}${origin.search}${origin.hash}` : infoFallback(location, user ? "/app" : "/login"), { replace: true, state: origin?.state });
  }
  // #2761 (owner, 24 Nov): a reader opened from inside Rora (Settings › Legal, a footer link) shows over the screen it
  // came from, which stays mounted, hidden and inert (InfoRouteHost), with its own layers still on the native back
  // stack: the first Back closed Settings' open section out of sight, and only the second left the reader. The reader
  // is a layer itself now, opened last, so one Back (the key, Android's gesture) is this page's own back, and on a
  // phone the edge swipe takes the same step (iOS has no Back key). Readers opened straight from a link keep Back.
  useSwipeBack({ enabled: isPhone, element: page, onBack: back });
  useDismissLayer(Boolean(origin), back);
  useEffect(() => {
    window.scrollTo(0, 0);
    scrollBody.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [title]);
  return <div ref={page} className={`info-page ${className}`}>
    <header className="info-header">
      <div className="info-brand-row">
        <button type="button" className="info-back" onClick={back}><ArrowLeft size={17} aria-hidden="true" /> Back</button>
        <img src={roraLogo} alt="Rora" className="info-logo" />
      </div>
      <nav className="info-page-links" aria-label="Policies and support">
        {[['/terms', 'Terms of Service'], ['/privacy', 'Privacy Policy'], ...(upcomingTab ? [['/legal/upcoming', 'Upcoming']] : []), ['/legal/history', 'History'], ['/contact', 'Contact us']].map(([to, label]) =>
          <InfoLink key={to} to={to} aria-current={location.pathname === to ? "page" : undefined}>{label}</InfoLink>)}
      </nav>
    </header>
    <div className="info-scroll-body" ref={scrollBody}>
    <div className="info-title-row">
      <div><p className="info-eyebrow">Rora / {policyKey || className.includes("legal-reader") ? "Legal" : "Support"}</p><h1 ref={heading} tabIndex={-1}>{title}</h1></div>
      {(updated || documentNotice) && <div className="info-document-meta">{updated && <p className="info-updated">Last updated {updated}</p>}{documentNotice && <div className="info-document-notice">{documentNotice}</div>}</div>}
    </div>
    {children}
    <footer className="info-footer">
      <p>© {new Date().getFullYear()} rorasocial</p>
      <nav className="info-safety-links" aria-label="Safety and community">
        <InfoLink to="/community-guidelines">Community guidelines</InfoLink>
        <InfoLink to="/child-safety">Child safety standards</InfoLink>
        <InfoLink to="/takedown-request">Request intimate image removal</InfoLink>
      </nav>
      <button type="button" className="info-back info-footer-back" aria-label="Return to previous page" onClick={back}><ArrowLeft size={17} aria-hidden="true" /> Back</button>
      {user && policyKey && <div className="info-consent">
        <p role="status">{legalLoading ? "Checking acknowledgment…" : accepted ? acceptedAt ? `${policyKey === "privacy" ? "Privacy acknowledgment recorded" : "Terms acceptance recorded"} on ${acceptedAt}` : "Your acknowledgment is recorded." : "No current acknowledgment is recorded."}</p>
        {!accepted && <p>By selecting Accept and Continue, you agree to the Terms of Service and acknowledge the Privacy Policy. This does not give consent to every use of information.</p>}
        {!accepted && <button type="button" className="info-action" disabled={legalLoading || legalAccepting} onClick={async () => {
          const result = await acceptLegalPolicies();
          if (result?.acceptedAll) back();
        }}>{legalAccepting ? "Accepting…" : "Accept and Continue"}</button>}
        {legalError && <p className="info-error" role="alert">{legalError}</p>}
      </div>}
    </footer>
    </div>
  </div>;
}
