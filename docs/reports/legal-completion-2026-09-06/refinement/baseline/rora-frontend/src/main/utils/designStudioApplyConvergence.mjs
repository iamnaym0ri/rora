// Design Studio post-Apply convergence.
//
// The server response is the commit authority. Once it reports an accepted
// mutation (or an idempotent replay of that mutation), the current Verse must
// bootstrap again so every recipe renderer reads the canonical Config Core
// revision. A document reload is deliberately used instead of recipe-specific
// state surgery: it preserves the current path/query/hash and works for every
// Verse recipe through the same host boundary.

const SUCCESS_STATUSES = new Set(["accepted", "replayed"]);

export function isAuthoritativeDesignStudioApply(result) {
  return SUCCESS_STATUSES.has(result?.status)
    || result?.replayed === true;
}

export function createDesignStudioApplyConvergence({ close, refresh }) {
  if (typeof close !== "function" || typeof refresh !== "function") {
    throw new TypeError("Design Studio Apply convergence requires close and refresh callbacks.");
  }

  let consumed = false;
  return Object.freeze({
    handle(result) {
      if (consumed || !isAuthoritativeDesignStudioApply(result)) return false;
      consumed = true;
      close();
      refresh();
      return true;
    },
    consumed() {
      return consumed;
    },
  });
}
