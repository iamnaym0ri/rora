# rora_embed_worker.py
# Option B: HTTP-triggered processor (scale-to-zero friendly)
#
# IMPORTANT: This file is intentionally "lazy-import" hardened.
# Why? Because Railway's "Could not import module" error often means:
#   - the module exists, but a dependency inside (torch/open_clip/psycopg/Pillow) failed to import
# With lazy imports, the app can boot and you can hit /debug/imports to see what's missing.

import os
import sys
import time
import json
import hashlib
import logging
import uuid
import traceback
from typing import Any, Dict, List, Optional, Tuple
from datetime import date, datetime, timedelta
from urllib.parse import quote

import content_tier
import safety_providers

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from database_url import normalize_database_url
from legal_release import assert_legal_release_ready


# ---------------- structured JSON logging ----------------

class JsonFormatter(logging.Formatter):
    @staticmethod
    def _normalize_log_value(value):
        if isinstance(value, (str, int, float, bool)) or value is None:
            return value
        if isinstance(value, uuid.UUID):
            return str(value)
        if isinstance(value, (datetime, date)):
            return value.isoformat()
        if isinstance(value, dict):
            blocked = {"error", "url", "image_url", "caption", "query", "payload", "body", "content", "headers", "token", "authorization", "request", "response", "password"}
            return {str(key): JsonFormatter._normalize_log_value(item) for key, item in value.items() if str(key).lower() not in blocked}
        if isinstance(value, (list, tuple, set)):
            return [JsonFormatter._normalize_log_value(item) for item in value]
        if isinstance(value, bytes):
            return "[bytes omitted]"
        return type(value).__name__

    def format(self, record):
        log_obj = {
            "timestamp": self.formatTime(record, datefmt="%Y-%m-%dT%H:%M:%S"),
            "level": record.levelname.lower(),
            "service": "rora-embed-worker",
            "message": record.getMessage(),
        }
        if record.exc_info:
            log_obj["error_type"] = record.exc_info[0].__name__
        if hasattr(record, 'extra'):
            log_obj.update(self._normalize_log_value(record.extra))
        return json.dumps(self._normalize_log_value(log_obj))

handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonFormatter())
logger = logging.getLogger("embed_worker")
logger.setLevel(logging.INFO)
logger.addHandler(handler)

# ---------------- config ----------------

DATABASE_URL = normalize_database_url(os.environ.get("DATABASE_URL", ""))
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_MEDIA_BUCKET = os.environ.get("SUPABASE_MEDIA_BUCKET", "rora-media").strip() or "rora-media"
EMBED_MODEL = os.environ.get("EMBED_MODEL", "ViT-B-32")
EMBED_PRETRAINED = os.environ.get("EMBED_PRETRAINED", "laion2b_s34b_b79k")
WORKER_ID = os.environ.get("WORKER_ID", f"rora-embed-{uuid.uuid4().hex[:8]}")
MAX_IMAGES = int(os.environ.get("MAX_IMAGES", "4"))
MAX_SEED_ASSET_RETRIES = int(os.environ.get("MAX_SEED_ASSET_RETRIES", "3"))
GOOGLE_VISION_API_KEY = os.environ.get("GOOGLE_VISION_API_KEY", "").strip()

# Poller is optional (debug only). For serverless, leave this off.
RUN_POLLER = os.environ.get("RUN_POLLER", "0").strip().lower() in ("1", "true", "yes", "on")
LOAD_MODEL_ON_STARTUP = os.environ.get("LOAD_MODEL_ON_STARTUP", "0").strip().lower() in ("1", "true", "yes", "on")

AUTH_TOKEN = os.environ.get("AUTH_TOKEN", os.environ.get("EMBED_WORKER_TOKEN", "")).strip()

# Canonical matching controls.
#
# THRESHOLD, 2026-08-27: 0.24 -> 0.20.
#
# The canonicals are TEXT centroids (see aestheticBuilder/expand_canonicals.py),
# and CLIP image-to-text cosine similarity lives in a much lower band than
# image-to-image does. Measured over 800 assets against the 40 live canonicals:
#
#     best-sim  avg 0.2425   p50 0.2411   p95 0.3246   max 0.3864
#
# So 0.24 sits almost exactly at the MEDIAN — it was rejecting half the corpus
# by construction, and the observed labelling rate (1,564 of 3,040 = 51%)
# matches the predicted 50.9% to within noise.
#
#     thresh   labelled   labelled AND confident
#     0.24      50.9%          38.8%
#     0.22      68.9%          49.3%
#     0.20      83.0%          55.5%
#     0.18      91.4%          57.8%
#
# 0.20 is the knee: below it the plain count keeps climbing while the CONFIDENT
# count barely moves, which means everything gained past that point is a tie
# the margin rule below refuses anyway.
AESTHETIC_MATCH_THRESH = float(os.environ.get("AESTHETIC_MATCH_THRESH", "0.20"))

# MARGIN — new, and the reason lowering the threshold is safe.
#
# An absolute threshold answers "is this close enough"; it cannot answer "is
# this closer than the runner-up". Without a margin, a lower threshold buys
# coverage by handing out coin-flips: of the 50.9% labelled at 0.24 today,
# only 38.8% actually beat their runner-up by a usable gap, so roughly one in
# eight existing labels is a tie that happened to resolve one way.
#
# A label that is wrong is worse than no label, because it feeds the taste
# vector. An UNLABELLED post is not invisible — it still carries its own
# embedding and still ranks — so refusing to guess costs far less than it used
# to before the embedding backfill.
#
# Average top1-top2 gap across the corpus is 0.037, so 0.02 admits a clear
# winner and refuses a photo finish.
# RE-DERIVED 2026-08-29 for the 100-aesthetic vocabulary. The 0.02 above was set
# when 40 thin seeds gave a mean top1-top2 gap of 0.037, making 0.02 roughly 54%
# of the mean — comfortably below it, so it refused photo finishes without eating
# real matches. With 100 dense centroids the aesthetics sit far closer in image
# space: the measured mean gap is now 0.0246 and the median 0.0179, so a fixed
# 0.02 sits ABOVE the median and rejects more than half the corpus.
#
# Holding the original ratio (54% of the mean gap) gives 0.0133. Measured against
# the live corpus at threshold 0.20: 0.02 labels 44.9%, 0.013 labels 58.7% while
# keeping the top aesthetic at 6.8% of content and 96 of 100 aesthetics in use.
# The corpus was reclassified at 0.013, so this default must match or newly
# processed posts get labelled by a stricter rule than everything already stored.
AESTHETIC_MATCH_MARGIN = float(os.environ.get("AESTHETIC_MATCH_MARGIN", "0.013"))
AESTHETIC_TOPK = int(os.environ.get("AESTHETIC_TOPK", "3"))

# NEW: embedding + labeling versions (keeps experiments cheap)
EMB_VERSION = int(os.environ.get("EMB_VERSION", "1"))
LABEL_VERSION = int(os.environ.get("LABEL_VERSION", "1"))

LIKELIHOOD_SCORE = {
    "UNKNOWN": 0,
    "VERY_UNLIKELY": 1,
    "UNLIKELY": 2,
    "POSSIBLE": 3,
    "LIKELY": 4,
    "VERY_LIKELY": 5,
}

SAFETY_ACTION_PRIORITY = {
    "pass": 0,
    "review": 1,
    "remove": 2,
}

if not GOOGLE_VISION_API_KEY:
    logger.warning("GOOGLE_VISION_API_KEY not set - image safety scanning disabled")

# ---------------- app + model cache ----------------

app = FastAPI()

_model = None
_preprocess = None
_tokenizer = None
_device = None  # computed lazily


def _check_auth(auth_header: Optional[str]):
    if not AUTH_TOKEN:
        return
    if not auth_header:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    token = auth_header[len("Bearer "):].strip() if auth_header.startswith("Bearer ") else auth_header.strip()
    if token != AUTH_TOKEN:
        raise HTTPException(status_code=403, detail="Invalid token")


# ---------------- lazy imports + helpers ----------------

def _import_or_500(module_name: str, pip_hint: str):
    """Import a module with a useful error if it's missing."""
    try:
        return __import__(module_name)
    except Exception as e:
        msg = (
            f"Failed to import '{module_name}': {type(e).__name__}: {str(e)}. "
            f"Install it via requirements.txt. Hint: {pip_hint}"
        )
        raise HTTPException(status_code=500, detail=msg)


def _lazy_torch_openclip():
    torch = _import_or_500("torch", "torch (CPU) + consider setting PIP_EXTRA_INDEX_URL to PyTorch CPU wheels")
    open_clip = _import_or_500("open_clip", "open_clip_torch (provides 'open_clip' module)")
    return torch, open_clip


def _lazy_requests():
    return _import_or_500("requests", "requests")


def _lazy_requests_pil():
    requests = _lazy_requests()
    PIL = _import_or_500("PIL", "pillow (module name is PIL)")
    return requests, PIL


def _lazy_psycopg():
    return _import_or_500("psycopg", "psycopg[binary]")


def _get_device() -> str:
    global _device
    if _device is not None:
        return _device
    torch, _ = _lazy_torch_openclip()
    try:
        dev = "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        dev = "cpu"
    _device = dev
    try:
        torch.set_grad_enabled(False)
    except Exception:
        pass
    return _device


def _l2_normalize(x, torch):
    return x / (x.norm(dim=-1, keepdim=True) + 1e-12)


def _as_float_list(x) -> List[float]:
    return [float(v) for v in x.tolist()]


def load_model():
    global _model, _preprocess, _tokenizer
    if _model is not None:
        return

    torch, open_clip = _lazy_torch_openclip()
    device = _get_device()

    logger.info("Loading model", extra={"extra": {"model": EMBED_MODEL, "pretrained": EMBED_PRETRAINED, "device": device}})
    try:
        model, _, preprocess = open_clip.create_model_and_transforms(
            EMBED_MODEL,
            pretrained=EMBED_PRETRAINED,
            device=device,
        )
        tokenizer = open_clip.get_tokenizer(EMBED_MODEL)
        model.eval()
        _model = model
        _preprocess = preprocess
        _tokenizer = tokenizer
    except Exception as e:
        logger.error("Model load failed", exc_info=True, extra={"extra": {"error": f"{type(e).__name__}: {str(e)}"}})
        raise HTTPException(status_code=500, detail=f"Model load failed: {type(e).__name__}: {str(e)}")

    try:
        with torch.no_grad():
            t = _tokenizer(["test"]).to(device)
            emb = _l2_normalize(_model.encode_text(t), torch)
            logger.info("Model loaded successfully", extra={"extra": {"text_emb_dim": int(emb.shape[-1])}})
    except Exception as e:
        logger.warning("Model dimension check failed", extra={"extra": {"error": str(e)}})


@app.on_event("startup")
def _startup():
    assert_legal_release_ready()
    if LOAD_MODEL_ON_STARTUP:
        load_model()


