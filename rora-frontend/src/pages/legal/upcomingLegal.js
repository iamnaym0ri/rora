// The upcoming documents are the ones the server names as upcoming (GET /rora/main/legal/catalog `upcoming`), or
// this bundle's own while it can't be read (currentLegal.js). Their dates never ship with a build: publication and
// delivery are events that happen after this bundle exists, so the date comes from the server's notice record and is
// simply absent until it has been earned. Once the server selects the pair, nothing is upcoming (REFINEMENT 2.2.19z,
// #2700).

// One sentence, used identically on the current documents, on the upcoming
// reader and in the notice, so the three can never disagree about status.
export function describeUpcoming(selection) {
  if (!selection?.upcoming) return null;
  return selection.notice?.effectiveDate
    ? `An updated Terms of Service and Privacy Policy take effect on ${selection.notice.effectiveDate}.`
    : "An updated Terms of Service and Privacy Policy are published for review. They are not in effect, and the date will be stated in the notice we send.";
}
