// KNOWN-MATCH FENCE — pipeline L1 / D2-L5 (review R3-A, iMac #1517; PS-SAFE-API-912 / PS-SAFE-API-906)
// ============================================================================
// A clearance (CS-6 item 3) or a forward's source clearance (CS-6 item 4) may be reused ONLY when every match Rora
// already knows of is visible to admission. The database answers for a match that is recorded and indexed, and for
// any match held in its fallback (known_content_prior_match_v1 reads the evidence, the matched-part index and the
// fallback's operations; matchHandling.js holds every match that is not both recorded and indexed in that fallback).
// This fence answers for everything the database cannot answer for yet:
//
//   * in process: the server's sha256 of every NON-TEST match this process has seen (the whole upload and every
//     part a matcher matched), added by the admission stage the moment the matcher answers, BEFORE match handling
//     starts, so a concurrent or later upload of the same bytes in this process is a known match at once;
//   * durable: before any clearance is reused, the outstanding match records (the evidence bucket's pending folder
//     and the local spool, which matchHandling.js writes before any database step and removes only once the match is
//     recorded and indexed) are read and their non-test digests join the fence. A record whose match is a vendor
//     test never counts. If the records cannot all be read, the caller reuses nothing: the upload is scanned.
//
// The fence only ever adds a digest of bytes a matcher matched; it stores no bytes, names, accounts or addresses,
// never logs a digest, and never removes one (it is bounded: once full, nothing is reused in this process).
import fs from "node:fs/promises";
import path from "node:path";
import { EVIDENCE_BUCKET, PENDING_PREFIX, RECORD_SUFFIX, spoolDirectory } from "./matchHandling.js";

const DIGEST = /^[a-f0-9]{64}$/;
/** The most digests one process holds; past it the fence is saturated and no clearance is reused. */
export const FENCE_MAX_DIGESTS = 20_000;
/** The most outstanding durable records read per refresh; more than this means "cannot confirm": nothing is reused. */
export const FENCE_MAX_RECORDS = 100;

/** The non-test digests a stored match operation names: the whole upload and every matched part. */
export function digestsOfMatchRecord(record) {
  const operation = record?.operation;
  if (!operation || typeof operation !== "object") return null;
  if (record?.vendorTest === true || operation?.p_match?.vendorTest === true) return [];
  const evidence = operation.p_evidence || {};
  const parts = Array.isArray(evidence.matchedSha256s) ? evidence.matchedSha256s : [];
  return [evidence.contentSha256, ...parts].map(String).filter((d) => DIGEST.test(d));
}

async function bytesOf(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data && typeof data.arrayBuffer === "function") return Buffer.from(await data.arrayBuffer());
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return Buffer.from(data.buffer || data);
  return null;
}

export function createMatchFence({ db, env = process.env, spoolDir = null, maxDigests = FENCE_MAX_DIGESTS } = {}) {
  const digests = new Set();
  const readRecords = new Set(); // record names already read (records are write-once)
  let saturated = false;

  function add(list) {
    for (const value of Array.isArray(list) ? list : []) {
      const digest = String(value || "");
      if (!DIGEST.test(digest) || digests.has(digest)) continue;
      if (digests.size >= maxDigests) { saturated = true; return; }
      digests.add(digest);
    }
  }

  const has = (digest) => digests.has(String(digest || ""));

  async function readBucketRecords() {
    const bucket = db?.storage?.from?.(EVIDENCE_BUCKET);
    if (!bucket || typeof bucket.list !== "function" || typeof bucket.download !== "function") return false;
    const listing = await bucket.list(PENDING_PREFIX, { limit: FENCE_MAX_RECORDS, sortBy: { column: "name", order: "asc" } });
    if (listing?.error || !Array.isArray(listing?.data)) return false;
    if (listing.data.length >= FENCE_MAX_RECORDS) return false;
    for (const entry of listing.data) {
      const name = String(entry?.name || "");
      if (!name.endsWith(RECORD_SUFFIX) || readRecords.has(`bucket:${name}`)) continue;
      const read = await bucket.download(`${PENDING_PREFIX}/${name}`);
      const raw = read?.error ? null : await bytesOf(read?.data);
      if (!raw) return false;
      const found = digestsOfMatchRecord(JSON.parse(raw.toString("utf8")));
      if (!found) return false;
      add(found);
      readRecords.add(`bucket:${name}`);
    }
    return true;
  }

  async function readSpoolRecords() {
    const dir = spoolDir || spoolDirectory(env);
    let names;
    try { names = await fs.readdir(dir); } catch (error) { return error?.code === "ENOENT"; }
    const records = names.filter((n) => n.endsWith(RECORD_SUFFIX));
    if (records.length > FENCE_MAX_RECORDS) return false;
    for (const name of records) {
      if (readRecords.has(`spool:${name}`)) continue;
      const found = digestsOfMatchRecord(JSON.parse((await fs.readFile(path.join(dir, name))).toString("utf8")));
      if (!found) return false;
      add(found);
      readRecords.add(`spool:${name}`);
    }
    return true;
  }

  /**
   * Read every outstanding durable match record into the fence. True only when all of them were read (an empty
   * folder and an absent spool are both "none outstanding") and the fence is not saturated; false means the caller
   * must not reuse any clearance.
   */
  async function refresh() {
    try {
      const bucketOk = await readBucketRecords();
      const spoolOk = bucketOk && (await readSpoolRecords());
      return bucketOk && spoolOk && !saturated;
    } catch {
      return false;
    }
  }

  return Object.freeze({ add, has, refresh, get saturated() { return saturated; }, get size() { return digests.size; } });
}
