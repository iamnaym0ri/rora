// SELF-VERSE MEDIA FEATURES — Phase 4B Embedding Adapter
//
// The ONLY bridge between the generic self-verse media-feature layer and the
// existing Python embed worker (embed-worker/rora_embed_worker.py). It calls
// the worker's stateless endpoints:
//
//     POST /embed/text   { text }  → { embedding: number[512] }
//     POST /embed/image  { url }   → { embedding: number[512] }
//
// and NOTHING else. The worker's legacy /process queue loop (which claims
// verse_embedding_jobs / verse_seed_embedding_jobs and writes the legacy
// Aesthetic Verse tables) is deliberately never called from here — Phase 4B
// is backend-adapter-first (docs/parking3.md): shared embedding factory, two
// separate storage worlds.
//
// Same env conventions as verseService's embedTextViaWorker:
//   EMBED_WORKER_URL / RORA_EMBED_WORKER_URL   worker base url
//   EMBED_WORKER_TOKEN                          optional bearer token
//
// Contract:
//   * every response is dimension-validated (exactly SELF_VERSE_EMBEDDING_DIM
//     finite numbers) — an incompatible vector is REJECTED, never stored;
//   * failures are structured ({ ok:false, code }) so the feature service can
//     record honest failed/skipped rows;
//   * `fetchImpl` is injectable so contract tests mock the worker without a
//     network.

import { logger } from "../../shared/logger.js";

const EMBED_WORKER_URL = process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL || "";
// The token is read under several names on purpose. The worker itself accepts
// AUTH_TOKEN or EMBED_WORKER_TOKEN (rora_embed_worker.py:79), the URL above
// already accepts two names, and deployments in this project supply EMBED_TOKEN.
// Reading only one of them meant the Authorization header was omitted entirely
// and every embed call returned 401 "Missing Authorization header" — a silent
// auth failure that presents as a queue that will not drain.
const EMBED_WORKER_TOKEN =
  process.env.EMBED_WORKER_TOKEN
  || process.env.EMBED_TOKEN
  || process.env.AUTH_TOKEN
  || "";

// Worker model identity (embed-worker/rora_embed_worker.py `emb_model` format:
// f"{EMBED_MODEL}/{EMBED_PRETRAINED}"). Stored on every feature row and used
// as a mandatory KNN filter so mixed-model similarity is impossible.
export const SELF_VERSE_EMBEDDING_MODEL =
  process.env.SELF_VERSE_EMBED_MODEL || "ViT-B-32/laion2b_s34b_b79k";
export const SELF_VERSE_EMBEDDING_DIM = 512;
export const SELF_VERSE_EMBEDDING_VERSION = String(process.env.EMB_VERSION || "1");

export const SELF_VERSE_EMBED_ERROR_CODES = Object.freeze({
  UNCONFIGURED: "worker_unconfigured",
  EMPTY_INPUT: "empty_input",
  TIMEOUT: "worker_timeout",
  WORKER_ERROR: "worker_error",
  BAD_RESPONSE: "bad_response",
  BAD_DIMENSION: "bad_dimension",
});

export function isSelfVerseEmbeddingWorkerConfigured() {
  return !!EMBED_WORKER_URL;
}

/** Exactly DIM finite numbers, else null. Rejects rather than truncates. */
export function validateSelfVerseEmbedding(raw, dim = SELF_VERSE_EMBEDDING_DIM) {
  if (!Array.isArray(raw) || raw.length !== dim) return null;
  const out = new Array(dim);
  for (let i = 0; i < dim; i += 1) {
    const n = Number(raw[i]);
    if (!Number.isFinite(n)) return null;
    out[i] = n;
  }
  return out;
}