def check_image_safety(image_url: str, api_key: str) -> Dict[str, Any]:
    """Call Google Cloud Vision SafeSearch and fail open on any error."""
    try:
        requests = _lazy_requests()
        url = f"https://vision.googleapis.com/v1/images:annotate?key={api_key}"
        payload = {
            "requests": [{
                "image": {"source": {"imageUri": image_url}},
                "features": [{"type": "SAFE_SEARCH_DETECTION"}],
            }]
        }
        response = requests.post(url, json=payload, timeout=10)
        response.raise_for_status()
        result = response.json()
        responses = result.get("responses") or [{}]
        return responses[0].get("safeSearchAnnotation") or {}
    except Exception as e:
        logger.error(
            "Vision API call failed",
            extra={"extra": {"error": str(e), "image_url": image_url}},
        )
        return {}


def evaluate_safety(annotation: Dict[str, Any]) -> Tuple[str, List[str]]:
    """Translate a SafeSearch annotation into moderation action + reason codes."""
    adult_score = LIKELIHOOD_SCORE.get(annotation.get("adult", "UNKNOWN"), 0)
    violence_score = LIKELIHOOD_SCORE.get(annotation.get("violence", "UNKNOWN"), 0)
    racy_score = LIKELIHOOD_SCORE.get(annotation.get("racy", "UNKNOWN"), 0)

    reason_codes: List[str] = []

    if adult_score >= 4:
        reason_codes.append("adult_policy_violation")
    if violence_score >= 4:
        reason_codes.append("credible_threat")
    if reason_codes:
        return ("remove", sorted(set(reason_codes)))

    if adult_score >= 3:
        reason_codes.append("adult_policy_violation")
    if violence_score >= 3:
        reason_codes.append("credible_threat")
    if racy_score >= 4:
        reason_codes.append("adult_policy_violation")
    if reason_codes:
        return ("review", sorted(set(reason_codes)))

    return ("pass", [])


# ---------------- API models ----------------

class TextReq(BaseModel):
    text: str


class ImageReq(BaseModel):
    url: str


class ProcessResp(BaseModel):
    ok: bool
    claimed: int
    done: int
    errors: int
    worker_id: str


# ---------------- endpoints ----------------

@app.get("/health")
def health():
    return {
        "ok": True,
        "worker_id": WORKER_ID,
        "device": _device or "unknown",
        "has_db": bool(DATABASE_URL),
        "model_loaded": _model is not None,
        "aesthetic_match_thresh": AESTHETIC_MATCH_THRESH,
        "aesthetic_topk": AESTHETIC_TOPK,
        "emb_version": EMB_VERSION,
        "label_version": LABEL_VERSION,
    }


@app.get("/debug/imports")
def debug_imports():
    out = {}

    def check(name: str, hint: str):
        try:
            m = __import__(name)
            ver = getattr(m, "__version__", None)
            out[name] = {"ok": True, "version": ver}
        except Exception as e:
            out[name] = {"ok": False, "error": f"{type(e).__name__}: {str(e)}", "hint": hint}

    check("torch", "pip install torch (CPU wheels may need PIP_EXTRA_INDEX_URL)")
    check("open_clip", "pip install open_clip_torch (module name is open_clip)")
    check("psycopg", "pip install psycopg[binary]")
    check("requests", "pip install requests")
    check("PIL", "pip install pillow (module name is PIL)")

    return {"ok": True, "imports": out}


@app.get("/debug/sys")
def debug_sys():
    import sys as _sys
    return {
        "ok": True,
        "cwd": os.getcwd(),
        "files_here": sorted([f for f in os.listdir(".")])[:50],
        "sys_path_head": _sys.path[:8],
    }


@app.post("/embed/text")
def embed_text(req: TextReq, authorization: Optional[str] = Header(default=None)):
    _check_auth(authorization)
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Missing text")

    load_model()
    torch, _ = _lazy_torch_openclip()
    device = _get_device()

    try:
        with torch.no_grad():
            tokens = _tokenizer([text]).to(device)
            emb = _l2_normalize(_model.encode_text(tokens), torch)[0].detach().cpu()
        return {"embedding": _as_float_list(emb)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("embed/text failed", exc_info=True, extra={"extra": {"error": f"{type(e).__name__}: {str(e)}"}})
        raise HTTPException(status_code=500, detail=f"embed/text failed: {type(e).__name__}: {str(e)}")


@app.post("/embed/image")
def embed_image(req: ImageReq, authorization: Optional[str] = Header(default=None)):
    _check_auth(authorization)
    raise HTTPException(status_code=503, detail="image_source_review_required")
    url = (req.url or "").strip()
    if not url:
        raise HTTPException(status_code=400, detail="Missing url")

    load_model()
    torch, _ = _lazy_torch_openclip()
    device = _get_device()

    img = fetch_image(url)
    if img is None:
        raise HTTPException(status_code=400, detail="Failed to fetch image")

    try:
        with torch.no_grad():
            inp = _preprocess(img).unsqueeze(0).to(device)
            emb = _l2_normalize(_model.encode_image(inp), torch)[0].detach().cpu()
        return {"embedding": _as_float_list(emb)}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("embed/image failed", exc_info=True, extra={"extra": {"error": f"{type(e).__name__}: {str(e)}"}})
        raise HTTPException(status_code=500, detail=f"embed/image failed: {type(e).__name__}: {str(e)}")


# ---------------- worker heartbeat (Admin control plane, closure phase) ----------------
#
# Phase 3 declared `worker.embed: embed.worker_heartbeat` and could not implement
# it: the worker published nothing, so the only visible evidence was its effects
# on the job table. §14 is explicit that queue depth is NOT proof of liveness —
# an idle queue and a dead worker look identical from the outside, and that is
# precisely the case an operator needs to tell apart at 3am.
#
# So the worker now writes one row per batch to `platform_process_runs`.
#
# WHAT A SUCCEEDED ROW MEANS: the worker process ran a batch. It does NOT mean
# every job in that batch succeeded — `errors` is carried in `detail` and the
# per-job truth stays in `verse_embedding_jobs.status`, which is read as a
# separate observation. §14 asks for exactly that separation.
#
# The write is best-effort by construction: a heartbeat failure must never turn
# a working embedding batch into a failed one.

HEARTBEAT_PROCESS_KEY = "worker.embed"


def _record_worker_run(started_at: float, claimed: int, done: int, errors: int, failed: bool = False) -> None:
    if not DATABASE_URL:
        return
    try:
        psycopg = _lazy_psycopg()
        run_id = f"{WORKER_ID}:{int(started_at * 1000)}"
        duration_ms = int(max(0.0, (time.time() - started_at) * 1000.0))
        detail = json.dumps({
            "claimed": claimed,
            "done": done,
            "errors": errors,
            "workerId": WORKER_ID,
        })
        with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO public.platform_process_runs
                      (process_key, run_id, started_at, finished_at, outcome,
                       duration_ms, rows_affected, cadence_seconds, detail, release_id)
                    VALUES (%s, %s, to_timestamp(%s), now(), %s, %s, %s, %s, %s::jsonb, %s)
                    ON CONFLICT (process_key, run_id) DO NOTHING
                    """,
                    (
                        HEARTBEAT_PROCESS_KEY,
                        run_id,
                        started_at,
                        "failed" if failed else "succeeded",
                        duration_ms,
                        done,
                        None,
                        detail,
                        EMB_VERSION,
                    ),
                )
    except Exception as e:  # noqa: BLE001 — a heartbeat must never break the batch
        logger.warning("Worker heartbeat write failed", extra={"extra": {"error": str(e)}})



@app.post("/moderation/scan-media")
def scan_media(max_jobs: int = 8, authorization: Optional[str] = Header(default=None)):
    """Drain the moderation media queue on demand.

    The queue is also drained by /process on every embedding batch. This exists so
    an operator can flush a backlog directly — the two paths claim with SKIP
    LOCKED, so running both concurrently is safe.
    """
    _check_auth(authorization)
    try:
        return {"ok": True, **process_media_scan_jobs(max_jobs=max_jobs), "worker_id": WORKER_ID}
    except Exception as e:
        logger.error("scan-media failed", exc_info=True)
        raise HTTPException(status_code=500, detail=f"scan-media failed: {type(e).__name__}: {str(e)}")

def current_public_post_payload(post_id: int):
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT p.text_content,p.media,p.hashtags,p.metadata
                FROM public.rora_posts p
                LEFT JOIN public.verses v ON v.verse_id::text=p.verse_id::text
                WHERE p.id=%s AND p.visibility='public'
                  AND NOT public.account_is_hidden(p.user_id)
                  AND (v.verse_id IS NULL OR (v.visibility='public' AND v.status='active'))
                  AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state m
                    WHERE m.subject_type='post' AND m.subject_id=p.id::text AND m.visibility_state<>'visible')
                  AND NOT EXISTS(SELECT 1 FROM public.verse_user_settings st
                    WHERE st.user_id=p.user_id AND st.settings #>> '{privacy,accountPrivate}'='true')
            """, (post_id,))
            row=cur.fetchone()
    if not row:
        return None
    return {"caption":row[0],"text_content":row[0],"tweet":row[0],"media":row[1],"hashtags":row[2],"metadata":row[3]}


