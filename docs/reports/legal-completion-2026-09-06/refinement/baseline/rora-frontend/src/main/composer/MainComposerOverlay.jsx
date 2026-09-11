import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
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

export default function MainComposerOverlay({
  open,
  onClose,
  onPublished,
  onNavigateProfile,
  mobileMode = false,
}) {
  const composer = useComposerState({ open });
  const mediaEdits = useMediaEdits();
  const contentCreate = useContentCreate();
  const [publishBusy, setPublishBusy] = useState(false);
  const [mediaPolicyIssue, setMediaPolicyIssue] = useState({ message: "", flaggedAssetIds: [] });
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

  useEffect(() => {
    if (!open) return undefined;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (publishBusy || contentCreate.uploading) return;
        if (dirty) {
          const confirmed = window.confirm("Discard this draft?");
          if (!confirmed) return;
        }
        composer.resetComposer();
        onClose?.();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [composer.resetComposer, contentCreate.uploading, dirty, onClose, open, publishBusy]);

  const closeWithGuard = useCallback(() => {
    if (publishBusy || contentCreate.uploading) return;
    if (dirty) {
      const confirmed = window.confirm("Discard this draft?");
      if (!confirmed) return;
    }
    composer.resetComposer();
    onClose?.();
  }, [composer, contentCreate.uploading, dirty, onClose, publishBusy]);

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
      setMediaPolicyIssue({ message: "", flaggedAssetIds: [] });

      window.dispatchEvent(new CustomEvent("rora:main-content-created", {
        detail: {
          content: response,
          authorUserId: Number(response?.author?.userId || 0) || null,
          createdAt: Date.now(),
        },
      }));

      toast.success("Content published to Main.");
      onPublished?.(response);

      if (composer.state.openProfileAfterPublish) {
        onNavigateProfile?.();
      }

      composer.resetComposer();
      onClose?.();
    } catch (error) {
      const message = error?.response?.data?.error
        || error?.response?.data?.message
        || "Failed to publish content.";
      const issue = parseMediaPolicyIssue(message, composer.state.mediaAssets);
      setMediaPolicyIssue(issue);
      toast.error(message);
    } finally {
      setPublishBusy(false);
    }
  }, [composer, contentCreate, mediaEdits, onClose, onNavigateProfile, onPublished, publishBusy]);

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
        if (event.target !== event.currentTarget) return;
        closeWithGuard();
      }}
    >
      <div className={`main-composer-shell${mobileMode ? " is-mobile-sheet" : ""}`} onMouseDown={(event) => event.stopPropagation()}>
        <ComposerProgressHeader
          stepIndex={composer.state.stepIndex}
          onClose={closeWithGuard}
          onStepSelect={handleStepSelect}
          isStepEnabled={isStepEnabled}
        />

        <div className="main-composer-body">
          {stepContent}
        </div>

        <ComposerFooterNav
          canGoBack={composer.state.stepIndex > 0}
          canGoNext={composer.state.stepIndex === maxStepIndex ? composer.validation.publish?.valid !== false : composer.canMoveNext}
          isLastStep={composer.state.stepIndex === maxStepIndex}
          onBack={handleBack}
          onNext={handleNext}
          onPublish={handlePublish}
          publishing={publishBusy || contentCreate.uploading}
          validationMessage={currentValidation.valid ? "" : currentValidation.message}
        />
      </div>

      <UploadProgressModal
        open={publishBusy || contentCreate.uploading}
        progress={contentCreate.progress}
      />
    </div>
  );
}
