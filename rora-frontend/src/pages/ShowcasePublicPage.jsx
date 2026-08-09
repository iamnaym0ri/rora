// SHOWCASE — public wall landing (`/showcase/:verseSlug`).
//
// The genuinely anonymous entry point for a public Showcase. It renders the SAME
// `ShowcaseWallBlock` composition the members' wall uses — one renderer, no
// divergent public clone — driven by the public projection, which contains only
// public Works, public-safe wall/artist identity and public-safe facets.
//
// No session, no membership and no Verse subaccount is created or required. The
// block receives an empty verse context, so every management affordance is off
// by construction rather than by a client role check.

import { useMemo } from "react";
import { useParams } from "react-router";
import { VerseContext } from "../verseContext.js";
import ShowcaseWallBlock from "../blocks/features/showcaseWallBlock.jsx";

export default function ShowcasePublicPage() {
  const { verseSlug } = useParams();

  // A read-only context. `emitIntent` is a no-op because a public visitor has no
  // Command Panel, no Verse runtime and nothing to dispatch into.
  const value = useMemo(() => ({
    userId: null,
    verseId: null,
    verseName: null,
    currentUserRole: null,
    recipeState: null,
    userSubAccount: null,
    verseManifest: null,
    verseRuntime: { userId: null, verseId: null, verseName: null, verseType: "", subaccountId: null, subaccount: null, mode: "self-verse" },
    emitIntent: () => {},
  }), []);

  return (
    <VerseContext.Provider value={value}>
      <ShowcaseWallBlock publicSlug={String(verseSlug || "")} />
    </VerseContext.Provider>
  );
}