@app.post("/process", response_model=ProcessResp)
def process_queue(
    max_jobs: int = 3,
    max_seconds: float = 25.0,
    authorization: Optional[str] = Header(default=None),
):
    _check_auth(authorization)

    if not DATABASE_URL:
        raise HTTPException(status_code=500, detail="DATABASE_URL not set")

    max_jobs = int(max(1, min(max_jobs, 50)))
    max_seconds = float(max(1.0, min(max_seconds, 120.0)))

    # Reap stale jobs before claiming new ones
    reap_stale_jobs()
    # Seed AI processing is paused pending source permission review.

    t0 = time.time()
    claimed = 0
    done = 0
    errors = 0
    safety_scanned = 0
    safety_removed = 0
    safety_flagged = 0
    safety_errors = 0
    safety_released = 0
    classification_results = []  # tripwire: collect (top_aesthetic, top_sim) per job

    psycopg = _lazy_psycopg()

    while claimed < max_jobs and (time.time() - t0) < max_seconds:
        remaining = max_jobs - claimed

        try:
            with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
                with conn.cursor() as cur:
                    cur.execute(CLAIM_BATCH_SQL, (remaining, WORKER_ID))
                    rows = cur.fetchall() or []
                conn.commit()
        except Exception as e:
            logger.error("DB claim failed", exc_info=True, extra={"extra": {"error": f"{type(e).__name__}: {str(e)[:200]}"}})
            raise HTTPException(status_code=500, detail=f"DB claim failed: {type(e).__name__}: {str(e)[:200]}")

        if not rows:
            break

        claimed += len(rows)
        logger.info("Jobs claimed", extra={"extra": {"count": len(rows), "worker_id": WORKER_ID}})

        for (job_id, post_id, verse_type, payload) in rows:
            try:
                logger.info("Processing job", extra={"extra": {"job_id": job_id, "post_id": post_id, "verse_type": verse_type}})
                # Moderation has its own authorized source read. Public embedding
                # still requires the unchanged visibility/audience guard below.
                review = screen_post_for_publication(int(post_id))
                safety_scanned += review.get("scanned", 0)
                safety_released += int(review.get("released", False))
                safety_removed += int(review.get("action") == "remove")
                safety_flagged += int(review.get("action") in ("review", "manual"))
                fresh = current_public_post_payload(int(post_id))
                if fresh is None:
                    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                        with conn.cursor() as cur:
                            cur.execute(DONE_WITH_NOTE_SQL, ("source_not_eligible", int(job_id)))
                    done += 1
                    continue
                # Use current source bytes and text, never the old queued sample.
                payload = {**fresh, "mode": "embed", "force_embed": True}


                # mode:
                #   - "embed": compute embeddings + label (old behavior)
                #   - "label": ONLY re-label using existing embeddings in verse_feed_post_features
                #   - "auto": prefer label-only if embeddings exist and are up-to-date, else embed
                mode = str(payload.get("mode") or "embed").strip().lower()
                force_embed = bool(payload.get("force_embed") or False)

                # allow per-job overrides (optional)
                thresh = float(payload.get("thresh") or AESTHETIC_MATCH_THRESH)
                topk = int(payload.get("topk") or AESTHETIC_TOPK)
                media = normalize_media_payload(payload)
                image_urls = extract_candidate_image_urls(media)

                # ---------------- label-only / auto path ----------------
                if mode in ("label", "auto") and not force_embed:
                    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                        with conn.cursor() as cur:
                            cur.execute(GET_EXISTING_EMB_SQL, (int(post_id), str(verse_type)))
                            row = cur.fetchone()

                            img_lit = row[0] if row else None
                            txt_lit = row[1] if row else None
                            existing_emb_version = row[2] if row else None

                            has_existing = bool(img_lit or txt_lit)

                            if mode == "label" and not has_existing:
                                raise Exception("label mode but no existing embeddings found in verse_feed_post_features")

                            # if existing embeddings exist and are up to date, relabel and finish
                            up_to_date = False
                            if has_existing:
                                try:
                                    up_to_date = (existing_emb_version is None) or (int(existing_emb_version) >= int(EMB_VERSION))
                                except Exception:
                                    up_to_date = True  # if parsing fails, still allow relabel

                            if has_existing and up_to_date:
                                query_lit = img_lit or txt_lit

                                top_aesthetic = None
                                # The database column is NOT NULL. Keep the empty
                                # embedding path honest without turning it into a
                                # failed job when there is nothing to classify.
                                top_aesthetics = []
                                top_sim = None
                                # "{}" not None: the column is jsonb NOT NULL in
                                # effect for the tracker, and an absent vector must
                                # read as "no taste signal", never as a stale prior.
                                aesthetic_vec = "{}"

                                if query_lit:
                                    top_aesthetic, top_sim, top_aesthetics, aesthetic_vec = classify_aesthetic(
                                        cur=cur,
                                        verse_type=str(verse_type),
                                        emb_lit=str(query_lit),
                                        topk=max(1, topk),
                                        thresh=float(thresh),
                                    )

                                    # update ONLY label fields; do NOT touch embeddings
                                    try:
                                        cur.execute(
                                            UPDATE_LABEL_SQL_WITH_VERSION,
                                            (
                                                top_aesthetic,
                                                top_aesthetics,
                                                top_sim,
                                                aesthetic_vec,
                                                int(LABEL_VERSION),
                                                int(post_id),
                                                str(verse_type),
                                            ),
                                        )
                                    except Exception:
                                        cur.execute(
                                            UPDATE_LABEL_SQL,
                                            (
                                                top_aesthetic,
                                                top_aesthetics,
                                                top_sim,
                                                aesthetic_vec,
                                                int(post_id),
                                                str(verse_type),
                                            ),
                                        )

                                cur.execute(DONE_SQL, (int(job_id),))

                                classification_results.append({"top_aesthetic": top_aesthetic, "top_sim": top_sim})
                                done += 1
                                continue  # next job

                # ---------------- embed path (old behavior) ----------------
                feats = compute_post_embeddings(payload)

                img_lit = vec_literal(feats.get("img_emb"))
                txt_lit = vec_literal(feats.get("txt_emb"))

                # NEW: canonical matching (uses img_emb first, then txt_emb)
                query_lit = img_lit or txt_lit

                top_aesthetic = None
                # Textless/media-less payloads still need a valid no-label
                # projection; None violates the feature-table contract.
                top_aesthetics = []
                top_sim = None
                aesthetic_vec = "{}"

                with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                    with conn.cursor() as cur:
                        if query_lit:
                            top_aesthetic, top_sim, top_aesthetics, aesthetic_vec = classify_aesthetic(
                                cur=cur,
                                verse_type=str(verse_type),
                                emb_lit=query_lit,
                                topk=max(1, topk),
                                thresh=float(thresh),
                            )

                        cur.execute(
                            UPSERT_FEATURES_SQL,
                            (
                                int(post_id),
                                str(verse_type),
                                img_lit,
                                txt_lit,
                                feats["emb_model"],
                                int(feats["emb_version"]),
                                top_aesthetic,
                                top_aesthetics,
                                top_sim,
                            ),
                        )
                        cur.execute(DONE_SQL, (int(job_id),))

                classification_results.append({"top_aesthetic": top_aesthetic, "top_sim": top_sim})
                done += 1

            except Exception as e:
                errors += 1
                logger.error("Job processing failed", exc_info=True, extra={"extra": {"job_id": job_id, "post_id": post_id, "error": f"{type(e).__name__}: {str(e)}"}})
                err_msg = f"{type(e).__name__}: {str(e)}"[:900]
                try:
                    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                        with conn.cursor() as cur:
                            cur.execute(ERROR_SQL, (err_msg, int(job_id)))
                    logger.error("Job marked as error", extra={"extra": {"job_id": job_id, "error": err_msg[:200]}})
                except Exception as mark_err:
                    logger.error("Failed to mark job as error in DB", extra={"extra": {"job_id": job_id, "mark_error": str(mark_err)}})

        if (time.time() - t0) >= max_seconds:
            break

    while False and claimed < max_jobs and (time.time() - t0) < max_seconds:
        remaining = max_jobs - claimed

        try:
            with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
                with conn.cursor() as cur:
                    cur.execute(CLAIM_SEED_BATCH_SQL, (remaining, WORKER_ID))
                    seed_rows = cur.fetchall() or []
                conn.commit()
        except Exception as e:
            logger.error("Seed DB claim failed", exc_info=True, extra={"extra": {"error": f"{type(e).__name__}: {str(e)[:200]}"}})
            raise HTTPException(status_code=500, detail=f"Seed DB claim failed: {type(e).__name__}: {str(e)[:200]}")

        if not seed_rows:
            break

        claimed += len(seed_rows)
        logger.info("Seed jobs claimed", extra={"extra": {"count": len(seed_rows), "worker_id": WORKER_ID}})

        for (job_id, asset_id, verse_type, payload, attempt_count) in seed_rows:
            try:
                logger.info("Processing seed job", extra={"extra": {"job_id": job_id, "asset_id": asset_id, "verse_type": verse_type}})
                process_seed_asset_job(job_id, asset_id, verse_type, payload or {}, int(attempt_count or 1))
                done += 1
            except Exception as e:
                errors += 1
                err_msg = f"{type(e).__name__}: {str(e)}"[:900]
                logger.error("Seed job processing failed", exc_info=True, extra={"extra": {"job_id": job_id, "asset_id": asset_id, "error": err_msg}})
                try:
                    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                        with conn.cursor() as cur:
                            if int(attempt_count or 1) >= MAX_SEED_ASSET_RETRIES:
                                cur.execute(MARK_SEED_ASSET_ERROR_SQL, (str(asset_id),))
                                cur.execute(ERROR_SEED_SQL, (err_msg, str(job_id)))
                            else:
                                retry_delay = max(15, min(300, 30 * int(attempt_count or 1)))
                                cur.execute(MARK_SEED_ASSET_QUEUED_SQL, (str(asset_id),))
                                cur.execute(REQUEUE_SEED_SQL, (err_msg, retry_delay, str(job_id)))
                    logger.error("Seed job state updated after failure", extra={"extra": {"job_id": job_id, "asset_id": asset_id}})
                except Exception as mark_err:
                    logger.error("Failed to mark seed job after error", extra={"extra": {"job_id": job_id, "asset_id": asset_id, "mark_error": str(mark_err)}})

        if (time.time() - t0) >= max_seconds:
            break

    logger.info(
        "Batch complete",
        extra={
            "extra": {
                "claimed": claimed,
                "done": done,
                "errors": errors,
                "worker_id": WORKER_ID,
                "safety_scanned": safety_scanned,
                "safety_removed": safety_removed,
                "safety_flagged": safety_flagged,
                "safety_errors": safety_errors,
                "safety_released": safety_released,
            }
        },
    )

    # Tripwire: log classification distribution for this batch
    if classification_results:
        _log_classification_tripwire(classification_results, WORKER_ID)

    _record_worker_run(t0, claimed, done, errors)

    # Drain the moderation media queue on the same tick. It shares this process
    # because it needs the same Vision credentials and the same outbound network,
    # and giving it its own scheduler would double the deploy surface for work
    # measured in a handful of rows per batch.
    #
    # Wrapped: a scan failure must not turn a successful embedding batch into a
    # failed one. The per-job truth already lives in moderation_media_jobs.status.
    try:
        media = process_media_scan_jobs()
        if media.get("claimed"):
            logger.info("media scan batch", extra={"extra": media})
    except Exception as e:
        logger.error("media scan batch failed", extra={"extra": {"error": f"{type(e).__name__}: {str(e)[:200]}"}})

    return {"ok": True, "claimed": claimed, "done": done, "errors": errors, "worker_id": WORKER_ID}


# ---------------- tripwire logger ----------------

def _log_classification_tripwire(results: list, worker_id: str):
    """Log classification distribution to verse_classification_tripwire (fire-and-forget)."""
    if not DATABASE_URL:
        return
    try:
        distribution = {}
        null_count = 0
        for r in results:
            aes = r.get("top_aesthetic")
            if aes:
                distribution[aes] = distribution.get(aes, 0) + 1
            else:
                null_count += 1

        psycopg = _lazy_psycopg()
        with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute("""
                    INSERT INTO verse_classification_tripwire (
                        batch_id, timestamp, total_processed, null_count,
                        distribution, wave_version, notes
                    ) VALUES (%s, NOW(), %s, %s, %s, 'wave1', %s)
                """, (
                    worker_id + "_" + str(int(__import__("time").time())),
                    len(results),
                    null_count,
                    json.dumps(distribution),
                    None,
                ))
    except Exception as e:
        logger.warning("Tripwire log failed", extra={"extra": {"error": str(e)[:200]}})


# ---------------- SQL ----------------


# ---------------- moderation media scan queue ----------------
#
# The Vision SafeSearch scan already existed here, but only INSIDE the
# post-embedding job — keyed to post_id, so it reached aesthetic feed posts and
# nothing else. Chat messages have no post_id and need no embedding; they need
# only the scan. `moderation_media_jobs` carries them.
#
# Claiming mirrors CLAIM_BATCH_SQL: SKIP LOCKED so two workers never take the
# same row, and attempts incremented on claim rather than on failure so a job
# that crashes the worker mid-scan still counts its try and cannot spin forever.

