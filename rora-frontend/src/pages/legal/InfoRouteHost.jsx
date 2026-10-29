import { cloneElement, useLayoutEffect, useRef } from "react";
import { Route, Routes, useLocation } from "react-router";
import { useAuth } from "../../useAuth.js";
import TermsOfService from "../TermsOfService.jsx";
import PrivacyPolicy from "../PrivacyPolicy.jsx";
import Contact from "../Contact.jsx";
import CommunityGuidelines from "../CommunityGuidelines.jsx";
import ChildSafety from "../ChildSafety.jsx";
import TakedownRequest from "../TakedownRequest.jsx";
import DeleteAccount from "../DeleteAccount.jsx";
import LegalHistory from "./LegalHistory.jsx";
import UpcomingPolicy from "./UpcomingPolicy.jsx";
import { infoOrigin, isInfoPath } from "./infoNavigation.js";

export default function InfoRouteHost({ children }) {
  const location = useLocation();
  const { user, legalStatus } = useAuth();
  const origin = isInfoPath(location.pathname) ? infoOrigin(location) : null;
  // A protected screen must never mount behind a birthday/consent requirement.
  const gated = user && (user.birthdayRequired || legalStatus?.pendingDeletion || !legalStatus?.acceptedAll);
  const background = !gated && origin;
  const previous = useRef(location);

  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = location;
    if (isInfoPath(prior.pathname) && !isInfoPath(location.pathname) && infoOrigin(prior)?.key === location.key) {
      window.scrollTo(0, prior.state?.infoScrollY || 0);
      const id = prior.state?.infoFocusId;
      if (id) document.querySelector(`[data-info-link="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    }
  }, [location]);

  return <>
    <div hidden={Boolean(background)} inert={Boolean(background)}>
      {cloneElement(children, { location: background || location })}
    </div>
    {background && <Routes>
      <Route path="/terms" element={<TermsOfService />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/community-guidelines" element={<CommunityGuidelines />} />
      <Route path="/child-safety" element={<ChildSafety />} />
      <Route path="/takedown-request" element={<TakedownRequest />} />
      <Route path="/delete-account" element={<DeleteAccount />} />
      <Route path="/legal/history" element={<LegalHistory />} />
      <Route path="/legal/upcoming" element={<UpcomingPolicy />} />
    </Routes>}
  </>;
}
