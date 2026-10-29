// PS-DEL-API-008: the deletion review's client half. Plain JS so the backend's
// tests can import it and prove the digest the step-up binds is built from the
// same text on both sides (backend: accountDeletionReviewService.js).

export const DELETION_REVIEW_DECISIONS = Object.freeze({ REMOVE: "remove", RETAIN_CLEARED: "retain_cleared" });
export const COPY_REVIEW_OUTCOMES = Object.freeze({ CLEARED: "copies_cleared", OUTSTANDING: "copies_outstanding" });
export const MAX_REVIEWS_PER_SUBMIT = 500;

export function reviewsDigestInput(reviews) {
  return reviews
    .map((r) => [r.kind, r.key, r.hash, r.decision].join("\t"))
    .sort()
    .join("\n");
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function reviewsDigest(reviews) {
  return sha256Hex(reviewsDigestInput(reviews));
}

export function reasonDigest(reason) {
  return sha256Hex(String(reason ?? "").trim());
}

// What the gate still needs, grouped so 365 audience days read as one line.
export function summarizeRecords(items = []) {
  const groups = {};
  for (const item of items) {
    const group = (groups[item.kind] ||= { kind: item.kind, total: 0, pending: 0 });
    group.total += 1;
    if (item.verdict === "review_required" || item.verdict === "erasure_or_hold_required") group.pending += 1;
  }
  return Object.values(groups).sort((a, b) => a.kind.localeCompare(b.kind));
}

export function pendingItems(items = [], kind = null) {
  return items.filter((item) => (kind ? item.kind === kind : true)
    && (item.verdict === "review_required" || item.verdict === "erasure_or_hold_required"));
}

export function decisionsFor(items, decision) {
  return items.map((item) => ({ kind: item.kind, key: item.key, hash: item.hash, decision }));
}
