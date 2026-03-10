import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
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
  mediaAssets: [],
  activeMediaIndex: 0,
  videoTrim: { start: "", end: "" },
  videoCover: null,
  openProfileAfterPublish: true,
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

    case "setMediaAssets": {
      const assets = Array.isArray(action.assets) ? action.assets : [];
      return {
        ...state,
        mediaAssets: assets,
        activeMediaIndex: clampIndex(state.activeMediaIndex, Math.max(0, assets.length - 1)),
      };
    }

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

export default function useComposerState({ open }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const latestAssetsRef = useRef([]);

  useEffect(() => {
    if (!open) return;
    revokeMediaAssets(latestAssetsRef.current);
    dispatch({ type: "reset" });
  }, [open]);

  const validation = useMemo(() => validationForState(state), [state]);

  const currentStepKey = COMPOSER_STEPS[state.stepIndex]?.key || COMPOSER_STEPS[0].key;
  const canMoveNext = validation[currentStepKey]?.valid !== false;

  const setContentType = useCallback((contentType) => {
    dispatch({ type: "setContentType", contentType });
  }, []);

  const setStepIndex = useCallback((stepIndex) => {
    dispatch({ type: "setStep", stepIndex });
  }, []);

  const goNext = useCallback(() => {
    dispatch({ type: "setStep", stepIndex: state.stepIndex + 1 });
  }, [state.stepIndex]);

  const goBack = useCallback(() => {
    dispatch({ type: "setStep", stepIndex: state.stepIndex - 1 });
  }, [state.stepIndex]);

  const setTweetText = useCallback((value) => {
    dispatch({ type: "setTweetText", value });
  }, []);

  const setCaption = useCallback((value) => {
    dispatch({ type: "setCaption", value });
  }, []);

  const appendMediaFiles = useCallback((files) => {
    const { nextAssets, errors } = normalizeIncomingAssets(state.contentType, state.mediaAssets, files);
    dispatch({ type: "setMediaAssets", assets: nextAssets });
    return errors;
  }, [state.contentType, state.mediaAssets]);

  const removeMediaAsset = useCallback((assetId) => {
    const previous = state.mediaAssets;
    const index = previous.findIndex((asset) => asset.id === assetId);
    if (index < 0) return;

    const removed = previous[index];
    const nextAssets = previous.filter((asset) => asset.id !== assetId);
    revokeMediaAssets([removed]);
    dispatch({ type: "setMediaAssets", assets: nextAssets });
  }, [state.mediaAssets]);

  const clearMediaAssets = useCallback(() => {
    revokeMediaAssets(state.mediaAssets);
    dispatch({ type: "setMediaAssets", assets: [] });
  }, [state.mediaAssets]);

  const setActiveMediaIndex = useCallback((index) => {
    dispatch({ type: "setActiveMediaIndex", index });
  }, []);

  const setVisibility = useCallback((value) => {
    dispatch({ type: "setVisibility", value });
  }, []);

  const setReplyPermission = useCallback((value) => {
    dispatch({ type: "setReplyPermission", value });
  }, []);

  const setAllowLikes = useCallback((value) => {
    dispatch({ type: "setAllowLikes", value });
  }, []);

  const setAllowComments = useCallback((value) => {
    dispatch({ type: "setAllowComments", value });
  }, []);

  const setVideoTrim = useCallback((value) => {
    dispatch({ type: "setVideoTrim", value });
  }, []);

  const setVideoCover = useCallback((value) => {
    dispatch({ type: "setVideoCover", value });
  }, []);

  const setOpenProfileAfterPublish = useCallback((value) => {
    dispatch({ type: "setOpenProfileAfterPublish", value });
  }, []);

  const resetComposer = useCallback(() => {
    revokeMediaAssets(state.mediaAssets);
    dispatch({ type: "reset" });
  }, [state.mediaAssets]);

  useEffect(() => {
    latestAssetsRef.current = state.mediaAssets;
  }, [state.mediaAssets]);

  useEffect(() => () => {
    revokeMediaAssets(latestAssetsRef.current);
  }, []);

  return {
    state,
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
    setActiveMediaIndex,
    setVisibility,
    setReplyPermission,
    setAllowLikes,
    setAllowComments,
    setVideoTrim,
    setVideoCover,
    setOpenProfileAfterPublish,
    resetComposer,
  };
}
