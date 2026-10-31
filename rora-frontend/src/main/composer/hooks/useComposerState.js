import { useDurableDraft } from '../../../platform/useDurableDraft.js';
import { unusableFileMessage } from '../../../platform/mediaRefusal.js';
import { useCallback, useEffect, useMemo, useRef } from "react";
import { COMPOSER_STEPS, CONTENT_TYPES, LIMITS, normalizeComposerType } from "../lib/composerContracts.js";
import { normalizeIncomingAssets, revokeMediaAssets } from "../lib/mediaUtils.js";

const INITIAL_STATE = {
  stepIndex: 0,
  contentType: CONTENT_TYPES.TWEET,
  tweetText: "",
  caption: "",
  visibility: "public",
  replyPermission: "everyone",
  allowLikes: true,
  allowComments: true,
  contentWarning: false,
  mediaAssets: [],
  activeMediaIndex: 0,
  videoTrim: { start: "", end: "" },
  videoCover: null,
  openProfileAfterPublish: true,
  fileRefusal: '',
  refusedOperationId: '',
};

function clampIndex(index, max) {
  const next = Number(index);
  if (!Number.isFinite(next)) return 0;
  return Math.max(0, Math.min(next, max));
}

function reducer(state, action) {
  switch (action.type) {
    case "reset":
      return INITIAL_STATE;

    case "setContentType":
      return {
        ...state,
        contentType: normalizeComposerType(action.contentType),
      };

    case "setStep":
      return {
        ...state,
        stepIndex: clampIndex(action.stepIndex, COMPOSER_STEPS.length - 1),
      };

    case "setTweetText":
      return {
        ...state,
        tweetText: String(action.value || "").slice(0, LIMITS.tweetMaxChars * 2),
      };

    case "setCaption":
      return {
        ...state,
        caption: String(action.value || ""),
      };

    case "setVisibility":
      return {
        ...state,
        visibility: String(action.value || "public").toLowerCase() || "public",
      };

    case "setReplyPermission":
      return {
        ...state,
        replyPermission: String(action.value || "everyone") || "everyone",
      };

    case "setAllowLikes":
      return {
        ...state,
        allowLikes: !!action.value,
      };

    case "setAllowComments":
      return {
        ...state,
        allowComments: !!action.value,
      };

    case "setContentWarning":
      return {
        ...state,
        contentWarning: !!action.value,
      };

    case "setMediaAssets": {
      const assets = Array.isArray(action.assets) ? action.assets : [];
      return {
        ...state,
        mediaAssets: assets,
        missingFiles: [],
        activeMediaIndex: clampIndex(state.activeMediaIndex, Math.max(0, assets.length - 1)),
      };
    }

    case "refuseMedia": {
      if (state.refusedOperationId === action.operationId) return state;
      const removed = state.mediaAssets.filter(asset => action.assetIds.includes(asset.id));
      revokeMediaAssets(removed);
      return { ...state, fileRefusal: action.code, refusedOperationId: action.operationId,
        mediaAssets: state.mediaAssets.filter(asset => !action.assetIds.includes(asset.id)), missingFiles: [],
        videoCover: null, activeMediaIndex: 0 };
    }
    case "dismissFileRefusal":
      return { ...state, fileRefusal: '' };

    case "setActiveMediaIndex":
      return {
        ...state,
        activeMediaIndex: clampIndex(action.index, Math.max(0, state.mediaAssets.length - 1)),
      };

    case "setVideoTrim":
      return {
        ...state,
        videoTrim: {
          start: String(action.value?.start ?? state.videoTrim.start),
          end: String(action.value?.end ?? state.videoTrim.end),
        },
      };

    case "setVideoCover":
      return {
        ...state,
        videoCover: action.value || null,
      };

    case "setOpenProfileAfterPublish":
      return {
        ...state,
        openProfileAfterPublish: !!action.value,
      };

    default:
      return state;
  }
}

function validationForState(state) {
  if (state.fileRefusal) {
    const refused = { valid: false, message: unusableFileMessage(state.fileRefusal) };
    return { compose: refused, edit: refused, publish: refused };
  }
  const contentType = normalizeComposerType(state.contentType);
  const mediaAssets = Array.isArray(state.mediaAssets) ? state.mediaAssets : [];
  const hasMedia = mediaAssets.length > 0;
  const hasTweetText = String(state.tweetText || "").trim().length > 0;

  let composeValid = true;
  let composeMessage = "";
  if (contentType === CONTENT_TYPES.TWEET) {
    if (!hasTweetText) {
      composeValid = false;
      composeMessage = "Tweet text is required.";
    }
  } else if (contentType === CONTENT_TYPES.POST) {
    if (mediaAssets.length < LIMITS.postMinMedia) {
      composeValid = false;
      composeMessage = "Post mode requires at least one media file.";
    }
  }

  return {
    compose: {
      valid: composeValid,
      message: composeMessage,
    },
    edit: {
      valid: true,
      message: "",
    },
    publish: {
      valid: composeValid && (contentType !== CONTENT_TYPES.POST || hasMedia),
      message: composeValid ? "" : composeMessage,
    },
  };
}

