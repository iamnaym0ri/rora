import { useEffect, useState } from "react";
import axios from "axios";
import catalog from "../../../../shared/legal/catalog.json";

// The upcoming documents ship with the build. Their dates do not, and cannot:
// publication and delivery are events that happen after this bundle exists, so
// the date is asked for at runtime and is simply absent until it has been
// earned. Nothing here renders a date, or a claim of applicability, that the
// operator has not actually recorded.
const pending = catalog.upcoming
  && (catalog.upcoming.terms !== catalog.current.terms || catalog.upcoming.privacy !== catalog.current.privacy);

export const upcomingLegal = pending
  ? { terms: catalog.documents[catalog.upcoming.terms], privacy: catalog.documents[catalog.upcoming.privacy] }
  : null;

let recorded; // one request per page load, shared by every reader that asks
export function useUpcomingNotice() {
  const [notice, setNotice] = useState(() => recorded ?? null);
  useEffect(() => {
    if (!upcomingLegal || recorded !== undefined) return undefined;
    let live = true;
    axios.get("/rora/main/legal/catalog")
      .then(({ data }) => { recorded = data?.upcoming || null; if (live) setNotice(recorded); })
      .catch(() => { /* the documents read perfectly well without a date */ });
    return () => { live = false; };
  }, []);
  return notice;
}

// One sentence, used identically on the current documents, on the upcoming
// reader and in the notice, so the three can never disagree about status.
export function describeUpcoming(notice) {
  if (!upcomingLegal) return null;
  return notice?.effectiveDate
    ? `An updated Terms of Service and Privacy Policy take effect on ${notice.effectiveDate}.`
    : "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send.";
}
