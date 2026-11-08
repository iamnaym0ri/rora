// An explicit native Showcase caller owns its local error/recovery surface.
// Main and unrelated Verse callers retain the established global notice.
const SHOWCASE_PATH = /^\/verses\/(?:[1-9]\d*\/(?:admin\/config|showcase\/(?:runtime|works(?:\/[1-9]\d*(?:\/(?:feature|view))?)?|media(?:\/[^/]+)?|share))|showcase\/public\/[^/]+\/(?:wall|works\/[1-9]\d*))$/;
export function ownsShowcaseOutcome(config, path) {
  return (config?.roraLocalShowcaseOutcome === true && SHOWCASE_PATH.test(path))
    || (config?.roraLocalShowcaseOutcome === true && String(config.method || 'get').toLowerCase() === 'get'
      && /^\/verses\/[1-9]\d*\/showcase\/media\/uploads\/[A-Za-z0-9_-]{8,64}$/.test(path))
    || (config?.roraLocalShowcaseReceipt === true && /^\/rora\/main\/actions\/main_post\/[0-9a-f-]{36}$/i.test(path));
}

// The legacy Verse image editor renders its read/upload outcome in place.
// Main media uploads and other callers retain their existing notice handling.
export function ownsVerseDesignOutcome(config, path) {
  return config?.roraLocalVerseDesign === true
    && ['get', 'post'].includes(String(config.method || 'get').toLowerCase())
    && /^\/verses\/[1-9]\d*\/design\/visuals$/.test(path);
}

// A submitted image post has a persistent error island above the router.
// Its own recovery is status-first; the generic toast/dialog must not duplicate
// that outcome or offer a second, unrelated retry.
export function ownsVersePostingOutcome(config, path) {
  return config?.roraLocalPostOutcome === true
    && String(config.method || 'get').toLowerCase() === 'post'
    && path === '/verses/aesthetic/posts/create';
}
