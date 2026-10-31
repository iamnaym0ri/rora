import RecoveryActions from '../../platform/RecoveryActions.jsx';
import { unusableFileError, unusableFileMessage } from '../../platform/mediaRefusal.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { isNativeTrial } from '../../platform/native.js';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useModalFocus from "../mobile/useModalFocus.js";
import toast from "react-hot-toast";
import { useAuth } from "../../useAuth.js";
import { CREATE_IN_REVIEW, EDIT_IN_REVIEW_DETAIL, EDIT_OUTCOME, createResponseOutcome } from "../contracts/editOutcome.js";
import { canDeleteMainPost, isMainPostRecord } from "../contracts/mainPostDelete.js";
import MainPostDeleteConfirm from "../components/MainPostDeleteConfirm.jsx";
import { COMPOSER_STEPS, CONTENT_TYPES, postTypeForBackend } from "./lib/composerContracts.js";
import { bakeImageFile } from "./lib/mediaBake.js";
import useComposerState from "./hooks/useComposerState.js";
import useContentCreate from "./hooks/useContentCreate.js";
import useMediaEdits from "./hooks/useMediaEdits.js";
import ComposeStep from "./steps/ComposeStep.jsx";
import EditMediaStep from "./steps/EditMediaStep.jsx";
import PublishStep from "./steps/PublishStep.jsx";
import ComposerProgressHeader from "./components/ComposerProgressHeader.jsx";
import ComposerFooterNav from "./components/ComposerFooterNav.jsx";
import UploadProgressModal from "./components/UploadProgressModal.jsx";

function toMsFromSeconds(value) {
  const next = Number(value);
  if (!Number.isFinite(next) || next < 0) return null;
  return Math.round(next * 1000);
}

function parseMediaPolicyIssue(message, assets = []) {
  const text = String(message || "").trim();
  if (!text.toLowerCase().startsWith("media policy:")) {
    return { message: "", flaggedAssetIds: [] };
  }

  const fileMatch = text.match(/file\s+"([^"]+)"/i);
  if (!fileMatch?.[1]) {
    return { message: text, flaggedAssetIds: [] };
  }

  const target = String(fileMatch[1] || "").trim().toLowerCase();
  const flaggedAssetIds = (Array.isArray(assets) ? assets : [])
    .filter((asset) => String(asset?.name || "").trim().toLowerCase() === target)
    .map((asset) => asset.id)
    .filter(Boolean);

  return { message: text, flaggedAssetIds };
}

// Who a just-published Main post is for (PrivacySelector's values).
const PUBLISHED_AUDIENCE = Object.freeze({
  public: "Anyone on Rora can see it.",
  friends: "Your friends can see it.",
  private: "Only you can see it.",
});