CLAIM_MEDIA_BATCH_SQL = """
with jobs as (
  select id
  from moderation_media_jobs
  where status = 'pending' and available_at <= now()
  order by created_at asc
  limit %s
  for update skip locked
)
update moderation_media_jobs j
set status = 'claimed',
    attempts = j.attempts + 1,
    claimed_at = now(),
    claimed_by = %s,
    updated_at = now()
from jobs
where j.id = jobs.id
returning j.id, j.subject_type, j.subject_id, j.media_url, j.media_type,
          j.verse_type, j.channel_key, j.user_id, j.subaccount_id, j.attempts;
"""

MEDIA_DONE_SQL = """
update moderation_media_jobs
set status = %s, result = %s::jsonb, last_error = null, updated_at = now()
where id = %s and status='claimed' and claimed_by=%s and attempts=%s;
"""

# Backoff rather than immediate retry: a Vision outage would otherwise burn every
# attempt in seconds and mark the whole backlog failed while the service is still
# coming back.
MEDIA_FAIL_SQL = """
update moderation_media_jobs
set status = case when attempts >= 3 then 'failed' else 'pending' end,
    available_at = now() + (interval '2 minutes' * attempts),
    last_error = %s,
    updated_at = now()
where id = %s and status='claimed' and claimed_by=%s and attempts=%s;
"""

MEDIA_REAP_SQL = """
update moderation_media_jobs
set status = case when attempts >= 3 then 'failed' else 'pending' end,
    claimed_by = null, claimed_at = null, updated_at = now()
where status = 'claimed' and claimed_at < now() - (%s * interval '1 minute');
"""


def process_media_scan_jobs(max_jobs: int = 8) -> Dict[str, Any]:
    """Consume the existing queue with the same per-format provider as posts."""
    if not DATABASE_URL:
        return {"claimed": 0, "skipped": "no_database_url"}
    psycopg = _lazy_psycopg()
    counts = dict(claimed=0, scanned=0, removed=0, flagged=0, passed=0, errors=0)
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(MEDIA_REAP_SQL, (10,))
        cur.execute(CLAIM_MEDIA_BATCH_SQL, (int(max(1, min(max_jobs, 50))), WORKER_ID))
        rows = cur.fetchall() or []
        counts["claimed"] = len(rows)
        for (job_id, subject_type, subject_id, media_url, media_type,
             verse_type, channel_key, user_id, subaccount_id, attempts) in rows:
            try:
                if subject_type == "post":
                    result = screen_post_for_publication(int(subject_id), job=(job_id, attempts))
                else:
                    result = screen_message_media(subject_type, subject_id, media_url, media_type,
                                                  verse_type, user_id, subaccount_id, (job_id, attempts))
                action = result.get("action")
                counts["scanned"] += result.get("scanned", 0)
                if action == "stale":
                    cur.execute(MEDIA_FAIL_SQL, (result["reason"], job_id, WORKER_ID, attempts))
                elif action == "skipped":
                    cur.execute(MEDIA_DONE_SQL, ("skipped", json.dumps(result), job_id, WORKER_ID, attempts))
                else:
                    counts["removed" if action == "remove" else "passed" if action == "pass" else "flagged"] += 1
            except Exception as exc:
                counts["errors"] += 1
                logger.error("Media scan job failed", extra={"extra": {"job_id": job_id, "error_type": type(exc).__name__}})
                cur.execute(MEDIA_FAIL_SQL, (type(exc).__name__, job_id, WORKER_ID, attempts))
    return counts


# Static table names only; no queued value can become a SQL identifier.
MESSAGE_SOURCE_TABLES = {"verse_chat_message": ("verse_chat_messages", "id"),
                         "main_dm_message": ("main_messages", "id"), "verse_dm_message": ("dm_messages", "id"),
                         "user_profile": ("user_profiles", "user_id"), "verse_profile": ("verse_sub_accounts", "id")}


def screen_message_media(subject_type, subject_id, media_url, media_type,
                         verse_type, user_id, subaccount_id, job):
    address = MESSAGE_SOURCE_TABLES.get(subject_type)
    if not address:
        return {"action": "skipped", "reason": "unsupported_subject_requires_review"}
    if human_approval_covers_job(subject_type, subject_id, job):
        return {"action": "skipped", "reason": "human_decision_preserved"}
    psycopg = _lazy_psycopg()
    table, key = address
    query = f"SELECT to_jsonb(s), s.xmin::text FROM public.{table} s WHERE s.{key}::text=%s"
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute("SELECT public.account_is_hidden(%s)", (user_id,))
        if cur.fetchone()[0]:
            return {"action": "skipped", "reason": "account_unavailable"}
        cur.execute(query, (str(subject_id),))
        snapshot = cur.fetchone()
    if not snapshot or snapshot[0].get("deleted_at"):
        return {"action": "skipped", "reason": "source_unavailable"}
    source = snapshot[0]
    attachments = source.get("media") or source.get("attachments") or (source.get("meta") or {}).get("attachments")
    if subject_type == "user_profile":
        attachments = [{"url": source[key], "type": "image"} for key in ("profile_picture", "banner_picture") if source.get(key)]
    elif subject_type == "verse_profile":
        profile = source.get("profiledata") or {}
        attachments = [{"url": profile[key], "type": "image"} for key in ("profilePicture", "banner") if profile.get(key)]
    if source.get("media_url"):
        attachments = [{"url": source["media_url"], "type": source.get("media_type")}]
    actual = dict(extract_screenable_media(attachments))
    if media_url not in actual:
        return {"action": "skipped", "reason": "attachment_obsolete"}
    target = resolve_screening_target(media_url, user_id)
    result = (safety_providers.screen_media(target["url"], target["kind"])
              if target else {"action": "manual", "reasonCodes": ["screening_unavailable"]})
    if not isinstance(result, dict) or result.get("action") not in safety_providers.ACTION_PRIORITY:
        result = {"action": "review", "reasonCodes": ["screening_unavailable"]}
    if resolve_screening_target(media_url, user_id) != target:
        return {"action": "stale", "reason": "media_identity_changed"}
    with psycopg.connect(DATABASE_URL, autocommit=False) as conn, conn.cursor() as cur:
        cur.execute(query + " FOR UPDATE OF s", (str(subject_id),))
        if cur.fetchone() != snapshot:
            return {"action": "stale", "reason": "source_changed"}
        cur.execute("SELECT status,claimed_by,attempts FROM moderation_media_jobs WHERE id=%s FOR UPDATE", (job[0],))
        if cur.fetchone() != ("claimed", WORKER_ID, job[1]):
            return {"action": "stale", "reason": "claim_lost"}
        action = result["action"]
        cur.execute("SELECT actioned_by,visibility_state,reason_codes FROM moderation_subject_state WHERE subject_type=%s AND subject_id=%s FOR UPDATE",
                    (subject_type, str(subject_id)))
        current = cur.fetchone()
        if current and current[0] is not None:
            result = {"action": "skipped", "reason": "human_decision_preserved"}
        elif current and current[1] == "removed" and set(current[2] or []) & {"csam_match", "csam_suspected_derived", "csam_uncertain"}:
            result = {"action": "skipped", "reason": "already_decided",
                      "casePending": not bool(open_derived_child_safety_case(cur, subject_id, current[2], subject_type=subject_type))}
        elif action != "pass":
            visibility = "removed" if action == "remove" else "quarantined"
            decision = "actioned" if action == "remove" else "pending_review"
            changed = upsert_moderation_subject_state(cur, subject_type=subject_type, subject_id=subject_id,
                origin_architecture="main" if subject_type in ("main_dm_message", "user_profile") else "verse",
                verse_type=verse_type, owner_user_id=user_id, owner_subaccount_id=subaccount_id,
                visibility_state=visibility, decision_state=decision,
                reason_codes=result.get("reasonCodes") or ["awaiting_manual_review"])
            if changed:
                record_scanner_event(cur, subject_id, "auto_removed" if action == "remove" else "auto_quarantined",
                    {"visibility_state": visibility, "decision_state": decision}, result.get("reasonCodes") or [], subject_type=subject_type)
            if result.get("opensChildSafetyCase"):
                result["casePending"] = not bool(open_derived_child_safety_case(cur, subject_id,
                    result.get("reasonCodes") or [], subject_type=subject_type))
        result["scanned"] = 1
        if not result.get("casePending"):
            cur.execute(MEDIA_DONE_SQL, ("done", json.dumps(result), job[0], WORKER_ID, job[1]))
    if result.get("casePending"):
        return {"action": "stale", "reason": "safety_case_pending"}
    return result


CLAIM_BATCH_SQL = """
with jobs as (
  select id
  from verse_embedding_jobs
  where status = 'pending'
  order by created_at asc
  limit %s
  for update skip locked
)
update verse_embedding_jobs j
set status = 'processing',
    attempts = j.attempts + 1,
    locked_at = now(),
    locked_by = %s,
    updated_at = now()
from jobs
where j.id = jobs.id
returning j.id, j.post_id, j.verse_type, j.payload;
"""

DONE_SQL = """
update verse_embedding_jobs
set status = 'done',
    last_error = null,
    updated_at = now()
where id = %s;
"""

DONE_WITH_NOTE_SQL = """
update verse_embedding_jobs
set status = 'done',
    last_error = %s,
    updated_at = now()
where id = %s;
"""

ERROR_SQL = """
update verse_embedding_jobs
set status = 'error',
    last_error = %s,
    updated_at = now()
where id = %s;
"""

GET_POST_OWNER_SQL = """
select user_id, verse_subaccount_id
from rora_posts
where id = %s
limit 1;
"""

UPSERT_MODERATION_SUBJECT_STATE_SQL = """
insert into moderation_subject_state (
  subject_type,
  subject_id,
  origin_architecture,
  verse_type,
  owner_user_id,
  owner_subaccount_id,
  visibility_state,
  decision_state,
  reason_codes,
  confidence_scores,
  policy_version,
  actioned_by,
  updated_at
) values (
  %s,
  %s,
  %s,
  %s,
  %s,
  %s,
  %s,
  %s,
  %s::jsonb,
  %s::jsonb,
  null,
  null,
  now()
)
on conflict (subject_type, subject_id)
do update set
  origin_architecture = excluded.origin_architecture,
  verse_type = excluded.verse_type,
  owner_user_id = excluded.owner_user_id,
  owner_subaccount_id = excluded.owner_subaccount_id,
  visibility_state = excluded.visibility_state,
  decision_state = excluded.decision_state,
  reason_codes = excluded.reason_codes,
  confidence_scores = excluded.confidence_scores,
  policy_version = excluded.policy_version,
  updated_at = now()
where moderation_subject_state.actioned_by is null
  and moderation_subject_state.decision_state <> 'actioned'
  and moderation_subject_state.visibility_state not in ('removed', 'quarantined')
  and (excluded.visibility_state in ('removed', 'quarantined')
       or moderation_subject_state.visibility_state = 'visible');
"""

# NEW: fetch existing embeddings for label-only mode
GET_EXISTING_EMB_SQL = """
select
  img_emb::text,
  txt_emb::text,
  emb_version
from verse_feed_post_features
where post_id = %s and verse_type = %s
limit 1;
"""