function encodeDraft(value) {
  return { ...value, mediaAssets: [], videoCover: null,
    missingFiles: value.mediaAssets.length ? value.mediaAssets.map(asset => ({ name: asset.name, size: asset.file?.size })) : value.missingFiles || [] };
}
export default function useComposerState({ open }) {
  const [state, setState, recovery] = useDurableDraft('main-composer:1', INITIAL_STATE, { encode: encodeDraft });
  const dispatch = useCallback(action => setState(previous => reducer(previous, action)), [setState]);
  const discardSavedDraft = recovery.discard;
  const latestAssetsRef = useRef([]);

  useEffect(() => {
    if (!open) return;
    revokeMediaAssets(latestAssetsRef.current);
  }, [open]);

  const validation = useMemo(() => validationForState(state), [state]);

  const currentStepKey = COMPOSER_STEPS[state.stepIndex]?.key || COMPOSER_STEPS[0].key;
  const canMoveNext = validation[currentStepKey]?.valid !== false;

  const setContentType = useCallback((contentType) => {
    dispatch({ type: "setContentType", contentType });
  }, [dispatch]);

  const setStepIndex = useCallback((stepIndex) => {
    dispatch({ type: "setStep", stepIndex });
  }, [dispatch]);

  const goNext = useCallback(() => {
    dispatch({ type: "setStep", stepIndex: state.stepIndex + 1 });
  }, [dispatch, state.stepIndex]);

  const goBack = useCallback(() => {
    dispatch({ type: "setStep", stepIndex: state.stepIndex - 1 });
  }, [dispatch, state.stepIndex]);

  const setTweetText = useCallback((value) => {
    dispatch({ type: "setTweetText", value });
  }, [dispatch]);

  const setCaption = useCallback((value) => {
    dispatch({ type: "setCaption", value });
  }, [dispatch]);

  const appendMediaFiles = useCallback((files) => {
    const { nextAssets, errors } = normalizeIncomingAssets(state.contentType, state.mediaAssets, files);
    dispatch({ type: "setMediaAssets", assets: nextAssets });
    return errors;
  }, [dispatch, state.contentType, state.mediaAssets]);

  const removeMediaAsset = useCallback((assetId) => {
    const previous = state.mediaAssets;
    const index = previous.findIndex((asset) => asset.id === assetId);
    if (index < 0) return;

    const removed = previous[index];
    const nextAssets = previous.filter((asset) => asset.id !== assetId);
    revokeMediaAssets([removed]);
    dispatch({ type: "setMediaAssets", assets: nextAssets });
  }, [dispatch, state.mediaAssets]);

  const clearMediaAssets = useCallback(() => {
    revokeMediaAssets(state.mediaAssets);
    dispatch({ type: "setMediaAssets", assets: [] });
  }, [dispatch, state.mediaAssets]);

  const refuseMedia = useCallback((code, operationId, assetIds) => {
    dispatch({ type: 'refuseMedia', code, operationId, assetIds });
  }, [dispatch]);
  const dismissFileRefusal = useCallback(() => dispatch({ type: 'dismissFileRefusal' }), [dispatch]);

  const setActiveMediaIndex = useCallback((index) => {
    dispatch({ type: "setActiveMediaIndex", index });
  }, [dispatch]);

  const setVisibility = useCallback((value) => {
    dispatch({ type: "setVisibility", value });
  }, [dispatch]);

  const setReplyPermission = useCallback((value) => {
    dispatch({ type: "setReplyPermission", value });
  }, [dispatch]);

  const setAllowLikes = useCallback((value) => {
    dispatch({ type: "setAllowLikes", value });
  }, [dispatch]);

  const setContentWarning = useCallback((value) => {
    dispatch({ type: "setContentWarning", value });
  }, [dispatch]);

  const setAllowComments = useCallback((value) => {
    dispatch({ type: "setAllowComments", value });
  }, [dispatch]);

  const setVideoTrim = useCallback((value) => {
    dispatch({ type: "setVideoTrim", value });
  }, [dispatch]);

  const setVideoCover = useCallback((value) => {
    dispatch({ type: "setVideoCover", value });
  }, [dispatch]);

  const setOpenProfileAfterPublish = useCallback((value) => {
    dispatch({ type: "setOpenProfileAfterPublish", value });
  }, [dispatch]);

  const resetComposer = useCallback(() => {
    revokeMediaAssets(state.mediaAssets);
    discardSavedDraft();
  }, [state.mediaAssets, discardSavedDraft]);

  useEffect(() => {
    latestAssetsRef.current = state.mediaAssets;
  }, [state.mediaAssets]);

  useEffect(() => () => {
    revokeMediaAssets(latestAssetsRef.current);
  }, []);

  return {
    state,
    recoveryNotice: recovery.notice || (state.missingFiles?.length ? "Reselect your media files before publishing. Your text and settings were restored." : ""),
    validation,
    currentStepKey,
    canMoveNext,
    setContentType,
    setStepIndex,
    goNext,
    goBack,
    setTweetText,
    setCaption,
    appendMediaFiles,
    removeMediaAsset,
    clearMediaAssets,
    refuseMedia,
    dismissFileRefusal,
    setActiveMediaIndex,
    setVisibility,
    setReplyPermission,
    setAllowLikes,
    setAllowComments,
    setContentWarning,
    setVideoTrim,
    setVideoCover,
    setOpenProfileAfterPublish,
    resetComposer,
  };
}
