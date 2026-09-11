import { useEffect, useMemo, useState } from "react";
import { Back } from "../../../assets/svg.jsx";
import { useAuth } from "../../../useAuth.js";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import axios from "../../../axios.jsx";
import {
  PostViewerPane,
  buildAestheticSelfIdentity,
  getBoardItemPostId,
  resolveCockpitBackerBadgeState,
} from "./aestheticProfileSharedView.jsx";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import "../../../verse.css";

function resolveViewerItem(items = [], startPostId) {
  const target = String(startPostId || "").trim();
  if (!target) return null;
  return (Array.isArray(items) ? items : []).find((entry) => {
    const entryId = entry?.id ?? entry?.postId ?? entry?.post_id ?? entry?.post?.id ?? null;
    return String(entryId || "") === target;
  }) || null;
}

export default function AestheticTabletViewerBlock() {
  const { emitIntent, routeState, userSubAccount, verseName } = useVerse();
  const runtime = useVerseRuntime();
  const { user: authUser } = useAuth();
  const viewer = routeState?.tabletViewer || null;
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype || verseName) || "aesthetics";
  const verseId = runtime.verseId;
  const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const [captionHiddenIds, setCaptionHiddenIds] = useState(() => new Set());
  const [selfBadgeState, setSelfBadgeState] = useState(null);

  useEffect(() => {
    const selfSubaccountId = userSubAccount?.id;
    if (selfSubaccountId == null) {
      setSelfBadgeState(null);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const response = await axios.get("/rora/main/cockpit");
        if (cancelled) return;
        setSelfBadgeState(resolveCockpitBackerBadgeState(response?.data, selfSubaccountId));
      } catch {
        if (!cancelled) setSelfBadgeState(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userSubAccount?.id]);

  const items = Array.isArray(viewer?.items) ? viewer.items : [];
  const selfIdentity = buildAestheticSelfIdentity({
    authUser,
    userSubAccount,
    apiBase,
    badgeState: selfBadgeState,
  });
  const identity = viewer?.identity || selfIdentity;
  const title =
    viewer?.source === "board"
      ? `${identity?.displayName || "Profile"}'s Board Posts`
      : `${identity?.displayName || "Profile"}'s Posts`;
  const activeBoardItem = useMemo(
    () => resolveViewerItem(items, viewer?.startPostId),
    [items, viewer?.startPostId]
  );
  const activeBoardPost = useMemo(() => {
    if (!activeBoardItem) return null;
    if (activeBoardItem.post && typeof activeBoardItem.post === "object") {
      const postId = getBoardItemPostId(activeBoardItem);
      return { ...activeBoardItem.post, id: postId || activeBoardItem.post?.id };
    }
    const postId = getBoardItemPostId(activeBoardItem);
    return postId ? { ...activeBoardItem, id: postId } : activeBoardItem;
  }, [activeBoardItem]);

  const isCaptionHidden = (postId) => captionHiddenIds.has(String(postId || ""));
  const toggleCaption = (postId) => {
    const key = String(postId || "");
    setCaptionHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section className="aest-tablet-section aest-tablet-section--viewer">
      <div className="aest-tablet-viewer__header">
        <button
          type="button"
          className="aest-tablet-viewer__back"
          onClick={() => emitIntent({ type: "CLEAR_AESTHETIC_TABLET_VIEWER", from: "AestheticTabletViewerBlock" })}
        >
          <Back size={16} />
          <span>Back</span>
        </button>
        <div className="aest-tablet-viewer__title">{title}</div>
        <div className="aest-tablet-viewer__headerSpacer" aria-hidden="true" />
      </div>

      <div className="aest-tablet-viewer__body">
        {viewer?.source === "board" ? (
          <PostViewerPane
            item={activeBoardPost}
            identity={identity}
            viewerUserId={authUser?.id}
            viewerSubAccId={userSubAccount?.id}
            viewerUsername={selfIdentity?.username}
            apiBase={apiBase}
            verseType={verseType}
            verseId={verseId}
            onShare={(post) => emitIntent({
              type: "SHARE_POST",
              from: "AestheticTabletViewerBlock",
              payload: {
                postId: post?.id,
                post,
                verseType,
                verseId,
              },
            })}
            showCaptionOverlay={!isCaptionHidden(activeBoardPost?.id)}
            onToggleCaption={() => toggleCaption(activeBoardPost?.id)}
            showBack={!!viewer?.fromBoardId}
            onBack={viewer?.fromBoardId ? () => emitIntent({ type: "CLEAR_AESTHETIC_TABLET_VIEWER", from: "AestheticTabletViewerBlock" }) : null}
            showGoToPost={!!activeBoardPost?.id}
            onGoToPost={
              activeBoardPost?.id
                ? () =>
                    emitIntent({
                      type: "OPEN_AESTHETIC_TABLET_POST_FOCUS",
                      from: "AestheticTabletViewerBlock",
                      payload: { postId: activeBoardPost.id },
                    })
                : null
            }
          />
        ) : (
          <div className="aest-tablet-viewer__stream">
            {items.map((item, index) => (
              <PostViewerPane
                key={String(item?.id || "") || `post-${index}`}
                item={item}
                identity={identity}
                viewerUserId={authUser?.id}
                viewerSubAccId={userSubAccount?.id}
                viewerUsername={selfIdentity?.username}
                apiBase={apiBase}
                verseType={verseType}
                verseId={verseId}
                onShare={(post) => emitIntent({
                  type: "SHARE_POST",
                  from: "AestheticTabletViewerBlock",
                  payload: {
                    postId: post?.id,
                    post,
                    verseType,
                    verseId,
                  },
                })}
                showCaptionOverlay={!isCaptionHidden(item?.id)}
                onToggleCaption={() => toggleCaption(item?.id)}
                showBack={false}
                onBack={null}
                showGoToPost={false}
                onGoToPost={null}
                enableDoubleTapLike
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