# Try to update label_version/label_updated_at if present, fallback otherwise
UPDATE_LABEL_SQL_WITH_VERSION = """
update verse_feed_post_features
set top_aesthetic = %s,
    top_aesthetics = %s,
    top_aesthetic_sim = %s,
    aesthetic_vec = %s::jsonb,
    label_version = %s,
    label_updated_at = now(),
    updated_at = now()
where post_id = %s and verse_type = %s;
"""

UPDATE_LABEL_SQL = """
update verse_feed_post_features
set top_aesthetic = %s,
    top_aesthetics = %s,
    top_aesthetic_sim = %s,
    aesthetic_vec = %s::jsonb,
    updated_at = now()
where post_id = %s and verse_type = %s;
"""

# NEW: top-k canonical lookup (pgvector cosine distance via <=>)
# Ordered by the DERIVED similarity descending, never by `seed_emb <=> ?` ascending.
#
# verse_aesthetics_seed carries an IVFFlat index (vector_cosine_ops, lists=100)
# over ~100 rows, so each list holds roughly one vector. An index-eligible
# ORDER BY therefore scans a single list at pgvector's default ivfflat.probes=1
# and returns near-random neighbours. Measured against post 2077, the indexed
# form answered `neon_ringmaster 0.2106` where the true nearest was
# `horned_metal 0.2814` — the correct aesthetic was not even in the top three.
#
# Ordering on a computed alias is not index-eligible, which forces the exact
# scan. Over ~100 rows that costs microseconds, so the index buys nothing here
# and only ever corrupts the answer.
TOPK_CANON_SQL = """
select seed_key, sim from (
  select seed_key,
         (1 - (seed_emb <=> %s::vector(512))) as sim
  from verse_aesthetics_seed
  where verse_type = %s
    and kind = 'canonical'
    and is_active = true
    and seed_emb is not null
) c
order by c.sim desc, c.seed_key asc
limit %s;
"""

UPSERT_FEATURES_SQL = """
insert into verse_feed_post_features (
  post_id, verse_type,
  img_emb, txt_emb,
  emb_model, emb_version, emb_updated_at,
  top_aesthetic, top_aesthetics, top_aesthetic_sim,
  updated_at
) values (
  %s, %s,
  %s::vector(512), %s::vector(512),
  %s, %s, now(),
  %s, %s, %s,
  now()
)
on conflict (post_id, verse_type)
do update set
  img_emb = excluded.img_emb,
  txt_emb = excluded.txt_emb,
  emb_model = excluded.emb_model,
  emb_version = excluded.emb_version,
  emb_updated_at = excluded.emb_updated_at,
  top_aesthetic = excluded.top_aesthetic,
  top_aesthetics = excluded.top_aesthetics,
  top_aesthetic_sim = excluded.top_aesthetic_sim,
  updated_at = excluded.updated_at;
"""

CLAIM_SEED_BATCH_SQL = """
with jobs as (
  select id
  from verse_seed_embedding_jobs
  where status = 'pending'
    and available_at <= now()
  order by priority desc, available_at asc, created_at asc
  limit %s
  for update skip locked
)
update verse_seed_embedding_jobs j
set status = 'processing',
    attempt_count = j.attempt_count + 1,
    claimed_at = now(),
    claimed_by = %s,
    updated_at = now()
from jobs
where j.id = jobs.id
returning j.id, j.asset_id, j.verse_type, j.payload, j.attempt_count;
"""

DONE_SEED_SQL = """
update verse_seed_embedding_jobs
set status = 'done',
    last_error = null,
    updated_at = now()
where id = %s;
"""

DONE_SEED_WITH_NOTE_SQL = """
update verse_seed_embedding_jobs
set status = 'done',
    last_error = %s,
    updated_at = now()
where id = %s;
"""

ERROR_SEED_SQL = """
update verse_seed_embedding_jobs
set status = 'error',
    last_error = %s,
    updated_at = now()
where id = %s;
"""

REQUEUE_SEED_SQL = """
update verse_seed_embedding_jobs
set status = 'pending',
    last_error = %s,
    claimed_at = null,
    claimed_by = null,
    available_at = now() + (%s::text || ' seconds')::interval,
    updated_at = now()
where id = %s;
"""

GET_SEED_ASSET_SQL = """
select
  image_url,
  thumb_url,
  storage_object_key,
  caption_raw,
  feed_eligible,
  moderation_status,
  promoted_post_id
from verse_seed_assets
where id = %s
limit 1;
"""

UPSERT_SEED_FEATURES_SQL = """
insert into verse_seed_asset_features (
  asset_id, verse_type,
  img_emb, txt_emb,
  emb_model, emb_version, emb_updated_at,
  top_aesthetic, top_aesthetics, top_aesthetic_sim,
  updated_at
) values (
  %s, %s,
  %s::vector(512), %s::vector(512),
  %s, %s, now(),
  %s, %s, %s,
  now()
)
on conflict (asset_id)
do update set
  verse_type = excluded.verse_type,
  img_emb = excluded.img_emb,
  txt_emb = excluded.txt_emb,
  emb_model = excluded.emb_model,
  emb_version = excluded.emb_version,
  emb_updated_at = excluded.emb_updated_at,
  top_aesthetic = excluded.top_aesthetic,
  top_aesthetics = excluded.top_aesthetics,
  top_aesthetic_sim = excluded.top_aesthetic_sim,
  updated_at = excluded.updated_at;
"""

UPDATE_SEED_ASSET_PROCESSING_SQL = """
update verse_seed_assets
set status = 'processing',
    updated_at = now()
where id = %s;
"""

MARK_SEED_ASSET_QUEUED_SQL = """
update verse_seed_assets
set status = 'queued',
    feed_eligible = false,
    updated_at = now()
where id = %s;
"""

UPDATE_SEED_ASSET_MODERATION_SQL = """
update verse_seed_assets
set moderation_status = %s,
    updated_at = now()
where id = %s;
"""

MARK_SEED_ASSET_PROCESSED_SQL = """
update verse_seed_assets
set status = 'processed',
    feed_eligible = case
      when moderation_status = 'approved' then true
      else false
    end,
    processed_at = now(),
    published_at = case
      when moderation_status = 'approved' and published_at is null then now()
      else published_at
    end,
    updated_at = now()
where id = %s;
"""

MARK_SEED_ASSET_ERROR_SQL = """
update verse_seed_assets
set status = 'error',
    updated_at = now()
where id = %s;
"""


# ---------------- stale job reaper ----------------

REAP_STALE_SQL = """
update verse_embedding_jobs
set status = 'pending',
    last_error = 'Reclaimed by reaper',
    updated_at = now()
where status = 'processing'
  and updated_at < %s
returning id;
"""

REAP_STALE_SEED_SQL = """
update verse_seed_embedding_jobs
set status = 'pending',
    last_error = 'Reclaimed by reaper',
    claimed_at = null,
    claimed_by = null,
    available_at = now(),
    updated_at = now()
where status = 'processing'
  and updated_at < %s
returning id;
"""


def fetch_post_owner_context(cur, post_id: int) -> Tuple[Optional[int], Optional[int]]:
    cur.execute(GET_POST_OWNER_SQL, (int(post_id),))
    row = cur.fetchone()
    if not row:
        raise Exception(f"rora_posts row not found for post_id={post_id}")
    return row[0], row[1]


def upsert_moderation_subject_state(
    cur,
    *,
    subject_type: str = "post",
    subject_id: Optional[str] = None,
    post_id: Optional[int] = None,
    origin_architecture: str = "verse",
    verse_type: str,
    owner_user_id: Optional[int],
    owner_subaccount_id: Optional[int],
    visibility_state: str,
    decision_state: str,
    reason_codes: List[str],
    confidence_score: Optional[float] = None,
    confidence_scores: Optional[Dict[str, Any]] = None,
):
    resolved_subject_id = subject_id if subject_id is not None else post_id
    if resolved_subject_id is None:
        raise ValueError("subject_id or post_id is required")

    resolved_confidence_scores = confidence_scores
    if resolved_confidence_scores is None:
        resolved_confidence_scores = {}
        if confidence_score is not None:
            resolved_confidence_scores["vision_api"] = float(confidence_score)

    cur.execute(
        UPSERT_MODERATION_SUBJECT_STATE_SQL,
        (
            str(subject_type),
            str(resolved_subject_id),
            str(origin_architecture),
            verse_type,
            int(owner_user_id) if owner_user_id is not None else None,
            int(owner_subaccount_id) if owner_subaccount_id is not None else None,
            visibility_state,
            decision_state,
            json.dumps(reason_codes),
            json.dumps(resolved_confidence_scores),
        ),
    )

    return cur.rowcount > 0


def reap_stale_jobs(threshold_minutes=10):
    """Reset jobs stuck in processing state back to pending."""
    if not DATABASE_URL:
        return 0

    psycopg = _lazy_psycopg()
    threshold = datetime.utcnow() - timedelta(minutes=threshold_minutes)

    try:
        with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute(REAP_STALE_SQL, (threshold.isoformat(),))
                rows = cur.fetchall() or []
                reaped = len(rows)
    except Exception as e:
        logger.warning("Reaper query failed", extra={"extra": {"error": str(e)}})
        return 0

    if reaped > 0:
        logger.info("Stale jobs reaped", extra={"extra": {"count": reaped, "threshold_minutes": threshold_minutes}})

    return reaped


def reap_stale_seed_jobs(threshold_minutes=10):
    if not DATABASE_URL:
        return 0

    psycopg = _lazy_psycopg()
    threshold = datetime.utcnow() - timedelta(minutes=threshold_minutes)

    try:
        with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute(REAP_STALE_SEED_SQL, (threshold.isoformat(),))
                rows = cur.fetchall() or []
                reaped = len(rows)
    except Exception as e:
        logger.warning("Seed reaper query failed", extra={"extra": {"error": str(e)}})
        return 0

    if reaped > 0:
        logger.info("Stale seed jobs reaped", extra={"extra": {"count": reaped, "threshold_minutes": threshold_minutes}})

    return reaped


def build_storage_public_url(object_key: Optional[str]) -> Optional[str]:
    key = str(object_key or "").strip()
    if not key or not SUPABASE_URL:
        return None
    base = SUPABASE_URL.rstrip("/")
    return f"{base}/storage/v1/object/public/{quote(SUPABASE_MEDIA_BUCKET)}/{quote(key, safe='/')}"


def fetch_seed_asset_context(cur, asset_id: str) -> Dict[str, Any]:
    cur.execute(GET_SEED_ASSET_SQL, (str(asset_id),))
    row = cur.fetchone()
    if not row:
        raise Exception(f"verse_seed_assets row not found for asset_id={asset_id}")
    return {
        "image_url": row[0],
        "thumb_url": row[1],
        "storage_object_key": row[2],
        "caption_raw": row[3],
        "feed_eligible": bool(row[4]),
        "moderation_status": row[5] or "approved",
        "promoted_post_id": int(row[6]) if row[6] is not None else None,
    }