async function callWorker(path, body, { timeoutMs, fetchImpl }) {
  const doFetch = fetchImpl || fetch;
  const url = EMBED_WORKER_URL.replace(/\/$/, "") + path;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const resp = await doFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(EMBED_WORKER_TOKEN ? { Authorization: `Bearer ${EMBED_WORKER_TOKEN}` } : {}),
      },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      logger.warn(
        { status: resp.status, body: String(text).slice(0, 200), context: "selfVerseEmbeddingAdapter" },
        "Embed worker returned non-OK status"
      );
      return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.WORKER_ERROR };
    }
    const data = await resp.json().catch(() => null);
    const embedding = validateSelfVerseEmbedding(data?.embedding);
    if (!embedding) {
      logger.warn(
        { dim: Array.isArray(data?.embedding) ? data.embedding.length : null, context: "selfVerseEmbeddingAdapter" },
        "Embed worker response failed dimension/shape validation — rejected"
      );
      return {
        ok: false,
        code: Array.isArray(data?.embedding)
          ? SELF_VERSE_EMBED_ERROR_CODES.BAD_DIMENSION
          : SELF_VERSE_EMBED_ERROR_CODES.BAD_RESPONSE,
      };
    }
    return {
      ok: true,
      embedding,
      model: SELF_VERSE_EMBEDDING_MODEL,
      dim: SELF_VERSE_EMBEDDING_DIM,
      version: SELF_VERSE_EMBEDDING_VERSION,
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      logger.warn({ timeoutMs, context: "selfVerseEmbeddingAdapter" }, "Embed worker request timed out");
      return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.TIMEOUT };
    }
    logger.warn({ err, context: "selfVerseEmbeddingAdapter" }, "Embed worker request failed");
    return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.WORKER_ERROR };
  } finally {
    clearTimeout(t);
  }
}

/**
 * Embed caption/title/tag text through the worker's /embed/text.
 * @returns {{ok:true, embedding:number[], model:string, dim:number, version:string} | {ok:false, code:string}}
 */
export async function embedSelfVerseText(text, { timeoutMs = 8000, fetchImpl = null } = {}) {
  const q = String(text || "").trim();
  if (!q) return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.EMPTY_INPUT };
  if (!EMBED_WORKER_URL && !fetchImpl) return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.UNCONFIGURED };
  return callWorker("/embed/text", { text: q }, { timeoutMs, fetchImpl });
}

/**
 * Embed one image URL through the worker's /embed/image. The caller decides
 * WHICH url is honest to embed (actual image media, or a video's real
 * thumbnail image) — this adapter never invents visual inputs.
 */
export async function embedSelfVerseImage(url, { timeoutMs = 12000, fetchImpl = null } = {}) {
  const u = String(url || "").trim();
  if (!u) return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.EMPTY_INPUT };
  if (!EMBED_WORKER_URL && !fetchImpl) return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.UNCONFIGURED };
  return callWorker("/embed/image", { url: u }, { timeoutMs, fetchImpl });
}

/**
 * Embed several image URLs and average into one L2-normalized vector — the
 * same math the worker's legacy post path uses (mean of normalized image
 * embeddings, re-normalized). Partial fetch failures are tolerated as long as
 * at least one image embeds; total failure returns the last failure code.
 */
export async function embedSelfVerseImages(urls, opts = {}) {
  const list = (Array.isArray(urls) ? urls : []).map((u) => String(u || "").trim()).filter(Boolean);
  if (list.length === 0) return { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.EMPTY_INPUT };
  const vectors = [];
  let lastFailure = null;
  for (const url of list) {
    const res = await embedSelfVerseImage(url, opts);
    if (res.ok) vectors.push(res.embedding);
    else lastFailure = res;
  }
  if (vectors.length === 0) {
    return lastFailure || { ok: false, code: SELF_VERSE_EMBED_ERROR_CODES.WORKER_ERROR };
  }
  const dim = SELF_VERSE_EMBEDDING_DIM;
  const mean = new Array(dim).fill(0);
  for (const v of vectors) for (let i = 0; i < dim; i += 1) mean[i] += v[i];
  for (let i = 0; i < dim; i += 1) mean[i] /= vectors.length;
  let norm = 0;
  for (let i = 0; i < dim; i += 1) norm += mean[i] * mean[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dim; i += 1) mean[i] /= norm;
  return {
    ok: true,
    embedding: mean,
    model: SELF_VERSE_EMBEDDING_MODEL,
    dim,
    version: SELF_VERSE_EMBEDDING_VERSION,
    imagesEmbedded: vectors.length,
  };
}