export default function MainComposerOverlay({
  open,
  onClose,
  onPublished,
  onNavigateProfile,
  mobileMode = false,
}) {
  const composer = useComposerState({ open });
  const resetComposer = composer.resetComposer;
  const mediaEdits = useMediaEdits();
  const contentCreate = useContentCreate();
  const refusedSubmission = contentCreate.action.pending;
  // The journal outlives an editor: a late refusal is consumed once on reopen.
  // Clear only this request's assets; prose/new attachments may have changed.
  useEffect(() => {
    if (!refusedSubmission?.fileRefusal || composer.state.refusedOperationId === refusedSubmission.id) return;
    const fields = Object.fromEntries(refusedSubmission.snapshot?.fields || []);
    let assetIds = [];
    try { assetIds = (JSON.parse(fields.blocks || '{}').edits || []).map(edit => edit.assetId); } catch { /* no guessed asset identity */ }
    composer.refuseMedia(refusedSubmission.fileRefusal, refusedSubmission.id, assetIds);
  }, [composer, refusedSubmission]);
  const [publishBusy, setPublishBusy] = useState(false);
  const [mediaPolicyIssue, setMediaPolicyIssue] = useState({ message: "", flaggedAssetIds: [] });
  // A post saved but held for review: { response, openProfile } until Done.
  const [heldPost, setHeldPost] = useState(null);
  const heldDoneRef = useRef(null);
  // A post just published: { response, openProfile } until Done. Nothing else
  // shows an author their Main post again (a profile shows Verses, the Feed
  // joined Verses) and in the app a toast is never seen, so this is where they
  // see it went out, and where they can take it down (8B Main acceptance).
  const [publishedPost, setPublishedPost] = useState(null);
  const publishedDoneRef = useRef(null);
  // The just-created post a Delete was asked for (MainPostDeleteConfirm).
  const [deleteTarget, setDeleteTarget] = useState(null);
  const { user } = useAuth();
  const coverUrlRef = useRef("");

  const maxStepIndex = COMPOSER_STEPS.length - 1;

  const mediaAssetIds = useMemo(() => composer.state.mediaAssets.map((asset) => asset.id), [composer.state.mediaAssets]);
  const activeAsset = useMemo(
    () => composer.state.mediaAssets[composer.state.activeMediaIndex] || null,
    [composer.state.activeMediaIndex, composer.state.mediaAssets]
  );

  useEffect(() => {
    mediaEdits.clearUnused(mediaAssetIds);
  }, [mediaAssetIds, mediaEdits]);

  useEffect(() => {
    if (!open) return;
    if (composer.state.stepIndex !== 1) return;
    if (activeAsset?.kind !== "image" || !activeAsset.id) return;
    mediaEdits.ensure(activeAsset.id);
  }, [activeAsset, composer.state.stepIndex, mediaEdits, open]);

  useEffect(() => {
    if (!open) return;
    setMediaPolicyIssue({ message: "", flaggedAssetIds: [] });
  }, [open]);

  useEffect(() => {
    const currentUrl = String(composer.state.videoCover?.url || "");
    if (coverUrlRef.current && coverUrlRef.current !== currentUrl) {
      try {
        URL.revokeObjectURL(coverUrlRef.current);
      } catch {
        // ignore
      }
    }
    coverUrlRef.current = currentUrl;
  }, [composer.state.videoCover?.url]);

  useEffect(() => () => {
    if (coverUrlRef.current) {
      try {
        URL.revokeObjectURL(coverUrlRef.current);
      } catch {
        // ignore
      }
    }
  }, []);

  const dirty = useMemo(() => {
    if (composer.state.mediaAssets.length > 0) return true;
    if (String(composer.state.tweetText || "").trim()) return true;
    if (String(composer.state.caption || "").trim()) return true;
    return false;
  }, [composer.state.caption, composer.state.mediaAssets.length, composer.state.tweetText]);

  // The shared focus contract (its own Escape handler, with the discard
  // question, stays): focus moves in, the app behind is inert, and focus
  // returns to the Create button on close.
  const composerShellRef = useRef(null);
  useModalFocus({ active: Boolean(open), containerRef: composerShellRef });

  // Leaving after a post held for review: what a published post does next
  // (onPublished, the optional profile hop), once the person has read why it
  // is not out yet. The draft is saved, so nothing asks to discard it.
  const finishHeld = useCallback(() => {
    const held = heldPost;
    setHeldPost(null);
    resetComposer();
    onPublished?.(held?.response);
    if (held?.openProfile) onNavigateProfile?.();
    onClose?.();
  }, [heldPost, onClose, onNavigateProfile, onPublished, resetComposer]);

  useEffect(() => {
    if (heldPost) heldDoneRef.current?.focus();
  }, [heldPost]);

  // Leaving after a published post: what used to happen at once on publish.
  const finishPublished = useCallback(() => {
    const published = publishedPost;
    setPublishedPost(null);
    resetComposer();
    onPublished?.(published?.response);
    if (published?.openProfile) onNavigateProfile?.();
    onClose?.();
  }, [onClose, onNavigateProfile, onPublished, publishedPost, resetComposer]);

  useEffect(() => {
    if (publishedPost) publishedDoneRef.current?.focus();
  }, [publishedPost]);

  // The post this composer just created, if the viewer may delete it: their
  // own Main post (never a Verse post), by its id (mainPostDelete.js).
  const createdPost = heldPost?.response || publishedPost?.response || null;
  const createdPostDeletable = canDeleteMainPost({
    viewerUserId: user?.id,
    authorUserId: createdPost?.author?.userId,
    isMainPost: isMainPostRecord(createdPost),
  }) && Number(createdPost?.id) > 0;

  // Deleted on the server (or already gone): the post no longer exists, so
  // nothing that follows a publish runs (no onPublished, no profile hop).
  const handleCreatedPostDeleted = useCallback((postId) => {
    setDeleteTarget(null);
    setHeldPost(null);
    setPublishedPost(null);
    resetComposer();
    window.dispatchEvent(new CustomEvent("rora:main-content-deleted", {
      detail: { postId: Number(postId) || null, authorUserId: Number(user?.id || 0) || null },
    }));
    onClose?.();
  }, [onClose, resetComposer, user?.id]);

  useEffect(() => {
    if (!open) return undefined;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (publishBusy || contentCreate.uploading) return;
        // The delete confirmation answers its own Escape (Keep it).
        if (deleteTarget) return;
        if (heldPost) {
          finishHeld();
          return;
        }
        if (publishedPost) {
          finishPublished();
          return;
        }
        if (dirty) {
          const confirmed = window.confirm("Discard this draft?");
          if (!confirmed) return;
        }
        resetComposer();
        onClose?.();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [resetComposer, contentCreate.uploading, deleteTarget, dirty, finishHeld, finishPublished, heldPost, onClose, open, publishBusy, publishedPost]);

  const closeWithGuard = useCallback(() => {
    if (publishBusy || contentCreate.uploading) return;
    if (deleteTarget) return;
    if (heldPost) {
      finishHeld();
      return;
    }
    if (publishedPost) {
      finishPublished();
      return;
    }
    if (dirty) {
      const confirmed = window.confirm("Discard this draft?");
      if (!confirmed) return;
    }
    resetComposer();
    onClose?.();
  }, [resetComposer, contentCreate.uploading, deleteTarget, dirty, finishHeld, finishPublished, heldPost, onClose, publishBusy, publishedPost]);

  const currentValidation = composer.validation[composer.currentStepKey] || { valid: true, message: "" };

  const handleNext = useCallback(() => {
    if (!currentValidation.valid) return;

    const step = composer.state.stepIndex;
    if (step === 0) {
      if (composer.state.mediaAssets.length > 0) {
        composer.setStepIndex(1);
      } else {
        composer.setStepIndex(2);
      }
      return;
    }

    if (step === 1) {
      composer.setStepIndex(2);
      return;
    }

    if (step < maxStepIndex) {
      composer.setStepIndex(step + 1);
    }
  }, [composer, currentValidation.valid, maxStepIndex]);

  const handleBack = useCallback(() => {
    const step = composer.state.stepIndex;
    if (step === 2 && composer.state.mediaAssets.length === 0) {
      composer.setStepIndex(0);
      return;
    }
    composer.setStepIndex(step - 1);
  }, [composer]);

  const handlePublish = useCallback(async () => {
    if (publishBusy || contentCreate.uploading) return;
    if (!composer.validation.publish?.valid) return;

    setPublishBusy(true);

    const generation = nativeSessionBoundary.capture();
    try {
      const files = [];
      const bakedEditMeta = [];
      const trimStartMs = toMsFromSeconds(composer.state.videoTrim?.start);
      const trimEndCandidate = toMsFromSeconds(composer.state.videoTrim?.end);
      const trimEndMs = Number.isFinite(trimEndCandidate) && Number.isFinite(trimStartMs) && trimEndCandidate <= trimStartMs
        ? null
        : trimEndCandidate;
      const coverTimeMs = toMsFromSeconds(composer.state.videoCover?.time);

      for (const asset of composer.state.mediaAssets) {
        if (!asset?.file) continue;

        if (asset.kind === "image") {
          const edit = mediaEdits.getEdit(asset.id);
          const baked = await bakeImageFile(asset.file, edit);
          files.push(baked);
          bakedEditMeta.push({
            assetId: asset.id,
            baked: true,
            edit,
          });
        } else {
          files.push(asset.file);
          bakedEditMeta.push({
            assetId: asset.id,
            baked: false,
            kind: asset.kind,
          });
        }
      }

      const response = await contentCreate.createContent({
        postType: postTypeForBackend(composer.state.contentType || CONTENT_TYPES.POST),
        textContent: composer.state.contentType === CONTENT_TYPES.TWEET
          ? composer.state.tweetText
          : "",
        caption: composer.state.contentType === CONTENT_TYPES.TWEET
          ? ""
          : composer.state.caption,
        visibility: composer.state.visibility,
        allowLikes: composer.state.allowLikes,
        allowComments: composer.state.allowComments,
        // The author's content warning. Carried in the same payload the
        // reliable-action fingerprint is computed over, so toggling it on a
        // retry is a different request rather than a silent change.
        contentWarning: composer.state.contentWarning,
        replyPermission: composer.state.replyPermission,
        mediaFiles: files,
        blocks: {
          composerVersion: 1,
          mode: composer.state.contentType,
          bakedImageCount: bakedEditMeta.filter((row) => row.baked).length,
          mediaCount: files.length,
          edits: bakedEditMeta,
          video: {
            trimStartMs,
            trimEndMs,
            coverTimeMs,
            trim: {
              start: composer.state.videoTrim?.start ?? null,
              end: composer.state.videoTrim?.end ?? null,
            },
            coverTime: composer.state.videoCover?.time ?? null,
          },
        },
      });
      if (!nativeSessionBoundary.current(generation)) return;
      contentCreate.action.clear();
      setMediaPolicyIssue({ message: "", flaggedAssetIds: [] });

      window.dispatchEvent(new CustomEvent("rora:main-content-created", {
        detail: {
          content: response,
          authorUserId: Number(response?.author?.userId || 0) || null,
          createdAt: Date.now(),
        },
      }));

      // Saved, but nobody else sees it until it is checked (the publication
      // gate holds it; server S-next adds `review` to a held create): said
      // here, in place, never "published" (8B Main acceptance). Without
      // `review` (an older server) a create reads as published, as before.
      if (createResponseOutcome(response).outcome === EDIT_OUTCOME.HELD) {
        setHeldPost({ response, openProfile: Boolean(composer.state.openProfileAfterPublish) });
        return;
      }

      // The website keeps its toast; the app has none (owner). Either way the
      // panel says it in place, and offers Delete until Done (finishPublished
      // then does what used to happen here at once).
      if (!isNativeTrial()) toast.success("Content published to Main.");
      setPublishedPost({ response, openProfile: Boolean(composer.state.openProfileAfterPublish) });
    } catch (error) {
      if (!nativeSessionBoundary.current(generation)) return;
      const message = unusableFileError(error) ? unusableFileMessage(error.response.data.code) : error?.response?.data?.error
        || error?.response?.data?.message
        || "Failed to publish content.";
      const issue = parseMediaPolicyIssue(message, composer.state.mediaAssets);
      setMediaPolicyIssue(issue);
      toast.error(message);
    } finally {
      setPublishBusy(false);
    }
  }, [composer, contentCreate, mediaEdits, publishBusy]);

  const onAddFiles = useCallback((filesLike) => {
    setMediaPolicyIssue({ message: "", flaggedAssetIds: [] });
    const errors = composer.appendMediaFiles(filesLike);
    if (Array.isArray(errors) && errors.length > 0) {
      toast.error(errors[0]);
    }
  }, [composer]);

  const isStepEnabled = useCallback((index) => {
    const step = Number(index);
    if (!Number.isFinite(step)) return false;
    if (step < 0 || step > maxStepIndex) return false;
    if (step === 1 && composer.state.mediaAssets.length === 0) return false;
    return true;
  }, [composer.state.mediaAssets.length, maxStepIndex]);

  const handleStepSelect = useCallback((index) => {
    if (publishBusy || contentCreate.uploading) return;
    if (!isStepEnabled(index)) return;
    composer.setStepIndex(index);
  }, [composer, contentCreate.uploading, isStepEnabled, publishBusy]);

  if (!open) return null;

  let stepContent = null;
  if (composer.state.stepIndex === 0) {
    stepContent = (
      <ComposeStep
        contentType={composer.state.contentType}
        onContentType={composer.setContentType}
        tweetText={composer.state.tweetText}
        onTweetText={composer.setTweetText}
        caption={composer.state.caption}
        onCaption={composer.setCaption}
        mediaAssets={composer.state.mediaAssets}
        onAddFiles={onAddFiles}
        onRemoveAsset={composer.removeMediaAsset}
        flaggedAssetIds={mediaPolicyIssue.flaggedAssetIds}
        activeMediaIndex={composer.state.activeMediaIndex}
        onSelectMediaIndex={composer.setActiveMediaIndex}
      />
    );
  } else if (composer.state.stepIndex === 1) {
    stepContent = (
      <EditMediaStep
        contentType={composer.state.contentType}
        assets={composer.state.mediaAssets}
        activeIndex={composer.state.activeMediaIndex}
        onSelectIndex={composer.setActiveMediaIndex}
        edit={activeAsset?.kind === "image" ? mediaEdits.getEdit(activeAsset.id) : null}
        onUpdateEdit={mediaEdits.setEdit}
        onResetEdit={mediaEdits.resetEdit}
        onCopyEditToAll={mediaEdits.copyToMany}
        onAddOverlay={mediaEdits.addOverlay}
        onUpdateOverlay={mediaEdits.updateOverlay}
        onRemoveOverlay={mediaEdits.removeOverlay}
        videoCover={composer.state.videoCover}
        onVideoCover={composer.setVideoCover}
        videoTrim={composer.state.videoTrim}
        onVideoTrim={composer.setVideoTrim}
      />
    );
  } else {
    stepContent = (
      <PublishStep
        contentType={composer.state.contentType}
        tweetText={composer.state.tweetText}
        caption={composer.state.caption}
        mediaAssets={composer.state.mediaAssets}
        activeMediaIndex={composer.state.activeMediaIndex}
        onSelectMediaIndex={composer.setActiveMediaIndex}
        visibility={composer.state.visibility}
        onVisibility={composer.setVisibility}
        replyPermission={composer.state.replyPermission}
        onReplyPermission={composer.setReplyPermission}
        allowLikes={composer.state.allowLikes}
        onAllowLikes={composer.setAllowLikes}
        allowComments={composer.state.allowComments}
        onAllowComments={composer.setAllowComments}
        contentWarning={composer.state.contentWarning}
        onContentWarning={composer.setContentWarning}
        openProfileAfterPublish={composer.state.openProfileAfterPublish}
        onToggleOpenProfile={composer.setOpenProfileAfterPublish}
        uploadError={contentCreate.error}
        mediaPolicyError={mediaPolicyIssue.message}
      />
    );
  }

  return (
    <div
      className={`main-composer-overlay${mobileMode ? " is-mobile-sheet" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Create on Main"
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget || dirty) return;
        closeWithGuard();
      }}
    >
      <div ref={composerShellRef} className={`main-composer-shell${mobileMode ? " is-mobile-sheet" : ""}`} onMouseDown={(event) => event.stopPropagation()}>
        <ComposerProgressHeader
          stepIndex={composer.state.stepIndex}
          onClose={closeWithGuard}
          onStepSelect={handleStepSelect}
          isStepEnabled={isStepEnabled}
        />

        <div className="main-composer-body">
          {composer.recoveryNotice ? <p role="status">{composer.recoveryNotice}</p> : null}
          {composer.state.fileRefusal ? <div role="alert" className="rora-recovery">
            <p>{unusableFileMessage(composer.state.fileRefusal)}</p>
            <button type="button" disabled={publishBusy || contentCreate.uploading} onClick={() => {
              composer.dismissFileRefusal(); contentCreate.resetProgress();
            }}>Remove refused files</button>
          </div> : null}
          <RecoveryActions action={contentCreate.action} files={async () => {
            const fields = Object.fromEntries(contentCreate.action.pending?.snapshot?.fields || []);
            let edits = [];
            try { edits = JSON.parse(fields.blocks || '{}').edits || []; } catch { /* unknown edits fail the saved file fingerprint check */ }
            return Promise.all(composer.state.mediaAssets.map((asset, index) => edits[index]?.baked ? bakeImageFile(asset.file, edits[index].edit) : asset.file));
          }} onConfirmed={() => {
            const fields = Object.fromEntries(contentCreate.action.pending?.snapshot?.fields || []);
            if ((fields.textContent || '') === composer.state.tweetText.trim() && (fields.caption || '') === composer.state.caption.trim()) resetComposer();
          }} />
          {heldPost ? (
            <div className="main-empty-state" role="status" data-role="composer-create-review">
              <strong>{CREATE_IN_REVIEW}</strong>
              <p>{EDIT_IN_REVIEW_DETAIL}</p>
            </div>
          ) : publishedPost ? (
            <div className="main-empty-state" role="status" data-role="composer-create-published">
              <strong>Posted to Main</strong>
              <p>{PUBLISHED_AUDIENCE[String(publishedPost.response?.visibility || composer.state.visibility || "public")] || PUBLISHED_AUDIENCE.public}</p>
            </div>
          ) : stepContent}
        </div>

        {heldPost || publishedPost ? (
          <footer className="main-composer-footer">
            <div className="main-composer-footer-left">
              {createdPostDeletable ? (
                <button
                  type="button"
                  className="main-composer-nav-btn is-danger"
                  onClick={() => setDeleteTarget({ id: createdPost.id, postType: createdPost.postType })}
                  data-role="composer-created-delete"
                >
                  Delete post
                </button>
              ) : null}
            </div>
            <div className="main-composer-footer-right">
              {heldPost ? (
                <button type="button" ref={heldDoneRef} className="main-composer-nav-btn is-primary" onClick={finishHeld} data-role="composer-review-done">
                  Done
                </button>
              ) : (
                <button type="button" ref={publishedDoneRef} className="main-composer-nav-btn is-primary" onClick={finishPublished} data-role="composer-published-done">
                  Done
                </button>
              )}
            </div>
          </footer>
        ) : (
          <ComposerFooterNav
            canGoBack={composer.state.stepIndex > 0}
            canGoNext={!contentCreate.action.pending && (composer.state.stepIndex === maxStepIndex ? composer.validation.publish?.valid !== false : composer.canMoveNext)}
            isLastStep={composer.state.stepIndex === maxStepIndex}
            onBack={handleBack}
            onNext={handleNext}
            onPublish={handlePublish}
            publishing={publishBusy || contentCreate.uploading || Boolean(contentCreate.action.pending && !contentCreate.action.pending.fileRefusal)}
            validationMessage={currentValidation.valid ? "" : currentValidation.message}
          />
        )}
      </div>

      <UploadProgressModal
        open={publishBusy || contentCreate.uploading}
        progress={contentCreate.progress}
      />

      <MainPostDeleteConfirm
        open={Boolean(deleteTarget)}
        postId={deleteTarget?.id}
        postKind={deleteTarget?.postType === "tweet" ? "tweet" : "post"}
        mobileMode={mobileMode}
        onCancel={() => setDeleteTarget(null)}
        onDeleted={handleCreatedPostDeleted}
      />
    </div>
  );
}