def resolve_seed_asset_image_url(asset_row: Dict[str, Any]) -> Optional[str]:
    storage_url = build_storage_public_url(asset_row.get("storage_object_key"))
    if storage_url:
        return storage_url
    image_url = str(asset_row.get("image_url") or "").strip()
    if image_url:
        return image_url
    thumb_url = str(asset_row.get("thumb_url") or "").strip()
    return thumb_url or None


def compute_seed_asset_embeddings(asset_row: Dict[str, Any]) -> Dict[str, Any]:
    load_model()

    torch, _ = _lazy_torch_openclip()
    device = _get_device()

    image_url = resolve_seed_asset_image_url(asset_row)
    caption = str(asset_row.get("caption_raw") or "").strip()

    img_emb = None
    if image_url:
        img = fetch_image(image_url)
        if img is not None:
            with torch.no_grad():
                inp = _preprocess(img).unsqueeze(0).to(device)
                img_emb = _l2_normalize(_model.encode_image(inp), torch)[0].detach().cpu()

    txt_emb = None
    if caption:
        with torch.no_grad():
            tokens = _tokenizer([caption]).to(device)
            txt_emb = _l2_normalize(_model.encode_text(tokens), torch)[0].detach().cpu()

    return {
        "img_emb": _as_float_list(img_emb) if img_emb is not None else None,
        "txt_emb": _as_float_list(txt_emb) if txt_emb is not None else None,
        "emb_model": f"{EMBED_MODEL}/{EMBED_PRETRAINED}",
        "emb_version": EMB_VERSION,
        "image_url": image_url,
    }


def process_seed_asset_job(job_id: str, asset_id: str, verse_type: str, payload: Dict[str, Any], attempt_count: int):
    # No cached/imported source is assumed to carry AI/ML permission. Preserve
    # the original asset; a separate rights review decides permitted uses.
    raise RuntimeError("source_permission_review_required")

    psycopg = _lazy_psycopg()

    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(UPDATE_SEED_ASSET_PROCESSING_SQL, (str(asset_id),))
            asset_row = fetch_seed_asset_context(cur, str(asset_id))

            image_url = resolve_seed_asset_image_url(asset_row)

            safety_action = "pass"
            safety_reason_codes = set()
            if GOOGLE_VISION_API_KEY and image_url:
                annotation = check_image_safety(image_url, GOOGLE_VISION_API_KEY)
                if annotation:
                    safety_action, safety_codes = evaluate_safety(annotation)
                    safety_reason_codes.update(safety_codes)

            thresh = float(payload.get("thresh") or AESTHETIC_MATCH_THRESH)
            topk = int(payload.get("topk") or AESTHETIC_TOPK)
            feats = compute_seed_asset_embeddings(asset_row)

            img_lit = vec_literal(feats.get("img_emb"))
            txt_lit = vec_literal(feats.get("txt_emb"))
            query_lit = img_lit or txt_lit

            if not query_lit:
                raise Exception("No usable image or text embeddings for seed asset")

            top_aesthetic, top_sim, top_aesthetics, aesthetic_vec = classify_aesthetic(
                cur=cur,
                verse_type=str(verse_type),
                emb_lit=query_lit,
                topk=max(1, topk),
                thresh=float(thresh),
            )

            cur.execute(
                UPSERT_SEED_FEATURES_SQL,
                (
                    str(asset_id),
                    str(verse_type),
                    img_lit,
                    txt_lit,
                    feats["emb_model"],
                    int(feats["emb_version"]),
                    top_aesthetic,
                    top_aesthetics,
                    top_sim,
                ),
            )

            moderation_status = "approved"
            visibility_state = "visible"
            decision_state = "clean"
            note = None
            confidence_scores: Dict[str, Any] = {}
            sorted_reason_codes = sorted(safety_reason_codes)

            if safety_action == "review":
                moderation_status = "review"
                visibility_state = "quarantined"
                decision_state = "pending_review"
                confidence_scores = {"vision_api": 0.7}
                note = f"Flagged by safety scanner: {', '.join(sorted_reason_codes)}"
            elif safety_action == "remove":
                moderation_status = "blocked"
                visibility_state = "removed"
                decision_state = "pending_review"
                confidence_scores = {"vision_api": 1.0}
                note = f"Blocked by safety scanner: {', '.join(sorted_reason_codes)}"

            cur.execute(UPDATE_SEED_ASSET_MODERATION_SQL, (moderation_status, str(asset_id)))
            upsert_moderation_subject_state(
                cur=cur,
                subject_type="seed_asset",
                subject_id=str(asset_id),
                origin_architecture="verse",
                verse_type=str(verse_type),
                owner_user_id=None,
                owner_subaccount_id=None,
                visibility_state=visibility_state,
                decision_state=decision_state,
                reason_codes=sorted_reason_codes,
                confidence_scores=confidence_scores,
            )
            logger.info(
                "Seed asset moderation state synced",
                extra={
                    "extra": {
                        "asset_id": str(asset_id),
                        "verse_type": str(verse_type),
                        "moderation_status": moderation_status,
                        "visibility_state": visibility_state,
                        "decision_state": decision_state,
                    }
                },
            )
            cur.execute(MARK_SEED_ASSET_PROCESSED_SQL, (str(asset_id),))

            promoted_post_id = asset_row.get("promoted_post_id")
            if promoted_post_id:
                try:
                    owner_user_id, owner_subaccount_id = fetch_post_owner_context(cur, int(promoted_post_id))
                    upsert_moderation_subject_state(
                        cur=cur,
                        subject_type="post",
                        subject_id=str(promoted_post_id),
                        origin_architecture="verse",
                        verse_type=str(verse_type),
                        owner_user_id=owner_user_id,
                        owner_subaccount_id=owner_subaccount_id,
                        visibility_state=visibility_state,
                        decision_state=decision_state,
                        reason_codes=sorted_reason_codes,
                        confidence_scores=confidence_scores,
                    )
                except Exception as sync_err:
                    logger.warning(
                        "Promoted post moderation sync failed",
                        extra={
                            "extra": {
                                "asset_id": asset_id,
                                "job_id": job_id,
                                "promoted_post_id": promoted_post_id,
                                "error": str(sync_err),
                            }
                        },
                    )

            if note:
                cur.execute(DONE_SEED_WITH_NOTE_SQL, (note, str(job_id)))
            else:
                cur.execute(DONE_SEED_SQL, (str(job_id),))

            if safety_action == "remove":
                logger.warning(
                    "Seed asset blocked by safety scanner",
                    extra={
                        "extra": {
                            "asset_id": asset_id,
                            "job_id": job_id,
                            "reason_codes": sorted_reason_codes,
                            "attempt_count": attempt_count,
                        }
                    },
                )
            elif safety_action == "review":
                logger.info(
                    "Seed asset flagged for human review",
                    extra={
                        "extra": {
                            "asset_id": asset_id,
                            "job_id": job_id,
                            "reason_codes": sorted_reason_codes,
                            "attempt_count": attempt_count,
                        }
                    },
                )
            else:
                logger.info(
                    "Seed asset processed",
                    extra={"extra": {"asset_id": asset_id, "job_id": job_id, "attempt_count": attempt_count}},
                )


# ---------------- canonical matching helper ----------------

def taste_vec_from_rows(rows, thresh: float = AESTHETIC_MATCH_THRESH) -> str:
    """Build the tracker's taste distribution from the top-k (seed_key, sim) rows.

    The tracker reads `aesthetic_vec`, NOT `top_aesthetic`. Nothing wrote this
    column before 2026-08-29, which left every taste profile stranded on a
    six-key vocabulary that predated the 40-aesthetic set.

    Weight is the margin ABOVE the classification floor, then normalised:

        weight_i = max(0, sim_i - thresh)

    Raw cosine would be wrong here: text-to-image similarities sit in a narrow
    ~0.20-0.40 band, so proportional weighting hands a 0.30 winner and a 0.22
    third place nearly equal shares. Margin-above-floor keeps (0.30, 0.28, 0.22)
    genuinely split at (0.50, 0.40, 0.10) while (0.30, 0.21, 0.20) resolves to a
    decisive (0.91, 0.09, 0.00).

    A vector is emitted even when the label is refused for failing the margin
    gate: an ambiguous post is poor evidence for ONE aesthetic but perfectly good
    evidence of taste across the two it sits between.
    """
    weighted = []
    for r in (rows or []):
        if not r or r[0] is None or r[1] is None:
            continue
        w = float(r[1]) - float(thresh)
        if w > 0:
            weighted.append((str(r[0]), w))
    total = sum(w for _, w in weighted)
    if total <= 0:
        return "{}"
    return json.dumps({k: round(w / total, 6) for k, w in weighted})


def classify_aesthetic(
    cur,
    verse_type: str,
    emb_lit: str,
    topk: int = 3,
    thresh: float = AESTHETIC_MATCH_THRESH,
    margin: float = AESTHETIC_MATCH_MARGIN,
) -> Tuple[Optional[str], Optional[float], List[str], str]:
    """
    Returns:
      top_aesthetic (str or None),
      top_sim (float or None),
      top_aesthetics (list[str], never None)

    TWO GATES, and they answer different questions. The THRESHOLD asks "is this
    close enough to be anything at all"; the MARGIN asks "is it closer to this
    one than to the runner-up". A threshold alone cannot tell a confident match
    from a photo finish, which is how a lower threshold turns into a pile of
    coin-flips. See AESTHETIC_MATCH_MARGIN.

    `top_aesthetics` is now ALWAYS a list. It used to return None when the
    lookup found no rows, and the caller writes that value straight into
    `verse_feed_post_features.top_aesthetics`, which is NOT NULL — so every
    self-verse job (no seeds exist for that verse_type, so zero rows) died with
    a NotNullViolation and the whole pipeline for that verse type was dead from
    the day it shipped.
    """
    try:
        cur.execute(TOPK_CANON_SQL, (emb_lit, verse_type, int(topk)))
        rows = cur.fetchall() or []
        if not rows:
            return (None, None, [], "{}")

        taste_vec = taste_vec_from_rows(rows, thresh)

        # rows: [(seed_key, sim), ...] ordered by descending similarity
        top_key = rows[0][0]
        top_sim = float(rows[0][1]) if rows[0][1] is not None else None
        top_list = [r[0] for r in rows if r and r[0]]

        if top_sim is None:
            return (None, None, top_list, taste_vec)

        if top_sim < float(thresh):
            # Below the floor. The similarity is still returned so the emergent
            # pool and the debug logs can see how close it came.
            return (None, top_sim, top_list, taste_vec)

        # Runner-up gap. With a single canonical there is nothing to be
        # confused with, so the margin is satisfied trivially.
        runner_up = float(rows[1][1]) if len(rows) > 1 and rows[1][1] is not None else None
        if runner_up is not None and (top_sim - runner_up) < float(margin):
            # Ambiguous: two aesthetics fit equally well. Refusing to pick is
            # the honest answer, and the item keeps its embedding, so it is
            # still rankable and still a candidate for emergent discovery.
            return (None, top_sim, top_list, taste_vec)

        return (str(top_key), top_sim, top_list, taste_vec)

    except Exception as e:
        # fail-safe: don't crash the worker just because matching had an issue
        logger.warning("Aesthetic classification failed", extra={"extra": {"error": f"{type(e).__name__}: {str(e)[:200]}", "verse_type": verse_type}})
        return (None, None, [], "{}")


