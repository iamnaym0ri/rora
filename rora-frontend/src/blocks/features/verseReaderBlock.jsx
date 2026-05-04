import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import "../../verse.css";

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
