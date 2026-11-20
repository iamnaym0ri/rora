// Release 2.2.19k (owner, 19 Nov: E2–E5; contract S7 "Render-page contract"): the website's link-preview render pages.
// The server opens one in headless Chromium, waits for the ready signal and captures #rora-preview-root (w×h, top-left)
// as the picture Instagram, X, WhatsApp, iMessage and Discord show for a Rora link. The page draws no Rora logo (the
// server adds it) and has nothing of the app around it: no providers, gates or chrome (main.jsx renders it alone).
//
// What it draws, from the public preview model only (no cookies):
// - a post: its picture fills the frame (object-fit cover). A Reader work, or a post without a picture, is its
//   Joined-feed card: the share overlay's own post preview (SharePacketPreview → JoinedFeedPost), fed the model as the
//   packet it is.
// - a Verse, and the Verse of an invite token: its hero filling the frame with its name on the bottom left
//   (VerseHeroPreviewCard, 2.2.19n N23; it was the share overlay's Verse widget).
// - a profile: ProfilePreviewCard (the banner behind; the picture centred, the display name and username below it).
// The reused cards keep their own components and styles. They are drawn at the width they have on Rora, with a
// desktop viewport pinned for their viewport-relative sizes, then scaled whole into the frame on black. Where a card
// asks for Main or Auth, it gets a signed-out stranger (read-only stubs), never a session.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MemoryRouter } from "react-router";
import "../main/main.css";
import "../main/feed/feedBatch.css";
import "../main/profileLibrary/profileVerseLibrary.css";
import "./linkPreview.css";
import { MainContext } from "../main/MainContext.jsx";
import { AuthContext } from "../authContext.js";
import SharePacketPreview from "../main/components/SharePacketPreview.jsx";
import { getPacketFeedPresentation } from "../main/feed/joinedVerseBundles.js";
import { normalizeMediaItem } from "../main/feed/packetMedia.js";
import { resolveRenderer } from "../main/contracts/rendererRegistry.js";
import { buildBackendUrl } from "../main/utils/backendUrl.js";
import ProfilePreviewCard from "./ProfilePreviewCard.jsx";
import VerseHeroPreviewCard from "./VerseHeroPreviewCard.jsx";
import {
  fitStage,
  packetPreviewMediaItem,
  parseLinkPreviewLocation,
  previewModelPath,
  previewPostMode,
  readPreviewModelResponse,
} from "./linkPreviewModel.js";
import { markPreview, PREVIEW_READY, PREVIEW_REFUSED, settlePreview } from "./linkPreviewReady.js";

const SIGNED_OUT_MAIN = Object.freeze({ user: null });
const SIGNED_OUT_AUTH = Object.freeze({ user: null, loading: false, accountState: null });

// The width a Joined-feed card has on Rora.
const STAGE_WIDTH = { card: 560 };

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

function postRendererId(packet) {
  const presentation = getPacketFeedPresentation(packet);
  return resolveRenderer(presentation.recipeKey || packet?.verse?.verseKey, packet?.packetType, packet?.renderVariant);
}

function PreviewContent({ result, page, stageRef }) {
  const { type, model } = result;
  if (type === "profile") return <ProfilePreviewCard model={model} width={page.width} height={page.height} />;
  // 2.2.19n (owner, 20 Nov: N23): a Verse, and an invite's Verse, is its hero filling the frame with its name on the
  // bottom left (it was the share overlay's Verse widget, which Instagram's box cut down).
  if (type === "verse" || type === "invite") return <VerseHeroPreviewCard model={model} width={page.width} height={page.height} />;
  if (type === "post" && previewPostMode(model, { rendererId: postRendererId(model) }) === "image") {
    const { url } = normalizeMediaItem(packetPreviewMediaItem(model));
    return <img className="rora-link-preview-image" src={url} alt="" />;
  }
  return (
    <div ref={stageRef} className="rora-link-preview-stage" style={{ width: STAGE_WIDTH.card }}>
      <SharePacketPreview packet={model} />
    </div>
  );
}

export default function LinkPreviewApp() {
  const page = useMemo(() => parseLinkPreviewLocation(window.location), []);
  const [result, setResult] = useState(() => (page ? { state: "loading" } : { state: "refused" }));
  const rootRef = useRef(null);
  const stageRef = useRef(null);

  useLayoutEffect(() => {
    const html = document.documentElement;
    html.classList.add("rora-link-preview");
    html.setAttribute("data-rora-theme", "dark");
    html.style.colorScheme = "dark";
  }, []);

  useEffect(() => {
    if (!page) return undefined;
    const controller = new AbortController();
    fetch(buildBackendUrl(previewModelPath(page)), {
      credentials: "omit",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => { if (!controller.signal.aborted) setResult(readPreviewModelResponse(page.type, body)); })
      .catch(() => { if (!controller.signal.aborted) setResult({ state: "refused" }); });
    return () => controller.abort();
  }, [page]);

  useEffect(() => {
    if (result.state === "refused") {
      markPreview(document, PREVIEW_REFUSED);
      return undefined;
    }
    if (result.state !== "ready") return undefined;
    let live = true;
    void settlePreview({
      root: rootRef.current,
      fonts: document.fonts,
      nextFrame,
      beforeReady: () => {
        const stage = stageRef.current;
        if (!stage || !live) return;
        const { scale, x, y } = fitStage({
          frameWidth: page.width, frameHeight: page.height, stageWidth: stage.offsetWidth, stageHeight: stage.offsetHeight,
        });
        stage.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        stage.style.visibility = "visible";
      },
    }).then(() => { if (live) markPreview(document, PREVIEW_READY); });
    return () => { live = false; };
  }, [page, result]);

  return (
    <MemoryRouter>
      <AuthContext.Provider value={SIGNED_OUT_AUTH}>
        <MainContext.Provider value={SIGNED_OUT_MAIN}>
          <div
            id="rora-preview-root"
            ref={rootRef}
            className="main-shell-root rora-link-preview-root"
            style={{ width: page?.width || 1080, height: page?.height || 1080, minHeight: page?.height || 1080 }}
            data-preview-type={page?.type || undefined}
          >
            {result.state === "ready" ? <PreviewContent result={result} page={page} stageRef={stageRef} /> : null}
          </div>
        </MainContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
}