# ---------------- embedding helpers ----------------

def io_bytes(b: bytes):
    import io
    return io.BytesIO(b)


def normalize_media_payload(payload: Dict[str, Any]):
    media = payload.get("media")
    if isinstance(media, str):
        try:
            media = json.loads(media)
        except Exception:
            media = None
    return media


def extract_candidate_image_urls(media) -> List[str]:
    urls: List[str] = []
    if isinstance(media, list):
        cover = None
        for item in media:
            if isinstance(item, dict) and item.get("isCover"):
                cover = item.get("url")
                break
        if cover:
            urls.append(str(cover))

        for item in media:
            if len(urls) >= MAX_IMAGES:
                break
            if not isinstance(item, dict):
                continue
            if item.get("kind") and str(item.get("kind")) != "image":
                continue
            candidate = item.get("url") or item.get("image") or item.get("src")
            if candidate and str(candidate) not in urls:
                urls.append(str(candidate))
    return urls


SCREENABLE_VIDEO = (".mp4", ".webm", ".mov", ".m4v", ".avi", ".mkv")
SCREENABLE_IMAGE = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp")


def extract_screenable_media(media) -> List[Tuple[str, str]]:
    """Keep every attachment, including malformed/unknown ones that need review."""
    if isinstance(media, dict) and "visualMedia" in media:
        media = media["visualMedia"]
    if media is None:
        return []
    if not isinstance(media, list):
        media = [media]
    out = []
    for item in media:
        item = {"url": item} if isinstance(item, str) else item
        item = item if isinstance(item, dict) else {}
        url = str(item.get("url") or item.get("image") or item.get("src") or "")
        declared = str(item.get("kind") or item.get("type") or "").lower()
        lowered = url.lower().split("?")[0]
        if declared.startswith("video") or lowered.endswith(SCREENABLE_VIDEO):
            kind = "video"
        elif declared.startswith("audio") or lowered.endswith((".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac")):
            kind = "audio"
        elif declared.startswith("image") or lowered.endswith(SCREENABLE_IMAGE):
            kind = "image"
        else:
            kind = "unknown"
        out.append((url, kind))
    return out


def record_scanner_event(cur, post_id: int, event_type: str, new_state: Dict[str, Any],
                         reason_codes: List[str], *, subject_type="post") -> None:
    """Leave a trail for an action no person took.

    Without this a scanner removal wrote `moderation_subject_state` and nothing
    else, so the audit view showed no actor and no event — the post was simply
    gone, and the only account of why lived in a log line on a worker nobody
    reads. `actor_type='system'` with a null actor id is the honest record: a
    machine did it, under these reason codes.

    `event_type` uses moderation_events' own vocabulary (auto_removed,
    auto_quarantined, cleared — MOD_EVENT_TYPES in the backend). The content_*
    names belong to privilege_audit_log; the table's CHECK rejects them.

    Fire-and-forget by intention. An audit write that fails must not roll back
    a removal that has already been decided; the removal is the safety-relevant
    half.
    """
    try:
        cur.execute("SAVEPOINT scanner_audit")
        cur.execute(
            """
            INSERT INTO public.moderation_events
              (subject_type, subject_id, event_type, actor_type, actor_id,
               new_state, reason_codes, created_at)
            VALUES (%s, %s, %s, 'system', NULL, %s::jsonb, %s::jsonb, now())
            """,
            (subject_type, str(post_id), event_type, json.dumps(new_state), json.dumps(reason_codes)),
        )
        cur.execute("RELEASE SAVEPOINT scanner_audit")
    except Exception as exc:  # noqa: BLE001
        cur.execute("ROLLBACK TO SAVEPOINT scanner_audit")
        logger.error("Could not record a scanner audit event",
                     extra={"extra": {"post_id": post_id, "error": str(exc)}})


def fetch_verse_governance(cur, verse_type: str) -> Optional[Dict[str, Any]]:
    """The Verse's stored governance, for the content tier. None for Main."""
    if not verse_type or verse_type in ("main", "none"):
        return None
    try:
        cur.execute(
            "SELECT governance FROM public.verses WHERE verse_id::text=%s OR slug=%s LIMIT 1",
            (verse_type, verse_type),
        )
        row = cur.fetchone()
        return (row[0] if row else None) or None
    except Exception as exc:  # noqa: BLE001
        # An unreadable Verse must not silently become permissive. Returning
        # None resolves to STANDARD, which is the strict tier.
        logger.error("Could not read Verse governance; treating as STANDARD",
                     extra={"extra": {"verse_type": verse_type, "error": str(exc)}})
        return None


def post_source_revision(post) -> str:
    media = post.get("media")
    text = post.get("text_content") or ""
    if isinstance(media, dict) and media.get("caption"):
        text = "\n".join(str(value) for value in (text, media["caption"]) if value)
    urls = [url for url, _ in extract_screenable_media(media)]
    # Ordered mirror of recipePublicationText.js. Only public author prose is
    # bound: never source/config code, recipe identifiers or Resource ids.
    fields = {
        "reader": ["title", "excerpt", "topic", "sourceLabel"],
        "collectionAtlas": ["title", "note", "sectionLabel", "tags", "sourceLabel", "sourceUrl", "credit"],
        "discoveryLoop": ["title", "caption", "promptLabel", "dropLabel", "tags", "moodTags", "interestTags", "sourceLabel", "sourceUrl", "credit"],
        "showcase": ["title", "statement", "medium", "year", "series", "credits", "client", "location", "dimensions", "processNote"],
    }
    metadata = post.get("metadata") or {}
    tags = metadata.get("vibeTags") if isinstance(metadata, dict) else None
    prose = [value for value in tags if isinstance(value, str) and value] if isinstance(tags, list) else []
    for namespace, keys in fields.items():
        recipe = metadata.get(namespace) if isinstance(metadata, dict) else None
        if not isinstance(recipe, dict):
            continue
        for key in keys:
            value = recipe.get(key)
            for part in (value if isinstance(value, list) else [value]):
                if isinstance(part, str) and part:
                    prose.append(part)
    parts = [text, urls]
    if prose:
        parts.append(prose)
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False,
                                    separators=(",", ":")).encode("utf-8")).hexdigest()


def moderation_post_snapshot(cur, post_id, *, lock=False):
    # The worker's DB identity is authorized to moderate private/held posts.
    # This function is never used to authorize a public embedding or byte route.
    cur.execute("""SELECT to_jsonb(p), p.xmin::text FROM public.rora_posts p
                   WHERE p.id=%s AND NOT public.account_is_hidden(p.user_id)"""
                + (" FOR UPDATE OF p" if lock else ""), (post_id,))
    row = cur.fetchone()
    if not row:
        return None
    cur.execute("""SELECT to_jsonb(m) FROM public.moderation_subject_state m
                   WHERE subject_type='post' AND subject_id=%s"""
                + (" FOR UPDATE" if lock else ""), (str(post_id),))
    state = cur.fetchone()
    return {"post": row[0], "revision": row[1], "state": state[0] if state else None}


def release_publication_hold(cur, post_id: int, *, snapshot=None, verdict=None) -> bool:
    # Called only inside the apply transaction, with the source and state locked
    # and compared to the pre-scan snapshot. Old callers cannot infer a pass.
    if not snapshot or not verdict or verdict.get("action") != "pass":
        return False
    post, state = snapshot["post"], snapshot.get("state") or {}
    gate = (state.get("metadata") or {}).get("publicationGate") or {}
    checks = gate.get("checks") or {}
    media = extract_screenable_media(post.get("media"))
    if (not media or verdict.get("completed") != len(media)
            or checks.get("sourceRevision") != post_source_revision(post)
            or (post.get("metadata") or {}).get("moderationGate") != gate
            or gate.get("hold") is not True
            or gate.get("reasonCodes") or gate.get("operationalError") == "gate_error"
            or gate.get("holdReason") not in ("uncertain_result", "provider_unavailable", "unsupported_format")
            or checks.get("policy", {}).get("active") is not True
            or checks.get("hardPolicy", {}).get("ran") is not True
            or "enabled" not in checks.get("text", {})
            or checks.get("text", {}).get("hits", 0) != 0
            or checks.get("media", {}).get("required") is not True):
        return False
    cur.execute("""
        UPDATE public.moderation_subject_state
           SET visibility_state='visible', decision_state='clean', updated_at=now()
         WHERE subject_type='post' AND subject_id=%s
           AND decision_state='pending_review' AND visibility_state='soft_hidden'
           AND actioned_by IS NULL AND metadata->'publicationGate'=%s::jsonb
        """, (str(post_id), json.dumps(gate)))
    return cur.rowcount > 0


def resolve_screening_target(url, owner_id):
    """Resolve a current subject's registered object; never fetch its public URL.

    Reuse the strict database reference matcher, including trusted origins and
    alias contradictions. A match is moderation access only, not public serving
    authority. Unknown/external references stay with a human reviewer.
    """
    if not url or not SUPABASE_URL:
        return None
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute("""
            SELECT o.bucket,o.object_key,st.mime_type,st.sha256
            FROM public.media_reference_keys_v1(%s::jsonb) k
            JOIN public.owned_media_objects o USING(bucket,object_key)
            JOIN public.media_upload_stages st ON st.object_id=o.id AND st.status='published'
            JOIN public.media_storage_fences f ON f.bucket=o.bucket AND f.object_key=o.object_key
            WHERE o.owner_user_id=%s AND o.deleted_at IS NULL AND f.state='live'
            LIMIT 2
            """, (json.dumps(url), owner_id))
        rows = cur.fetchall()
    if len(rows) != 1:
        return None
    bucket, key, mime, digest = rows[0]
    if not bucket or not key or not mime:
        return None
    # The provider transport converts this internal reference to an authenticated
    # Storage GET. Nothing is made public or sent to the browser.
    target = SUPABASE_URL.rstrip("/") + "/storage/v1/object/public/" + quote(bucket, safe="") + "/" + quote(key, safe="/")
    return {"url": target, "kind": mime.split("/")[0], "sha256": digest}


def human_approval_covers_job(subject_type, subject_id, job):
    """True when a person approved this subject after the job was queued.

    The portal's clear records `humanClearedAt` and, unlike remove and restore,
    leaves actioned_by empty. A job queued before that approval (a retry, or
    one the stale-claim reaper re-queued) concerns content the person already
    saw, so its late result must not re-hold it. A job queued afterwards, such
    as an edit that added media, is new content and is still screened. An
    unreadable marker means screen it.
    """
    if not job:
        return False
    psycopg = _lazy_psycopg()
    try:
        with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
            cur.execute("""
                SELECT (s.metadata->>'humanClearedAt')::timestamptz >= j.created_at
                FROM public.moderation_media_jobs j
                JOIN public.moderation_subject_state s ON s.subject_type=%s AND s.subject_id=%s
                WHERE j.id=%s AND s.metadata ? 'humanClearedAt'
                """, (subject_type, str(subject_id), job[0]))
            row = cur.fetchone()
    except Exception:  # noqa: BLE001
        return False
    return bool(row and row[0])


