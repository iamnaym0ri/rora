export function buildVersePreviewPath(slug) {
  const cleanSlug = String(slug || "").trim();
  if (!cleanSlug) return "/main/verses";
  return `/main/${encodeURIComponent(cleanSlug)}/preview`;
}

export function resolveVersePreviewReturn(locationState = null) {
  const origin = locationState?.versePreviewOrigin;
  const originPath = String(origin?.path || "").trim();
  const isProfileOrigin = origin?.kind === "profile"
    && /^\/profile\/[^/?#]+(?:[?#].*)?$/i.test(originPath);

  if (isProfileOrigin) {
    return {
      to: originPath,
      replace: true,
      state: {
        profilePreviewReturn: {
          token: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          verseId: String(origin?.verseId || "").trim(),
          scrollTop: origin?.scrollTop != null && Number.isFinite(Number(origin.scrollTop))
            ? Number(origin.scrollTop)
            : null,
          cardOffset: origin?.cardOffset != null && Number.isFinite(Number(origin.cardOffset))
            ? Number(origin.cardOffset)
            : null,
        },
      },
    };
  }

  const isSafeInAppOrigin = /^\/(?:main|profile|verse)(?:[/?#]|$)/i.test(originPath)
    && !/^\/main\/[^/?#]+\/preview(?:[/?#]|$)/i.test(originPath);
  if (isSafeInAppOrigin) {
    return {
      to: originPath,
      replace: true,
      state: origin?.state && typeof origin.state === "object" ? origin.state : null,
    };
  }

  return {
    to: "/main/verses",
    replace: false,
    state: { openVerseLibrary: true },
  };
}
