import ResourceImageViewer from "../../components/media/ResourceImageViewer.jsx";
import useResourceImageViewer from "../../components/media/useResourceImageViewer.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { createVerseResourcesClient } from "../../api/verseResourcesCore.js";
import { normalizeWork } from "./reader/readerWork.js";
import ReaderView from "./reader/ReaderView.jsx";
import "../../verse.css";
import "../../verse-reader.css";

// A post is a Reader work when it carries the Reader projection (post.reader)
// or raw metadata.reader. Reader works render the calm editorial Reader View;
// every other longform post keeps the existing generic reader rendering.
function isReaderWorkPost(post) {
  if (!post) return false;
  if (post.reader && typeof post.reader === "object") return true;
  const md = post.metadata && typeof post.metadata === "object" ? post.metadata : null;
  return !!(md && md.reader && typeof md.reader === "object");
}

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const value = String(url);
  if (/^https?:\/\//i.test(value) || value.startsWith("blob:") || value.startsWith("data:")) return value;
  if (!baseUrl) return value;
  if (value.startsWith("/")) return `${baseUrl}${value}`;
  return `${baseUrl}/${value}`;
}

function collectMediaUrls(post) {
  if (Array.isArray(post?.mediaUrls)) {
    return post.mediaUrls.map((entry) => String(entry || "").trim()).filter(Boolean);
  }
  if (Array.isArray(post?.media)) {
    return post.media
      .map((entry) => String(entry?.url || entry?.src || "").trim())
      .filter(Boolean);
  }
  return [
    post?.coverUrl,
    post?.cover_url,
    post?.imageUrl,
    post?.image_url,
  ].map((entry) => String(entry || "").trim()).filter(Boolean);
}

function textForPost(post) {
  return String(
    post?.text ||
    post?.content ||
    post?.caption ||
    post?.caption_raw ||
    ""
  ).trim();
}