def screen_post_for_publication(post_id, *, job=None):
    """Both existing queues share one whole-post assessment and fenced apply.

    No provider call holds DB locks. The transaction then locks and compares the
    source and moderation state; an edit, deletion, human action or competing
    result invalidates this assessment. A retry scans the current whole subject.
    """
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        snapshot = moderation_post_snapshot(cur, post_id)
    if not snapshot:
        return {"action": "skipped", "reason": "source_unavailable"}
    if human_approval_covers_job("post", post_id, job):
        return {"action": "skipped", "reason": "human_decision_preserved"}
    state = snapshot.get("state") or {}
    if (state.get("actioned_by") is not None or state.get("decision_state") == "actioned"
            or state.get("visibility_state") in ("quarantined", "removed")):
        # A failed case RPC must not roll back removal. Retrying only the case
        # handoff recovers it without rescanning or changing the human decision.
        suspected = set(state.get("reason_codes") or []) & {"csam_match", "csam_suspected_derived", "csam_uncertain"}
        if state.get("actioned_by") is None and suspected:
            with psycopg.connect(DATABASE_URL, autocommit=False) as conn, conn.cursor() as cur:
                current = moderation_post_snapshot(cur, post_id, lock=True)
                if current != snapshot:
                    return {"action": "stale", "reason": "source_or_decision_changed"}
                reference = open_derived_child_safety_case(cur, post_id, sorted(suspected))
                if not reference:
                    return {"action": "stale", "reason": "safety_case_pending"}
        return {"action": "skipped", "reason": "already_decided"}
    post = snapshot["post"]
    attachments = extract_screenable_media(post.get("media"))
    if not attachments:
        return {"action": "skipped", "reason": "no_media"}
    # Unknown and over-budget subjects stay held for a person, never truncated.
    verdict = {"action": "pass", "reasonCodes": [], "opensChildSafetyCase": False,
               "completed": 0, "scanned": 0}
    targets = []
    if len(attachments) > 16:
        verdict["action"] = "manual"
        verdict["reasonCodes"] = ["awaiting_manual_review"]
    else:
        for url, kind in attachments:
            target = resolve_screening_target(url, post.get("user_id"))
            targets.append(target)
            result = (safety_providers.screen_media(target["url"], target["kind"])
                      if target else {"action": "manual", "reasonCodes": ["screening_unavailable"]})
            action = result.get("action") if isinstance(result, dict) else None
            if action not in safety_providers.ACTION_PRIORITY:
                result, action = {"reasonCodes": ["screening_unavailable"]}, "review"
            verdict["action"] = safety_providers.strongest(verdict["action"], action)
            verdict["reasonCodes"] = sorted(set(verdict["reasonCodes"] + (result.get("reasonCodes") or [])))
            verdict["opensChildSafetyCase"] |= result.get("opensChildSafetyCase") is True
            verdict["completed"] += int(action == "pass")
            verdict["scanned"] += 1
    decided = content_tier.apply_tier(verdict["action"], verdict["reasonCodes"], content_tier.resolve_tier(None))
    verdict.update(action=decided["action"], reasonCodes=decided["reasonCodes"])
    if targets and targets != [resolve_screening_target(url, post.get("user_id")) for url, _ in attachments]:
        return {"action": "stale", "reason": "media_source_changed"}
    with psycopg.connect(DATABASE_URL, autocommit=False) as conn, conn.cursor() as cur:
        current = moderation_post_snapshot(cur, post_id, lock=True)
        if current != snapshot:
            return {"action": "stale", "reason": "source_or_decision_changed"}
        if job:
            cur.execute("SELECT status, claimed_by, attempts FROM moderation_media_jobs WHERE id=%s FOR UPDATE", (job[0],))
            if cur.fetchone() != ("claimed", WORKER_ID, job[1]):
                return {"action": "stale", "reason": "claim_lost"}
        if verdict["action"] == "pass" and not verdict["opensChildSafetyCase"]:
            verdict["released"] = release_publication_hold(cur, post_id, snapshot=current, verdict=verdict)
            if verdict["released"]:
                record_scanner_event(cur, post_id, "cleared",
                                     {"visibility_state": "visible", "decision_state": "clean"}, [])
        else:
            remove = verdict["action"] == "remove"
            visibility, decision = ("removed", "actioned") if remove else ("quarantined", "pending_review")
            changed = upsert_moderation_subject_state(
                cur, post_id=post_id, origin_architecture="verse" if post.get("verse_type") else "main",
                verse_type=post.get("verse_type"), owner_user_id=post.get("user_id"),
                owner_subaccount_id=post.get("verse_subaccount_id"), visibility_state=visibility,
                decision_state=decision, reason_codes=verdict["reasonCodes"] or ["awaiting_manual_review"])
            if changed:
                record_scanner_event(cur, post_id, "auto_removed" if remove else "auto_quarantined",
                                     {"visibility_state": visibility, "decision_state": decision}, verdict["reasonCodes"])
                if verdict["opensChildSafetyCase"]:
                    verdict["casePending"] = not bool(open_derived_child_safety_case(cur, post_id, verdict["reasonCodes"]))
        if job and not verdict.get("casePending"):
            cur.execute(MEDIA_DONE_SQL, ("done", json.dumps(verdict), job[0], WORKER_ID, job[1]))
    if verdict.get("casePending"):
        return {"action": "stale", "reason": "safety_case_pending"}
    return verdict


def open_derived_child_safety_case(cur, post_id: int, reason_codes: List[str], *, subject_type="post") -> Optional[str]:
    """Put a suspected child-safety matter in front of an operator.

    Called when the CSAM axis fires. In derived mode that is a suspicion raised
    from a general sexual-content classifier, NOT a determination and NOT a
    report to anybody — `open_child_safety_case_v1` only creates the internal
    case, and `external_report_status` stays `not_reported` until a named
    operator records a real referral.

    The assessment reference points at the post, never at the material. Nothing
    here copies bytes, filenames or descriptions into the case.
    """
    actor = os.environ.get("RORA_SAFETY_SYSTEM_ACTOR_ID", "").strip()
    if not actor:
        # Without a configured system operator the function would refuse with
        # `safety_operator_required`. Log loudly: the content is still removed
        # by the caller, but nobody has been told to look at it.
        logger.error(
            "CSAM axis fired with no RORA_SAFETY_SYSTEM_ACTOR_ID configured; "
            "content is actioned but no child-safety case was opened",
            extra={"extra": {"post_id": post_id, "reason_codes": reason_codes}},
        )
        return None
    try:
        cur.execute("SAVEPOINT scanner_case")
        # A duplicate attachment job must not reopen a case a human resolved.
        # Further assessment of this same subject is then the human workflow.
        cur.execute("""SELECT case_reference FROM public.child_safety_cases
                       WHERE subject_type=%s AND subject_id=%s
                         AND assessment_ref LIKE 'automated:%%'
                       ORDER BY opened_at DESC LIMIT 1""", (subject_type, str(post_id)))
        existing = cur.fetchone()
        if existing:
            cur.execute("RELEASE SAVEPOINT scanner_case")
            return existing[0]
        cur.execute(
            "SELECT public.open_child_safety_case_v1(%s::uuid,%s,%s,%s) AS case_reference",
            (actor, subject_type, str(post_id), f"automated:{','.join(reason_codes)}"),
        )
        reference = cur.fetchone()[0]
        cur.execute("RELEASE SAVEPOINT scanner_case")
        logger.warning("Child-safety case opened from an automated signal",
                       extra={"extra": {"post_id": post_id, "case_reference": reference,
                                        "reason_codes": reason_codes}})
        return reference
    except Exception as exc:  # noqa: BLE001
        cur.execute("ROLLBACK TO SAVEPOINT scanner_case")
        logger.error("Could not open a child-safety case",
                     extra={"extra": {"post_id": post_id, "error": str(exc)}})
        return None


def fetch_image(url: str):
    requests, PIL = _lazy_requests_pil()
    Image = PIL.Image
    try:
        r = requests.get(url, timeout=15)
        if r.status_code != 200:
            logger.warning("Image fetch failed", extra={"extra": {"status_code": r.status_code}})
            return None
        img = Image.open(io_bytes(r.content)).convert("RGB")
        return img
    except Exception as e:
        logger.warning("Image fetch exception", extra={"extra": {"error_type": type(e).__name__}})
        return None


def compute_post_embeddings(payload: Dict[str, Any]) -> Dict[str, Any]:
    load_model()

    torch, _ = _lazy_torch_openclip()
    device = _get_device()

    media = normalize_media_payload(payload)
    urls = extract_candidate_image_urls(media)

    caption = str(payload.get("caption") or "").strip()

    img_emb = None
    img_embs = []
    for u in urls:
        img = fetch_image(u)
        if img is None:
            continue
        with torch.no_grad():
            inp = _preprocess(img).unsqueeze(0).to(device)
            emb = _l2_normalize(_model.encode_image(inp), torch)[0].detach().cpu()
            img_embs.append(emb)

    if img_embs:
        img_emb = _l2_normalize(torch.stack(img_embs, dim=0).mean(dim=0), torch)

    txt_emb = None
    if caption:
        with torch.no_grad():
            tokens = _tokenizer([caption]).to(device)
            txt_emb = _l2_normalize(_model.encode_text(tokens), torch)[0].detach().cpu()

    return {
        "img_emb": _as_float_list(img_emb) if img_emb is not None else None,
        "txt_emb": _as_float_list(txt_emb) if txt_emb is not None else None,
        "emb_model": f"{EMBED_MODEL}/{EMBED_PRETRAINED}",
        "emb_version": EMB_VERSION,
    }


def vec_literal(arr: Optional[List[float]]) -> Optional[str]:
    if not arr:
        return None
    return "[" + ",".join(f"{float(x):.6f}" for x in arr) + "]"


# ---------------- optional poller (debug only) ----------------

def run_forever(poll_interval_sec: float = 1.0):
    assert_legal_release_ready()
    if not DATABASE_URL:
        logger.warning("Poller disabled", extra={"extra": {"reason": "no DATABASE_URL"}})
        return
    logger.info("Poller starting", extra={"extra": {"worker_id": WORKER_ID}})
    while True:
        loop_started = time.time()
        try:
            process_queue(
                max_jobs=3,
                max_seconds=25.0,
                authorization=(f"Bearer {AUTH_TOKEN}" if AUTH_TOKEN else None),
            )
        except Exception as e:
            logger.error("Poller loop error", extra={"extra": {"error": str(e)}})
            # A worker that is running and failing every batch must not read as
            # a worker that is not running. `process_queue` never returned, so
            # it wrote no row; this one records the attempt as failed.
            _record_worker_run(loop_started, 0, 0, 1, failed=True)
        time.sleep(max(1.0, float(poll_interval_sec)))


if __name__ == "__main__":
    if RUN_POLLER:
        run_forever()
    else:
        logger.info("RUN_POLLER is false; start with uvicorn to use the HTTP API")
