// OUTREACH DRAFT PREVIEW — `/p/:token` (Track A / A2a, R4 + R5).
//
// A signed-out, read-only view of ONE outreach draft, rendered AS THE REAL
// RECIPE: the draft's own layout root, design profile, regions and navigation,
// through the recipe's layout roots in preview mode, with every content area
// shown as a structural placeholder. The token grants viewing this draft and
// nothing else — no session, no membership, no join, no write.
//
// Deliberately outside <Protect> and outside the Main shell, like the public
// Showcase wall and the invite landing. The page installs `noindex, nofollow`
// (the server also sends X-Robots-Tag) and `no-referrer`, since the URL itself
// carries the token.

import { Component, useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";

import axios from "../axios.jsx";
import { VerseContext } from "../verseContext.js";
import { DraftPreviewContext } from "./draftPreviewContext.js";
import { previewCopyFor } from "./draftPreviewCopy.js";
import DraftPreviewBanner from "./DraftPreviewBanner.jsx";
import DraftPreviewUnavailable from "./DraftPreviewUnavailable.jsx";
import ReaderDraftPreview from "./ReaderDraftPreview.jsx";
import ShowcaseDraftPreview from "./ShowcaseDraftPreview.jsx";
import ChannelHubDraftPreview from "./ChannelHubDraftPreview.jsx";
import "./draftPreview.css";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const RENDERERS = Object.freeze({
  "editorial_journal.reader": ReaderDraftPreview,
  "gallery_showcase.showcase_wall": ShowcaseDraftPreview,
  "chat_community.channel_hub": ChannelHubDraftPreview,
});

// A read-only Verse context: no user, no Verse id, no runtime, and an intent
// emitter that goes nowhere. Recipe components that read the Verse context get
// nothing they could act with.
const READ_ONLY_VERSE_CONTEXT = Object.freeze({
  userId: null,
  verseId: null,
  verseName: null,
  currentUserRole: null,
  recipeState: null,
  userSubAccount: null,
  verseManifest: null,
  verseRuntime: { userId: null, verseId: null, verseName: null, verseType: "", subaccountId: null, subaccount: null, mode: "self-verse" },
  emitIntent: () => {},
});

function useHeadMeta(name, content) {
  useEffect(() => {
    let meta = document.querySelector(`meta[name="${name}"][data-rora-draft-preview="true"]`);
    const created = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", name);
      meta.setAttribute("data-rora-draft-preview", "true");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", content);
    return () => {
      if (created && meta?.parentNode) meta.parentNode.removeChild(meta);
    };
  }, [name, content]);
}

class PreviewBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <DraftPreviewUnavailable /> : this.props.children;
  }
}

export default function DraftPreviewRoute() {
  const { token = "" } = useParams();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: "loading", payload: null });

  useHeadMeta("robots", "noindex, nofollow");
  useHeadMeta("referrer", "no-referrer");

  useEffect(() => {
    const previous = document.title;
    const name = state.payload?.draft?.communityName;
    document.title = name ? `${name} · Preview · Rora` : "Preview · Rora";
    return () => { document.title = previous; };
  }, [state.payload?.draft?.communityName]);

  useEffect(() => {
    if (!TOKEN_PATTERN.test(token)) {
      setState({ status: "unavailable", payload: null });
      return undefined;
    }
    let cancelled = false;
    setState({ status: "loading", payload: null });
    axios.get(`/verses/draft-preview/${encodeURIComponent(token)}`, { withCredentials: false, timeout: 20_000 })
      .then((response) => {
        if (cancelled) return;
        const payload = response?.data;
        const known = payload?.ok === true && RENDERERS[payload?.draft?.recipeKey];
        setState(known ? { status: "ready", payload } : { status: "unavailable", payload: null });
      })
      .catch((error) => {
        if (cancelled) return;
        const status = Number(error?.response?.status);
        setState({ status: status === 404 ? "unavailable" : "failed", payload: null });
      });
    return () => { cancelled = true; };
  }, [token, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const recipeKey = state.payload?.draft?.recipeKey || null;
  const previewValue = useMemo(
    () => (recipeKey ? { recipeKey, copy: previewCopyFor(recipeKey) } : null),
    [recipeKey],
  );

  const Renderer = recipeKey ? RENDERERS[recipeKey] : null;
  return (
    <div className="dp-root" data-rora-surface="media" data-draft-preview-state={state.status}>
      {state.status === "ready" && Renderer ? (
        <>
          <DraftPreviewBanner draft={state.payload.draft} />
          <div className="dp-stage" data-recipe-key={recipeKey}>
            <PreviewBoundary>
              <VerseContext.Provider value={READ_ONLY_VERSE_CONTEXT}>
                <DraftPreviewContext.Provider value={previewValue}>
                  <Renderer payload={state.payload} />
                </DraftPreviewContext.Provider>
              </VerseContext.Provider>
            </PreviewBoundary>
          </div>
        </>
      ) : state.status === "loading" ? (
        <main className="dp-state"><p className="dp-loading">Opening preview</p></main>
      ) : state.status === "failed" ? (
        <DraftPreviewUnavailable onRetry={retry} />
      ) : (
        <DraftPreviewUnavailable />
      )}
    </div>
  );
}
