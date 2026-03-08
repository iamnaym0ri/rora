import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { COMPOSER_STEPS, CONTENT_TYPES, LIMITS, normalizeComposerType, normalizeHashtag } from "../lib/composerContracts.js";
import { normalizeIncomingAssets, revokeMediaAssets } from "../lib/mediaUtils.js";

const INITIAL_STATE = {
  stepIndex: 0,
  contentType: "",
  tweetText: "",
  caption: "",
  hashtags: [],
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
        ...INITIAL_STATE,
        contentType: normalizeComposerType(action.contentType),
        stepIndex: 1,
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

    case "setHashtags":
      return {
        ...state,
        hashtags: Array.isArray(action.value) ? action.value.slice(0, LIMITS.maxHashtags) : [],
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

function normalizeTags(tags = []) {
  return Array.from(new Set((Array.isArray(tags) ? tags : [])
    .map((tag) => normalizeHashtag(tag))
    .filter(Boolean)))
    .slice(0, LIMITS.maxHashtags);
}

function validationForState(state) {
  const contentType = normalizeComposerType(state.contentType);
  const mediaAssets = Array.isArray(state.mediaAssets) ? state.mediaAssets : [];
  const imageCount = mediaAssets.filter((asset) => asset.kind === "image").length;
  const videoCount = mediaAssets.filter((asset) => asset.kind === "video").length;

  const chooseValid = Boolean(contentType);
  let pickValid = true;
  let pickMessage = "";

  if (contentType === CONTENT_TYPES.TWEET) {
    const textOk = String(state.tweetText || "").trim().length > 0;
    if (!textOk) {
      pickValid = false;
      pickMessage = "Tweet text is required.";
    } else if (videoCount > 1 || (videoCount > 0 && imageCount > 0) || imageCount > LIMITS.tweetMaxImages) {
      pickValid = false;
      pickMessage = "Tweets support either one video OR up to 4 images.";
    }
  } else if (contentType === CONTENT_TYPES.POST) {
    if (imageCount < LIMITS.postMinImages) {
      pickValid = false;
      pickMessage = "Post mode requires at least one image.";
    } else if (imageCount > LIMITS.postMaxImages || videoCount > 0) {
      pickValid = false;
      pickMessage = "Post mode supports up to 10 images only.";
    }
  } else if (contentType === CONTENT_TYPES.VIDEO) {
    if (videoCount !== 1) {
      pickValid = false;
      pickMessage = "Video Post mode requires one video.";
    }
  }

  const detailsValid = contentType !== CONTENT_TYPES.TWEET || String(state.tweetText || "").trim().length > 0;

  return {
    choose: {
      valid: chooseValid,
      message: chooseValid ? "" : "Select a content type.",
    },
    pick: {
      valid: pickValid,
      message: pickMessage,
    },
    edit: {
      valid: true,
      message: "",
    },
    details: {
      valid: detailsValid,
      message: detailsValid ? "" : "Tweet text is required.",
    },
    settings: {
      valid: true,
      message: "",
    },
    review: {
      valid: pickValid && detailsValid,
      message: !pickValid ? pickMessage : (!detailsValid ? "Tweet text is required." : ""),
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
    revokeMediaAssets(state.mediaAssets);
    dispatch({ type: "setContentType", contentType });
  }, [state.mediaAssets]);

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

  const setHashtags = useCallback((value) => {
    dispatch({ type: "setHashtags", value: normalizeTags(value) });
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
    setHashtags,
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
