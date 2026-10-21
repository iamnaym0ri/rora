// An explicit native Showcase caller owns its local error/recovery surface.
// Main and unrelated Verse callers retain the established global notice.
const SHOWCASE_PATH = /^\/verses\/(?:[1-9]\d*\/(?:admin\/config|showcase\/(?:runtime|works(?:\/[1-9]\d*(?:\/(?:feature|view))?)?|media(?:\/[^/]+)?|share))|showcase\/public\/[^/]+\/(?:wall|works\/[1-9]\d*))$/;
export function ownsShowcaseOutcome(config, path) {
  return config?.roraLocalShowcaseOutcome === true && SHOWCASE_PATH.test(path);
}
