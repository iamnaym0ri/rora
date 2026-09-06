import { useEffect } from "react";

// R4 / F-40 — every page's browser tab read "Privileged Access".
//
// `document.title` was never assigned anywhere in the portal, so a session with
// four tabs open gave the operator four identical labels and no way to tell the
// Review Queue from Emergency Controls without switching to each.
//
// The suffix stays constant so a Rora tab is recognisable in a strip of thirty,
// and the page's own name comes first because that is the part a truncated tab
// still shows.
const SUFFIX = "Rora Privileged";

export default function usePageTitle(title, { context } = {}) {
  useEffect(() => {
    const previous = document.title;
    const parts = [title, context, SUFFIX].filter(Boolean);
    document.title = parts.join(" · ");
    return () => { document.title = previous; };
  }, [title, context]);
}