export default function VerseReaderBlock({ postId, verseType, initialPost }) {
  const { emitIntent } = useVerse();
  const runtime = useVerseRuntime();
  const resolvedVerseType = verseType || runtime.verseType;
  const verseId = runtime.verseId;
  const resourceImage = useResourceImageViewer(verseId, postId);
  const [state, setState] = useState({
    loading: !initialPost,
    error: "",
    post: initialPost || null,
  });
  const apiBase = import.meta.env.VITE_API_BASE_URL || "";

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!postId || !resolvedVerseType) return;
      setState((prev) => ({ ...prev, loading: true, error: "" }));
      try {
        const res = await axios.get("/verses/feed/item", {
          params: { postId, verseType: resolvedVerseType, verseId },
        });
        if (cancelled) return;
        setState({
          loading: false,
          error: "",
          post: res.data?.post || null,
        });
      } catch (error) {
        if (cancelled) return;
        setState({
          loading: false,
          error: error?.response?.data?.error || "Could not open this post.",
          post: null,
        });
      }
    };

    if (!initialPost) {
      void run();
    }
    return () => {
      cancelled = true;
    };
  }, [initialPost, postId, resolvedVerseType, verseId]);

  const post = state.post;
  const mediaUrls = useMemo(() => collectMediaUrls(post), [post]);
  const copy = textForPost(post);
  const author = String(
    post?.author?.displayName ||
    post?.author?.name ||
    post?.author?.username ||
    "Verse author"
  ).trim();
  const createdAt = post?.createdAt || post?.created_at || null;

  const isReaderWork = isReaderWorkPost(post);
  const readerWork = useMemo(() => (isReaderWork ? normalizeWork(post) : null), [isReaderWork, post]);
  const closeOverlay = () => emitIntent({ type: "CLOSE_OVERLAY", from: "VerseReaderBlock" });
  const shareReaderWork = (work) => {
    if (!work) return;
    emitIntent({
      type: "SHARE_POST",
      from: "VerseReaderBlock",
      payload: { postId: work.id, post: work.rawPost, verseType: resolvedVerseType, title: work.title, text: work.excerpt },
    });
  };

  // ── Phase 4: hydrate the work's attached references in the modal path ──────
  // The archive surface passes attached resources down; the standalone
  // OPEN_VERSE_READER modal has no archive context, so hydrate them here from
  // verse.library (Resource Core, scope_type=verse). Resource Core already
  // filters the list to what the viewer may see, so private ids the viewer
  // can't access never appear — and no signed URL is rendered (we only fetch a
  // fresh access link at open time, mirroring the archive block).
  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  const [attachedResources, setAttachedResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [textNote, setTextNote] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const ids = Array.isArray(readerWork?.resourceIds) ? readerWork.resourceIds : [];
    if (!isReaderWork || !verseId || ids.length === 0) {
      setAttachedResources([]);
      setResourcesLoading(false);
      return undefined;
    }
    setResourcesLoading(true);
    (async () => {
      try {
        const out = await resourceClient.listResources(verseId, { scope_type: "verse" });
        if (cancelled) return;
        const list = Array.isArray(out?.resources) ? out.resources : [];
        const idSet = new Set(ids.map(String));
        setAttachedResources(list.filter((r) => idSet.has(String(r.id))));
      } catch {
        if (!cancelled) setAttachedResources([]);
      } finally {
        if (!cancelled) setResourcesLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isReaderWork, verseId, resourceClient, readerWork]);

  const openResourceImage = resourceImage.open;
  const openResource = useCallback(async (resource) => {
    if (!resource) return;
    const type = String(resource?.resource_type || resource?.resourceType || "file").toLowerCase();
    if (type === "image") { openResourceImage(resource); return; }
    if (type === "link") {
      const url = resource.url || resource.link || "";
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    if (type === "text") {
      const body = resource?.metadata?.body || resource?.description || "(empty note)";
      setTextNote({ title: resource.title || "Note", body });
      return;
    }
    // file / pdf / image — re-fetch a fresh signed/public access link every time.
    try {
      const out = await resourceClient.getResourceAccess(verseId, resource.id);
      const url = out?.access?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      /* denied — Resource Core gated; the modal stays silent (no leak). */
    }
  }, [resourceClient, verseId, openResourceImage]);

  // Reader work → render the calm editorial Reader View (rd-readerview).
  if (!state.loading && !state.error && readerWork) {
    return (
      <div className="rd" data-reader-modal="true">
        {resourceImage.viewerProps && <ResourceImageViewer {...resourceImage.viewerProps} />}
        <div className="rd-scroll">
          <div className="rd-page">
            <ReaderView
              work={readerWork}
              resources={attachedResources}
              resourcesLoading={resourcesLoading}
              onBack={closeOverlay}
              // Only public works can be shared (verse-post share gates on
              // visibility === "public"); hide Share for non-public works so the
              // modal never offers a dead-end action.
              onShare={String(readerWork.visibility || "public") === "public" ? shareReaderWork : undefined}
              onOpenResource={openResource}
              backLabel="Close"
            />
          </div>
        </div>

        {textNote ? (
          <div className="rd-note-scrim" onMouseDown={() => setTextNote(null)}>
            <div className="rd-note" onMouseDown={(e) => e.stopPropagation()}>
              <div className="rd-note-head">
                <span>{textNote.title}</span>
                <button type="button" className="rd-iconbtn" onClick={() => setTextNote(null)} aria-label="Close note">
                  <X size={15} strokeWidth={1.9} />
                </button>
              </div>
              <div className="rd-note-body">{textNote.body}</div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="v-reader">
      <div className="v-reader-head">
        <div>
          <div className="v-reader-kicker">Reader</div>
          <h2>{post?.title || copy.slice(0, 80) || "Longform post"}</h2>
        </div>
        <button
          type="button"
          className="v-reader-close"
          onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "VerseReaderBlock" })}
        >
          Close
        </button>
      </div>

      {state.loading ? <div className="v-reader-state">Loading…</div> : null}
      {!state.loading && state.error ? <div className="v-reader-state is-error">{state.error}</div> : null}

      {!state.loading && !state.error && post ? (
        <article className="v-reader-article">
          <div className="v-reader-meta">
            <span>{author}</span>
            {createdAt ? <span>{new Date(createdAt).toLocaleString()}</span> : null}
          </div>

          {mediaUrls[0] ? (
            <div className="v-reader-hero">
              <img src={resolveMediaUrl(mediaUrls[0], apiBase)} alt={post?.title || "Reader media"} loading="lazy" />
            </div>
          ) : null}

          <div className="v-reader-body">
            {copy.split(/\n{2,}/).filter(Boolean).map((paragraph, index) => (
              <p key={`${postId}-${index}`}>{paragraph}</p>
            ))}
          </div>
        </article>
      ) : null}
    </div>
  );
}
