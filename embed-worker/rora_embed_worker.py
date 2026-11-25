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
import hmac
import logging
import uuid
import traceback
from typing import Any, Dict, List, Optional, Tuple
from datetime import date, datetime, timedelta
from urllib.parse import quote

import content_tier
import media_assessment
import media_policy
import media_result
import safety_providers
from media_dispatch import MediaDispatcher
from seed_drain import SeedDrainer, failure_action, should_process
from screening_store import JobResultScreeningStore, PgScreeningStore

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
MEDIA_DISPATCH_ON_STARTUP = os.environ.get("RORA_MEDIA_DISPATCH_ON_STARTUP", "1").strip().lower() in ("1", "true", "yes", "on")
# Pexels seed images (owner, 12 Nov 2026): drained in the background on startup and on every /process wake.
SEED_DRAIN_ON_STARTUP = os.environ.get("RORA_SEED_DRAIN_ON_STARTUP", "1").strip().lower() in ("1", "true", "yes", "on")
SEED_DRAIN_BATCH = int(os.environ.get("RORA_SEED_DRAIN_BATCH", "8"))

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

# Process start, recorded on every media-safety result (`timings.workerBootAt`)
# so a cold start is visible in the latency record rather than folded into it.
WORKER_BOOT_AT = time.time()

if not GOOGLE_VISION_API_KEY:
    logger.warning("GOOGLE_VISION_API_KEY not set - image safety scanning disabled")

# ---------------- app + model cache ----------------

app = FastAPI()

_model = None
_preprocess = None
_tokenizer = None
_device = None  # computed lazily


def _check_auth(auth_header: Optional[str]):
    # PS-SEC-INFRA-045: fail CLOSED. A worker without its bearer token refuses
    # every protected route instead of serving it to anyone; the token is
    # compared in constant time and never logged.
    if not AUTH_TOKEN:
        raise HTTPException(status_code=503, detail="Worker authentication is not configured")
    if not auth_header:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    token = auth_header[len("Bearer "):].strip() if auth_header.startswith("Bearer ") else auth_header.strip()
    if not hmac.compare_digest(token.encode("utf-8"), AUTH_TOKEN.encode("utf-8")):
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
    if DATABASE_URL and MEDIA_DISPATCH_ON_STARTUP:
        # A worker woken from sleep drains anything already due.
        media_dispatcher().wake("startup")
    if DATABASE_URL and SEED_DRAIN_ON_STARTUP:
        # Pexels images queued while the worker slept (and the backlog from 9 Sep) start at once.
        seed_drainer().wake("startup")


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
        # Counts only: Pexels seed drain progress since this process started.
        "seed_drain": dict(_SEED_DRAINER.stats) if _SEED_DRAINER is not None else None,
    }


@app.get("/debug/imports")
def debug_imports(authorization: Optional[str] = Header(default=None)):
    # PS-SEC-INFRA-045: diagnostics only behind the worker's bearer check.
    _check_auth(authorization)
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
def debug_sys(authorization: Optional[str] = Header(default=None)):
    _check_auth(authorization)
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
def scan_media(max_jobs: int = 8, max_seconds: float = 20.0, authorization: Optional[str] = Header(default=None)):
    """The recovery sweeper: drain due jobs now, then hand the rest to the lanes.

    The API's 60 s essential tick calls this. It claims only jobs whose
    `available_at` has passed, so a video operation still running is not
    polled early, and it answers within its time budget (the tick aborts at
    30 s). Anything left is drained in the background by the dispatcher.
    `errors` counts only real failures; the tick treats any as an outage.
    """
    _check_auth(authorization)
    try:
        counts = process_media_scan_jobs(max_jobs=max_jobs, max_seconds=max_seconds)
    except Exception as e:
        logger.error("scan-media failed", exc_info=True)
        raise HTTPException(status_code=500, detail=f"scan-media failed: {type(e).__name__}")
    if DATABASE_URL:
        dispatcher = media_dispatcher()
        dispatcher.wake("scan-media")
        for lane, delay in (counts.get("nextDueSeconds") or {}).items():
            dispatcher.schedule(lane, delay)  # e.g. the next poll of a running video operation
    return {"ok": True, **counts, "worker_id": WORKER_ID}


@app.post("/moderation/dispatch", status_code=202)
def moderation_dispatch(authorization: Optional[str] = Header(default=None)):
    """Wake the bounded media lanes; returns at once.

    The API calls this after an admission or job insert commits. Nothing in
    the request is trusted beyond "there may be work": the lanes claim from the
    database, which remains the only source of what to scan.
    """
    _check_auth(authorization)
    if not DATABASE_URL:
        raise HTTPException(status_code=503, detail="DATABASE_URL not set")
    dispatcher = media_dispatcher()
    dispatcher.wake("dispatch")
    return {"accepted": True, "worker_id": WORKER_ID, "lanes": dispatcher.stats()}


@app.get("/moderation/capabilities")
def moderation_capabilities(authorization: Optional[str] = Header(default=None)):
    """What this worker can screen right now. Names and states only, never secrets."""
    _check_auth(authorization)
    policy = media_policy.resolve_policy(None)
    if DATABASE_URL:
        try:
            policy = current_policy()
        except Exception as e:  # noqa: BLE001 - capability status must still answer
            logger.warning("Active policy unreadable for capability report",
                           extra={"extra": {"error_type": type(e).__name__}})
    report = safety_providers.capability_report(policy)
    return {"ok": True, "worker_id": WORKER_ID, "workerBootAt": media_result.iso(WORKER_BOOT_AT),
            "policy": {k: policy.get(k) for k in ("active", "versionId", "version", "mappingVersion",
                                                   "required", "unknownRequired")},
            **report,
            "dispatch": media_dispatcher().stats() if DATABASE_URL else None,
            "admissionLedger": _table_exists("media_admissions") if DATABASE_URL else None,
            "screeningResults": _table_exists("media_screening_results") if DATABASE_URL else None}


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
                # Only a post with an active hold and no queued media job is
                # screened here; a visible post is never re-screened as a side
                # effect of an embedding job.
                review = screen_post_from_embedding(int(post_id))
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

    # The moderation media queue shares this process (same credentials, same
    # outbound network) but no longer this request: the bounded lanes drain it
    # in the background, so an embedding batch never waits on a provider.
    try:
        media_dispatcher().wake("process")
    except Exception as e:  # noqa: BLE001 - a wake failure must not fail the embedding batch
        logger.error("media dispatch wake failed", extra={"extra": {"error_type": type(e).__name__}})
    # Pexels seed images: the scrapper's nightly wake lands here. Drained in the background, never in this request.
    try:
        seed_drainer().wake("process")
    except Exception as e:  # noqa: BLE001 - a wake failure must not fail the embedding batch
        logger.error("seed drain wake failed", extra={"extra": {"error_type": type(e).__name__}})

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
# `moderation_media_jobs` carries every media subject: posts, messages,
# profiles and anything admitted through `media_admissions`.
#
# CLAIMS ARE ATOMIC AND PER SUBJECT. Claimers serialize on one transaction-level
# advisory lock (safe through the transaction pooler), and each claim takes at
# most one job per subject and none for a subject that already has a claimed
# job. Two lanes, the sweeper and a second replica therefore never scan the same
# subject at once, and a subject's sibling jobs wait for its decision instead of
# re-scanning it (the old N² rescan). Attempts are incremented on claim, so a job
# that crashes the worker still counts its try.

MEDIA_JOB_COLUMNS = ("id", "subject_type", "subject_id", "media_url", "media_type", "verse_type",
                     "channel_key", "user_id", "subaccount_id", "attempts", "created_at", "claimed_at")

MEDIA_CLAIM_LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtextextended('rora-media-claim', 0))"

CLAIM_MEDIA_BATCH_SQL = """
with locked as (
  select j.id, j.subject_type, j.subject_id, j.created_at
  from moderation_media_jobs j
  where j.status = 'pending' and j.available_at <= now()
    and (%(video)s::boolean is null or (coalesce(j.media_type, '') = 'video') = %(video)s::boolean)
    /*ADMISSION_FILTER*/
    and not exists (select 1 from moderation_media_jobs c
                     where c.subject_type = j.subject_type and c.subject_id = j.subject_id
                       and c.status = 'claimed')
  order by j.created_at asc, j.id asc
  limit %(window)s
  for update of j skip locked
), one_per_subject as (
  select distinct on (subject_type, subject_id) id, created_at
  from locked
  order by subject_type, subject_id, created_at, id
), chosen as (
  select id from one_per_subject order by created_at, id limit %(limit)s
)
update moderation_media_jobs j
set status = 'claimed',
    attempts = j.attempts + 1,
    claimed_at = now(),
    claimed_by = %(worker)s,
    updated_at = now()
from chosen
where j.id = chosen.id
returning j.id, j.subject_type, j.subject_id, j.media_url, j.media_type,
          j.verse_type, j.channel_key, j.user_id, j.subaccount_id, j.attempts, j.created_at, j.claimed_at;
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

# A provider still working (a Video Intelligence operation in flight) is not a
# failed attempt: the job goes back with the attempt returned and a short delay.
# Its partial result (including the fallback operation store) is merged, never
# replaced.
MEDIA_REQUEUE_PENDING_SQL = """
update moderation_media_jobs
set status = 'pending', attempts = greatest(attempts - 1, 0), claimed_by = null, claimed_at = null,
    available_at = now() + (%s * interval '1 second'), last_error = null,
    result = coalesce(result, '{}'::jsonb) || %s::jsonb, updated_at = now()
where id = %s and status='claimed' and claimed_by=%s and attempts=%s;
"""

# A transient provider failure on a held subject: retried with backoff, the
# attempt spent. At the attempt limit the assessment holds for a person instead.
MEDIA_RETRY_FAILURE_SQL = """
update moderation_media_jobs
set status = case when attempts >= 3 then 'failed' else 'pending' end,
    claimed_by = null, claimed_at = null,
    available_at = now() + (interval '2 minutes' * attempts),
    last_error = %s, result = coalesce(result, '{}'::jsonb) || %s::jsonb, updated_at = now()
where id = %s and status='claimed' and claimed_by=%s and attempts=%s;
"""

MEDIA_REAP_SQL = """
update moderation_media_jobs
set status = case when attempts >= 3 then 'failed' else 'pending' end,
    claimed_by = null, claimed_at = null, updated_at = now()
where status = 'claimed' and claimed_at < now() - (%s * interval '1 minute');
"""


def _connect(autocommit: bool = True):
    return _lazy_psycopg().connect(DATABASE_URL, autocommit=autocommit)


_catalog_cache: Dict[str, Tuple[bool, float]] = {}


def _catalog_check(key: str, sql: str, args: tuple, ttl: float = 60.0) -> bool:
    cached = _catalog_cache.get(key)
    if cached and time.time() - cached[1] < ttl:
        return cached[0]
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(sql, args)
        value = bool(cur.fetchone()[0])
    _catalog_cache[key] = (value, time.time())
    return value


def reset_catalog_cache() -> None:
    """Forget what the database provides (a new connection identity, a migration)."""
    _catalog_cache.clear()


def _table_exists(name: str, ttl: float = 60.0) -> bool:
    """Whether an object from a pending migration exists yet (cached briefly)."""
    return _catalog_check(f"table:{name}", "SELECT to_regclass(%s) IS NOT NULL", (f"public.{name}",), ttl)


def _column_exists(table: str, column: str) -> bool:
    return _catalog_check(f"column:{table}.{column}", """
        SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass(%s)
                        AND attname = %s AND NOT attisdropped)""", (f"public.{table}", column))


#: The database's worker interface (MEDIA_SAFETY_2026-10-06_08). When it exists
#: the worker claims, decides and fails admission jobs ONLY through it, which is
#: also everything the least-privilege role `rora_media_worker` may do.
ADMISSION_FUNCTIONS = {
    "claim": "public.media_safety_claim_jobs_v1(text,integer,text[])",
    "fail": "public.media_safety_fail_job_v1(bigint,text,integer,text,integer,integer)",
    "apply": "public.media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)",
    "policy": "public.media_safety_active_policy_v1()",
}
#: media_safety_fail_job_v1's own default; the worker holds for a person at the same count.
FUNCTION_MAX_ATTEMPTS = 8


def _function_exists(signature: str) -> bool:
    return _catalog_check(f"fn:{signature}", "SELECT to_regprocedure(%s) IS NOT NULL", (signature,))


def admission_functions_available() -> bool:
    return all(_function_exists(signature) for signature in ADMISSION_FUNCTIONS.values())


def legacy_queue_privileged() -> bool:
    """Whether this connection may run the legacy direct-SQL queue paths.

    The least-privilege worker role has no table access; under it only the
    admission functions run, and the legacy per-URL queue is left to a worker
    connected with the owner identity.
    """
    return _catalog_check("priv:legacy", """
        SELECT has_table_privilege('public.moderation_media_jobs', 'SELECT')
           AND has_table_privilege('public.moderation_media_jobs', 'UPDATE')
           AND has_table_privilege('public.moderation_subject_state', 'UPDATE')""", ())


def current_policy() -> Dict[str, Any]:
    with _connect() as conn, conn.cursor() as cur:
        if _function_exists(ADMISSION_FUNCTIONS["policy"]):
            cur.execute("SELECT public.media_safety_active_policy_v1()")
            row = cur.fetchone()
            found = row[0] if row else None
            if not isinstance(found, dict) or not found.get("id"):
                return media_policy.resolve_policy(None)
            block = found.get("mediaSafety") if isinstance(found.get("mediaSafety"), dict) else {}
            return media_policy.resolve_policy((found["id"], found.get("version"), {"mediaSafety": block} if block else {}))
        return media_policy.read_active_policy(cur)


def screening_store_for(job_id: Optional[int]):
    """The persistent store for provider answers and video operations."""
    if _table_exists("media_screening_results"):
        return PgScreeningStore(_connect)
    if job_id is not None:
        return JobResultScreeningStore(_connect, int(job_id))
    return None


def active_specialist_capabilities(policy: Dict[str, Any]) -> List[str]:
    return [cap for cap, adapter in safety_providers.providers().specialists.items()
            if adapter.activation(policy)["active"]]


CLAIM_ADMISSION_JOBS_SQL = "SELECT j FROM public.media_safety_claim_jobs_v1(%s, %s, %s::text[]) AS j"
FAIL_JOB_SQL = "SELECT public.media_safety_fail_job_v1(%s::bigint, %s::text, %s::int, %s::text, %s::int, %s::int)"
LANE_CLASSES = {"video": ["video"], "image": ["image", "animated_image"]}


def claim_admission_jobs(limit: int, lane: Optional[str] = None) -> List[Dict[str, Any]]:
    """Admission jobs through media_safety_claim_jobs_v1 (atomic, one claimed job per subject)."""
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(CLAIM_ADMISSION_JOBS_SQL, (WORKER_ID, int(limit), LANE_CLASSES.get(lane) if lane else None))
        payloads = [row[0] for row in cur.fetchall() or []]
    claimed_at = time.time()
    rows = []
    for payload in payloads:
        objects = payload.get("objects") if isinstance(payload.get("objects"), list) else []
        rows.append({
            "id": int(payload["jobId"]), "attempts": int(payload["attempt"]),
            "subject_type": payload.get("subjectType"), "subject_id": str(payload.get("subjectId")),
            "media_url": f"admission:{payload.get('admissionId')}",
            "media_type": "video" if any((o or {}).get("class") == "video" for o in objects) else None,
            "verse_type": None, "channel_key": None, "user_id": payload.get("ownerUserId"), "subaccount_id": None,
            "created_at": payload.get("admittedAt"), "claimed_at": claimed_at, "via": "function",
            "admission": {"id": payload.get("admissionId"), "subject_type": payload.get("subjectType"),
                          "subject_id": str(payload.get("subjectId")), "revision": payload.get("revision"),
                          "owner_user_id": payload.get("ownerUserId"), "state": "checking",
                          "required_capabilities": payload.get("requiredCapabilities") or [], "objects": objects,
                          "policy_version_id": payload.get("policyVersionId"),
                          "mapping_version": payload.get("mappingVersion"), "human_decision": None},
        })
    return rows


def claim_legacy_jobs(limit: int, lane: Optional[str] = None, *, exclude_admissions: bool = False) -> List[Dict[str, Any]]:
    video = None if lane is None else (lane == "video")
    sql = CLAIM_MEDIA_BATCH_SQL.replace("/*ADMISSION_FILTER*/", "and j.admission_id is null" if exclude_admissions else "")
    with _connect(autocommit=False) as conn:
        with conn.cursor() as cur:
            cur.execute(MEDIA_REAP_SQL, (10,))
            cur.execute(MEDIA_CLAIM_LOCK_SQL)
            cur.execute(sql, {"video": video, "window": max(16, limit * 4), "limit": limit, "worker": WORKER_ID})
            rows = cur.fetchall() or []
        conn.commit()
    return [dict(zip(MEDIA_JOB_COLUMNS, row)) for row in rows]


def claim_media_jobs(limit: int, lane: Optional[str] = None) -> List[Dict[str, Any]]:
    if not DATABASE_URL:
        return []
    limit = int(max(1, min(limit, 50)))
    function_mode = admission_functions_available()
    rows = claim_admission_jobs(limit, lane) if function_mode else []
    remaining = limit - len(rows)
    if remaining > 0 and legacy_queue_privileged():
        rows += claim_legacy_jobs(remaining, lane, exclude_admissions=function_mode
                                  and _column_exists("moderation_media_jobs", "admission_id"))
    if not rows:
        # CS6-PRESEND-1 part B: prescreens run only when the lane has no real work (lowest priority).
        rows = claim_prescreen_jobs(limit, lane)
    return rows


# ---------------- prescreen (CS6-PRESEND-1 part B, migration 23) ----------------
# A stage stored before Send and cleared by L1 is screened for its owner while the user is still composing. The
# provider's answer goes into the same per-owner store the subject's screening reads (media_screening_results), so
# after Send the subject is decided at once. A prescreen DECIDES NOTHING: it never reads or writes an admission, a
# subject, a moderation state, a release, a hold or a notice. Its failure changes nothing (fail closed as today).

CLAIM_PRESCREEN_SQL = "SELECT j FROM public.claim_media_prescreen_v1(%s, %s, %s::text[]) AS j"
FINISH_PRESCREEN_SQL = "SELECT public.finish_media_prescreen_v1(%s::bigint, %s::text, %s::text, %s::text)"


def prescreen_available() -> bool:
    return _function_exists("public.claim_media_prescreen_v1(text,integer,text[])")


def claim_prescreen_jobs(limit: int, lane: Optional[str] = None) -> List[Dict[str, Any]]:
    """Queued prescreens of this lane's classes; never an error for the real lanes."""
    try:
        if not prescreen_available():
            return []
        with _connect() as conn, conn.cursor() as cur:
            cur.execute(CLAIM_PRESCREEN_SQL, (WORKER_ID, int(max(1, min(limit, 20))), LANE_CLASSES.get(lane) if lane else None))
            payloads = [row[0] for row in cur.fetchall() or []]
    except Exception:  # noqa: BLE001 - a prescreen problem must never stall real work
        logger.warning("Prescreen claim unavailable")
        return []
    claimed_at = time.time()
    return [{
        "id": int(p["jobId"]), "attempts": int(p.get("attempt") or 1), "via": "prescreen",
        "subject_type": "prescreen", "subject_id": str(p["jobId"]), "media_url": f"prescreen:{p['jobId']}",
        "media_type": "video" if p.get("class") == "video" else None, "verse_type": None, "channel_key": None,
        "user_id": p.get("ownerUserId"), "subaccount_id": None, "created_at": p.get("createdAt"),
        "claimed_at": claimed_at, "prescreen": p,
    } for p in payloads if isinstance(p, dict) and p.get("jobId") is not None]


def finish_prescreen_job(row: Dict[str, Any], status: str, outcome: str) -> None:
    try:
        with _connect() as conn, conn.cursor() as cur:
            cur.execute(FINISH_PRESCREEN_SQL, (int(row["id"]), WORKER_ID, status, outcome))
    except Exception:  # noqa: BLE001 - a stale claim is re-queued by the claim function
        logger.warning("Prescreen finish not recorded", extra={"extra": {"prescreen_id": row.get("id")}})


def run_prescreen_job(row: Dict[str, Any]) -> Dict[str, Any]:
    """Screen one stored stage for its owner into the screening store; decide nothing. Never raises: a failure is
    recorded on the prescreen row only (never on moderation_media_jobs, whose ids are a different sequence)."""
    try:
        return _run_prescreen_job(row)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Prescreen failed", extra={"extra": {"prescreen_id": row.get("id"), "error": type(exc).__name__}})
        finish_prescreen_job(row, "failed", "worker_error")
        return {"outcome": "skipped", "action": "prescreen", "scanned": 0}


def _run_prescreen_job(row: Dict[str, Any]) -> Dict[str, Any]:
    job = row.get("prescreen") if isinstance(row.get("prescreen"), dict) else {}
    owner = job.get("ownerUserId")
    policy = current_policy()
    if not policy.get("active"):
        finish_prescreen_job(row, "skipped", "no_active_policy")
        return {"outcome": "skipped", "action": "prescreen", "scanned": 0}
    store = screening_store_for(None)
    if store is None or owner is None:
        finish_prescreen_job(row, "skipped", "no_store")
        return {"outcome": "skipped", "action": "prescreen", "scanned": 0}
    obj = {"objectId": None, "sha256": job.get("sha256"), "mime": job.get("mime"), "class": job.get("class"),
           "bucket": job.get("bucket"), "objectKey": job.get("objectKey"), "bytes": None}
    resolved = resolve_admission_object(obj, int(owner), use_database=False)
    resolved.pop("fetchMs", None)
    record = media_assessment.assess_object(resolved, policy=policy, owner=int(owner), store=store,
                                            attempt=int(row.get("attempts") or 1))
    # Release 2.2.1 (live smoke S2): only the capabilities the policy REQUIRES decide this bookkeeping. assess_object
    # also records every specialist the policy does not require ("unavailable_not_required"), which is never a
    # provider answer, so counting it made every live image prescreen "failed/incomplete". A required capability
    # with no result counts as not completed (fails closed).
    capabilities = record.get("capabilities") or {}
    statuses = [(capabilities.get(cap) or {}).get("status") for cap in (record.get("required") or [])]
    if statuses and all(status == "completed" for status in statuses):
        finish_prescreen_job(row, "done", "completed")
    elif any(status == "pending" for status in statuses):
        # A provider operation is in flight (video): the store keeps it, and the subject's screening resumes it.
        finish_prescreen_job(row, "done", "provider_pending")
    else:
        finish_prescreen_job(row, "failed", "incomplete")
    return {"outcome": "skipped", "action": "prescreen", "scanned": 1 if statuses else 0}


def _job_meta(job) -> Dict[str, Any]:
    return job[2] if job and len(job) > 2 and isinstance(job[2], dict) else {}


def _timings(job, **values) -> Dict[str, Any]:
    meta = _job_meta(job)
    out = {"enqueuedAt": media_result.iso(meta.get("created_at")), "claimedAt": media_result.iso(meta.get("claimed_at")),
           "workerBootAt": media_result.iso(WORKER_BOOT_AT)}
    out.update(values)
    return out


def _sum_timing(assessed: List[Dict[str, Any]], key: str) -> Optional[int]:
    values = [((cap or {}).get("timings") or {}).get(key) for obj in assessed
              for cap in (obj.get("capabilities") or {}).values()]
    values = [v for v in values if isinstance(v, (int, float))]
    return int(sum(values)) if values else None


def _legacy_timings(job, results: List[Dict[str, Any]], objects: List[Dict[str, Any]], elapsed_ms: int) -> Dict[str, Any]:
    fetch = [((r or {}).get("timings") or {}).get("fetchMs") for r in results]
    fetch = [v for v in fetch if isinstance(v, (int, float))]
    return _timings(job, fetchMs=int(sum(fetch)) if fetch else None,
                    normalizeMs=_sum_timing(objects, "normalizeMs"),
                    providerSubmitMs=_sum_timing(objects, "providerSubmitMs") if _sum_timing(objects, "providerSubmitMs")
                    is not None else elapsed_ms,
                    providerWaitMs=_sum_timing(objects, "providerWaitMs"), applyMs=None)


_OUTCOME_COUNTER = {"pass": "passed", "release": "passed", "remove": "removed", "refuse": "removed",
                    "review": "flagged", "manual": "flagged", "hold_review": "flagged",
                    "skipped": "skipped", "stale": "stale", "pending": "retried", "retry": "retried",
                    "failed": "failed"}


def fail_function_job(row: Dict[str, Any], error: str, retry_seconds: int = 60) -> Dict[str, Any]:
    """A service failure, through media_safety_fail_job_v1 (backoff; at the limit a person decides)."""
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(FAIL_JOB_SQL, (int(row["id"]), WORKER_ID, int(row["attempts"]), str(error or "provider_failure")[:300],
                                   int(retry_seconds), FUNCTION_MAX_ATTEMPTS))
        found = cur.fetchone()
    return found[0] if found and isinstance(found[0], dict) else {"outcome": "unknown"}


def finalize_function_job(row: Dict[str, Any], result: Dict[str, Any]) -> Dict[str, Any]:
    """Function mode: the decision functions already moved the job; only failures remain."""
    action = result.get("action")
    retry_after = result.get("retryAfterSeconds")
    if action in ("retry", "stale"):
        failed = fail_function_job(row, result.get("reason") or "provider_failure")
        if failed.get("outcome") == "held_for_review":
            action, retry_after = "review", None
        elif failed.get("outcome") == "screening_failed":
            # PLATFORM-SWEEP 20 (CS-6 G2): the job's last attempt ended a message as admission 'failed'.
            action, retry_after = "failed", None
        elif failed.get("outcome") == "retry_scheduled":
            retry_after = 60.0 * max(1, int(row["attempts"]))
    return {"outcome": _OUTCOME_COUNTER.get(action, "flagged"), "action": action,
            "retryAfterSeconds": retry_after, "scanned": result.get("scanned", 0)}


def finalize_media_job(row: Dict[str, Any], result: Dict[str, Any]) -> Dict[str, Any]:
    """Put the job where the outcome says; every write is fenced on our claim."""
    if row.get("via") == "function":
        return finalize_function_job(row, result)
    action = result.get("action")
    job_id, attempts = row["id"], row["attempts"]
    partial = {k: v for k, v in (result.get("mediaSafety") or {}).items()} if result.get("mediaSafety") else {}
    retry_after = None
    with _connect() as conn, conn.cursor() as cur:
        if action == "stale":
            cur.execute(MEDIA_FAIL_SQL, (result.get("reason"), job_id, WORKER_ID, attempts))
            retry_after = 120.0 * max(1, attempts)
        elif action == "skipped":
            cur.execute(MEDIA_DONE_SQL, ("skipped", json.dumps(result.get("mediaSafety") or result, default=str),
                                         job_id, WORKER_ID, attempts))
        elif action == "pending":
            retry_after = float(result.get("retryAfterSeconds") or 5.0)
            cur.execute(MEDIA_REQUEUE_PENDING_SQL, (retry_after, json.dumps(partial, default=str),
                                                    job_id, WORKER_ID, attempts))
        elif action == "retry":
            retry_after = 120.0 * max(1, attempts)
            cur.execute(MEDIA_RETRY_FAILURE_SQL, (result.get("reason") or "provider_failure",
                                                  json.dumps(partial, default=str), job_id, WORKER_ID, attempts))
        else:
            # Terminal outcomes were written inside their apply transaction. A
            # job still claimed by us here is closed as done with what we know.
            cur.execute(MEDIA_DONE_SQL, ("done", json.dumps(result.get("mediaSafety") or result, default=str),
                                         job_id, WORKER_ID, attempts))
    return {"outcome": _OUTCOME_COUNTER.get(action, "flagged"), "action": action,
            "retryAfterSeconds": retry_after, "scanned": result.get("scanned", 0)}


def run_media_job(row: Dict[str, Any]) -> Dict[str, Any]:
    """Scan one claimed job's whole subject and record the outcome."""
    job = (row["id"], row["attempts"], row)
    try:
        if row.get("via") == "prescreen":
            return run_prescreen_job(row)
        if row.get("via") == "function":
            return finalize_media_job(row, screen_admission(job, row["admission"], function_mode=True))
        admission = find_admission(row["subject_type"], row["subject_id"]) \
            if _table_exists("media_admissions") else None
        if admission is not None and admission_functions_available():
            # A per-URL job for a subject the admission ledger already holds:
            # the admission's own job decides it, through the functions.
            result = {"action": "skipped", "reason": "covered_by_admission"}
        elif admission is not None:
            result = screen_admission(job, admission)
        elif row["subject_type"] == "post":
            result = screen_post_for_publication(int(row["subject_id"]), job=job)
        else:
            result = screen_message_media(row["subject_type"], row["subject_id"], row["media_url"],
                                          row["media_type"], row["verse_type"], row["user_id"],
                                          row["subaccount_id"], job)
        return finalize_media_job(row, result)
    except Exception as exc:  # noqa: BLE001 - recorded on the job; never a pass
        logger.error("Media scan job failed", extra={"extra": {"job_id": row["id"], "error_type": type(exc).__name__}})
        try:
            if row.get("via") == "function":
                fail_function_job(row, type(exc).__name__)
                return {"outcome": "error", "action": "error", "retryAfterSeconds": 60.0 * max(1, row["attempts"])}
            with _connect() as conn, conn.cursor() as cur:
                cur.execute(MEDIA_FAIL_SQL, (type(exc).__name__, row["id"], WORKER_ID, row["attempts"]))
        except Exception:  # noqa: BLE001
            logger.error("Could not record a failed media job", extra={"extra": {"job_id": row["id"]}})
        return {"outcome": "error", "action": "error", "retryAfterSeconds": 120.0 * max(1, row["attempts"])}


def process_media_scan_jobs(max_jobs: int = 8, max_seconds: Optional[float] = None) -> Dict[str, Any]:
    """Synchronous drain (the recovery sweeper), with the same claim and scan as the lanes."""
    if not DATABASE_URL:
        return {"claimed": 0, "skipped": "no_database_url"}
    counts = dict(claimed=0, scanned=0, removed=0, flagged=0, passed=0, errors=0, skipped=0, stale=0, retried=0)
    next_due: Dict[str, float] = {}
    deadline = time.time() + float(max_seconds) if max_seconds else None
    remaining = int(max(1, min(max_jobs, 50)))
    while remaining > 0 and (deadline is None or time.time() < deadline):
        rows = claim_media_jobs(min(remaining, 8))
        if not rows:
            break
        counts["claimed"] += len(rows)
        remaining -= len(rows)
        for row in rows:
            outcome = run_media_job(row)
            counts["scanned"] += outcome.get("scanned", 0) or 0
            if outcome.get("retryAfterSeconds") is not None:
                lane = "video" if (row.get("media_type") or "") == "video" else "image"
                next_due[lane] = min(next_due.get(lane, float("inf")), float(outcome["retryAfterSeconds"]))
            key = outcome.get("outcome")
            if key == "error":
                counts["errors"] += 1
            elif key in counts:
                counts[key] += 1
    if next_due:
        counts["nextDueSeconds"] = {lane: round(delay, 3) for lane, delay in next_due.items()}
    return counts


_dispatcher: Optional[MediaDispatcher] = None
_dispatcher_lock = __import__("threading").Lock()


def media_dispatcher() -> MediaDispatcher:
    global _dispatcher
    with _dispatcher_lock:
        if _dispatcher is None:
            _dispatcher = MediaDispatcher(lambda lane, limit: claim_media_jobs(limit, lane), run_media_job)
        return _dispatcher


def reset_media_dispatcher() -> None:
    """Stop the lanes and forget them (a simulated restart in proofs)."""
    global _dispatcher
    with _dispatcher_lock:
        current, _dispatcher = _dispatcher, None
    if current is not None:
        current.stop()


# ---------------- admissions (whole subject, one decision per revision) ----------------

ADMISSION_SQL = """
SELECT id::text, subject_type, subject_id, revision, owner_user_id, state, required_capabilities,
       objects, policy_version_id::text, mapping_version, human_decision
  FROM public.media_admissions
 WHERE subject_type = %s AND subject_id = %s
 ORDER BY admitted_at DESC NULLS LAST
 LIMIT 1
"""

ADMISSION_COLUMNS = ("id", "subject_type", "subject_id", "revision", "owner_user_id", "state",
                     "required_capabilities", "objects", "policy_version_id", "mapping_version", "human_decision")

# media_safety_apply_automated_decision_v1 (contract §3.6) is the only writer
# for admission-held subjects: it checks the claim, revision, digests, policy
# and human precedence, and releases only through media_safety_release_v1.
APPLY_DECISION_SQL = """
SELECT public.media_safety_apply_automated_decision_v1(
  %s::bigint, %s::text, %s::int, %s::uuid, %s::text, %s::uuid, %s::jsonb)
"""

OBJECT_BY_ID_SQL = """
SELECT o.id::text, o.bucket, o.object_key, o.owner_user_id, o.deleted_at IS NOT NULL,
       st.sha256, st.mime_type, st.size_bytes
  FROM public.owned_media_objects o
  LEFT JOIN LATERAL (
    SELECT s.sha256, s.mime_type, s.size_bytes FROM public.media_upload_stages s
     WHERE s.object_id = o.id AND s.status IN ('stored', 'published')
     ORDER BY s.created_at DESC LIMIT 1) st ON true
 WHERE o.id = %s::uuid
"""

OBJECT_BY_DIGEST_SQL = """
SELECT o.id::text, o.bucket, o.object_key, o.owner_user_id, o.deleted_at IS NOT NULL,
       s.sha256, s.mime_type, s.size_bytes
  FROM public.media_upload_stages s
  JOIN public.owned_media_objects o ON o.id = s.object_id
 WHERE s.sha256 = %s AND s.owner_user_id = %s AND s.status IN ('stored', 'published')
 ORDER BY s.created_at DESC LIMIT 1
"""


def find_admission(subject_type: str, subject_id: str) -> Optional[Dict[str, Any]]:
    with _connect() as conn, conn.cursor() as cur:
        cur.execute(ADMISSION_SQL, (subject_type, str(subject_id)))
        row = cur.fetchone()
    return dict(zip(ADMISSION_COLUMNS, row)) if row else None


def _fetch_admitted(out: Dict[str, Any], bucket: str, key: str) -> Dict[str, Any]:
    reference = safety_providers.storage_reference(bucket, key)
    t0 = time.monotonic()
    out["data"] = safety_providers._fetch_bytes(reference) if reference else None
    out["fetchMs"] = int((time.monotonic() - t0) * 1000)
    if out["data"] is None:
        out["resolveError"] = {"kind": "transient", "code": "object_unreadable"}
    return out


def resolve_admission_object(obj: Dict[str, Any], owner: Optional[int], *, use_database: bool = True) -> Dict[str, Any]:
    """The admitted object's bytes, bound to the admitted digest and owner.

    An admission object written by the database (MEDIA_SAFETY_04) names its
    bucket and key: those are read directly, and the bytes must hash to the
    admitted digest (checked in assess_object). Only an object without a
    location is looked up — which needs table access the least-privilege role
    does not have.
    """
    expected = str(obj.get("sha256") or "").lower() or None
    out = {"objectId": obj.get("objectId"), "sha256": expected, "mime": obj.get("mime"),
           "declaredClass": obj.get("class"), "bytes": obj.get("bytes"), "data": None}
    if obj.get("partOf") is not None:
        # PLATFORM-SWEEP 15 (CS-1, PS-SAFE-API-906): a scanned part image of another object in this
        # admission (a PDF page or image, audio artwork, a video cover), written by the database's
        # builder. It is named by partBucket/partKey, never objectKey, so it stays a transient scan
        # input; its bytes are fetched and digest-checked like any object, and never looked up.
        if obj.get("partUnavailable"):
            # A registered part that is no longer stored (chunk 2c): never readable, so never a pass.
            out["resolveError"] = {"kind": "permanent", "code": "scan_part_unavailable"}
            return out
        if obj.get("partBucket") and obj.get("partKey"):
            return _fetch_admitted(out, str(obj["partBucket"]), str(obj["partKey"]))
        out["resolveError"] = {"kind": "permanent", "code": "object_reference_missing"}
        return out
    if obj.get("bucket") and obj.get("objectKey"):
        return _fetch_admitted(out, str(obj["bucket"]), str(obj["objectKey"]))
    if not use_database:
        out["resolveError"] = {"kind": "permanent", "code": "object_reference_missing"}
        return out
    try:
        with _connect() as conn, conn.cursor() as cur:
            if obj.get("objectId"):
                cur.execute(OBJECT_BY_ID_SQL, (str(obj["objectId"]),))
            elif expected and owner is not None:
                cur.execute(OBJECT_BY_DIGEST_SQL, (expected, owner))
            else:
                out["resolveError"] = {"kind": "permanent", "code": "object_reference_missing"}
                return out
            row = cur.fetchone()
    except Exception as exc:  # noqa: BLE001 - a malformed id is not a pass
        out["resolveError"] = {"kind": "permanent", "code": "object_reference_invalid", "reason": type(exc).__name__}
        return out
    if not row:
        out["resolveError"] = {"kind": "transient", "code": "object_unresolved"}
        return out
    object_id, bucket, key, object_owner, deleted, stage_sha, stage_mime, size = row
    out["objectId"] = object_id
    if deleted:
        out["resolveError"] = {"kind": "permanent", "code": "object_deleted"}
    elif owner is not None and object_owner is not None and int(object_owner) != int(owner):
        out["resolveError"] = {"kind": "permanent", "code": "object_owner_mismatch"}
    elif expected and stage_sha and stage_sha != expected:
        out["resolveError"] = {"kind": "permanent", "code": "object_digest_mismatch"}
    if out.get("resolveError"):
        return out
    # The stage MIME is authoritative; the admission's copy is a hint.
    out["mime"] = stage_mime or out["mime"]
    out["sha256"] = expected or stage_sha
    return _fetch_admitted(out, bucket, key)


def _apply_outcome(value: Any) -> Tuple[str, Optional[str]]:
    """(outcome, reason) from the decision writer's answer (jsonb object or text)."""
    if isinstance(value, dict):
        for key in ("outcome", "status", "result", "action"):
            if isinstance(value.get(key), str):
                return value[key], value.get("reason") if isinstance(value.get("reason"), str) else None
        return "unknown", None
    return (str(value) if value is not None else "unknown"), None


#: The writer's outcomes (MEDIA_SAFETY_08/07) → the worker's job action.
_APPLIED_ACTIONS = {"released": "pass", "held_for_review": "review", "held": "review", "refused": "remove",
                    "retry_scheduled": "pending", "already_released": "skipped",
                    # PLATFORM-SWEEP 20 (CS-6 G2): a message whose retries ran out ends as admission 'failed'.
                    "screening_failed": "failed"}
#: `stale` reasons where the writer already moved the job, or it is no longer ours.
_STALE_SETTLED = ("claim_lost", "revision_mismatch")


def _call_apply(job_id: int, attempts: int, admission: Dict[str, Any], policy: Dict[str, Any],
                result: Dict[str, Any]) -> Tuple[Optional[Dict[str, Any]], Optional[str], int]:
    t0 = time.monotonic()
    try:
        with _connect(autocommit=False) as conn:
            with conn.cursor() as cur:
                cur.execute(APPLY_DECISION_SQL, (int(job_id), WORKER_ID, int(attempts), admission["id"],
                                                 admission["revision"], policy["versionId"], json.dumps(result, default=str)))
                response = cur.fetchone()
            conn.commit()
    except Exception as exc:  # noqa: BLE001 - a refused or failed write is retried, never assumed
        sqlstate = getattr(exc, "sqlstate", None)
        logger.error("Automated media decision was not applied",
                     extra={"extra": {"job_id": job_id, "sqlstate": sqlstate, "error_type": type(exc).__name__}})
        return None, f"apply_failed:{sqlstate or type(exc).__name__}"[:120], int((time.monotonic() - t0) * 1000)
    return (response[0] if response else None), None, int((time.monotonic() - t0) * 1000)


def provider_gif_objects(admission: Dict[str, Any]) -> Tuple[List[Dict[str, Any]], Optional[str]]:
    """Read canonical, current L1-only exceptions; the decision writer rechecks them.

    A lookup failure is retryable. No URL, client flag or same-bytes object can
    substitute for the database's owner/stage/object proof.
    """
    try:
        with _connect(autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT public.media_safety_provider_objects_v1(%s,%s)",
                            (admission["id"], admission["revision"]))
                row = cur.fetchone()
        objects = row[0] if row else None
        if not isinstance(objects, list) or any(
                not isinstance(o, dict) or o not in admission.get("objects", []) for o in objects):
            return [], "provider_proof_invalid"
        return objects, None
    except Exception:  # noqa: BLE001 - no provider or SQL detail in the job result
        return [], "provider_proof_unavailable"


# Every participant of the message's conversation, and how many are known adults (is_minor stored false). A
# participant with no account row, or an unknown age, is not a known adult.
_DM_ADULTS_SQL = {
    "main_dm_message": """
        SELECT count(*), count(*) FILTER (WHERE u.is_minor IS FALSE)
          FROM public.main_messages m
          JOIN public.main_message_participants p ON p.thread_id = m.thread_id
          LEFT JOIN public.rora u ON u.id = p.user_id
         WHERE m.id::text = %s""",
    "verse_dm_message": """
        SELECT count(*), count(*) FILTER (WHERE u.is_minor IS FALSE)
          FROM public.dm_messages m
          JOIN public.dm_members d ON d.thread_id = m.thread_id
          LEFT JOIN public.verse_sub_accounts s ON s.id = d.subaccount_id
          LEFT JOIN public.rora u ON u.id = s.user_id
         WHERE m.id::text = %s""",
}


def dm_suitability_skip(subject_type: Optional[str], subject_id: Any) -> Optional[str]:
    """Owner decision, 25 Nov 2026: the reason to skip the suitability classifiers for this DM's media, or None.

    A private message's media is matched for known child-abuse material only (L1, in the API) when EVERY participant
    of its conversation is a known adult. A conversation with a 16-17 account (or an unknown age, or one this
    connection cannot read) keeps the Vision NUDITY check only (owner directives #416/#417; the caller screens it
    under media_policy.dm_nudity_policy: no violence screening in any DM).
    """
    sql = _DM_ADULTS_SQL.get(subject_type or "")
    if not sql or subject_id is None:
        return None
    try:
        with _connect(autocommit=True) as conn, conn.cursor() as cur:
            cur.execute(sql, (str(subject_id),))
            row = cur.fetchone()
    except Exception:  # noqa: BLE001 - unreadable: Vision stays on
        logger.warning("DM participant ages unreadable; suitability screening kept",
                       extra={"extra": {"subject_type": subject_type}})
        return None
    total, adults = (int(row[0] or 0), int(row[1] or 0)) if row else (0, 0)
    return media_assessment.NOT_SCREENED_PRIVATE_MESSAGE if total >= 2 and adults == total else None


def screen_admission(job, admission: Dict[str, Any], *, function_mode: bool = False) -> Dict[str, Any]:
    """One admission revision → one assessment → one call to the decision writer.

    `function_mode`: the job came from media_safety_claim_jobs_v1 and every
    write goes through the database's functions (no table access needed).
    """
    job_id, attempts = job[0], job[1]
    if admission.get("state") != "checking":
        return {"action": "skipped", "reason": "admission_not_checking", "admissionState": admission.get("state")}
    human = admission.get("human_decision")
    if isinstance(human, dict) and human.get("revision") == admission.get("revision"):
        return {"action": "skipped", "reason": "human_decision_preserved"}
    policy = current_policy()
    if not policy["active"] or not policy.get("versionId"):
        # The decision writer requires an active policy; nothing can be decided.
        return {"action": "retry", "reason": "no_active_policy"}
    max_attempts = FUNCTION_MAX_ATTEMPTS if function_mode else media_assessment.MAX_ATTEMPTS
    store = screening_store_for(job_id)
    owner = admission.get("owner_user_id")
    objects = admission.get("objects") if isinstance(admission.get("objects"), list) else []
    if admission.get("required_capabilities"):
        extra = [c for c in admission["required_capabilities"] if c in media_policy.KNOWN_CAPABILITIES]
        policy = {**policy, "required": sorted(set(policy["required"]) | set(extra))}
    provider_objects = []
    suitability_skip = None
    if admission.get("subject_type") in ("main_dm_message", "verse_dm_message"):
        provider_objects, failure = provider_gif_objects(admission)
        if failure:
            return {"action": "retry", "reason": failure}
        suitability_skip = dm_suitability_skip(admission.get("subject_type"), admission.get("subject_id"))
        if not suitability_skip:
            # #416/#417: a 16-17 or unknown-age participant: Vision NUDITY only (VERY_LIKELY adult refuses delivery,
            # nothing else), never violence. The stored result records the mapping that decided.
            policy = media_policy.dm_nudity_policy(policy)
    assessed, fetch_ms = [], 0
    for obj in objects:
        item = obj if isinstance(obj, dict) else {}
        if item in provider_objects:
            assessed.append({**{key: item.get(key) for key in ("objectId", "sha256", "mime", "bytes", "class")},
                             "providerGifL1": True, "required": [], "capabilities": {}})
            continue
        if media_assessment.covered_by_parts(item, objects):
            # A PDF or audio file whose every scanned part is in this admission: the parts decide it.
            assessed.append(media_assessment.covered_object(item))
            continue
        resolved = resolve_admission_object(item, owner, use_database=not function_mode)
        fetch_ms += resolved.pop("fetchMs", 0) or 0
        record = media_assessment.assess_object(resolved, policy=policy, owner=owner, store=store, attempt=attempts,
                                                suitability_skip=suitability_skip)
        if item.get("partOf") is not None:
            record["partOf"] = str(item["partOf"])
        assessed.append(record)
    ordinary = [obj for obj in assessed if obj.get("providerGifL1") is not True]
    if ordinary:
        # sfw-2026-11-08.2: an image Vision could not check publishes (recorded as unchecked in `assessed`).
        media_assessment.apply_unchecked_rule(ordinary, policy=policy, attempt=attempts, max_attempts=max_attempts)
        decision = media_assessment.decide_subject(ordinary, attempt=attempts, max_attempts=max_attempts)
    else:
        decision = {"action": "hold_review", "complete": False, "reasonCodes": [media_policy.SCREENING_UNAVAILABLE],
                    "suitability": {"verdict": "review", "reasonCodes": [media_policy.SCREENING_UNAVAILABLE]},
                    "childSafety": {"status": "not_screened", "restrictedReview": False, "caseReference": None}}
    subject = {"type": admission["subject_type"], "id": admission["subject_id"], "revision": admission["revision"]}
    timings = _timings(job, fetchMs=fetch_ms, normalizeMs=_sum_timing(assessed, "normalizeMs"),
                       providerSubmitMs=_sum_timing(assessed, "providerSubmitMs"),
                       providerWaitMs=_sum_timing(assessed, "providerWaitMs"), applyMs=None)
    result = media_result.build_result(subject=subject, objects=assessed, policy=policy, decision=decision,
                                       timings=timings, job_id=int(job_id))
    problems = media_result.validate_result(result)
    if problems:
        # Our own result is malformed: never release on it.
        logger.error("Media-safety result failed validation; holding",
                     extra={"extra": {"job_id": job_id, "problems": problems[:5]}})
        decision = {**decision, "action": "hold_review", "complete": False,
                    "reasonCodes": sorted(set(decision.get("reasonCodes") or []) | {media_policy.SCREENING_UNAVAILABLE})}
        result = media_result.build_result(subject=subject, objects=assessed, policy=policy, decision=decision,
                                           timings=timings, job_id=int(job_id))
    legacy = media_assessment.legacy_action(decision)
    scanned = sum(1 for obj in assessed if obj.get("capabilities"))
    if decision["action"] == "retry" and not (function_mode and legacy == "pending"):
        # A provider failure (or, without the functions, any retry) is a job-level
        # requeue; the admission stays `checking`.
        return {"action": legacy, "reason": "provider_pending" if legacy == "pending" else "provider_failure",
                "retryAfterSeconds": decision.get("retryAfterSeconds"), "mediaSafety": result, "scanned": scanned}
    # Terminal decisions — and, through the functions, a provider still working
    # (the writer's `retry`: the job comes back after retryAfterSeconds).
    response, failure, apply_ms = _call_apply(job_id, attempts, admission, policy, result)
    if failure:
        return {"action": "stale", "reason": failure, "mediaSafety": result, "scanned": scanned}
    outcome, reason = _apply_outcome(response)
    result["timings"]["applyMs"] = apply_ms
    result["applied"] = {"outcome": outcome, "reason": reason}
    logger.info("Media admission decided", extra={"extra": {
        "job_id": job_id, "subject_type": subject["type"], "action": decision["action"], "applied": outcome,
        "reason": reason, "apply_ms": apply_ms}})
    base = {"applied": outcome, "mediaSafety": result, "scanned": scanned}
    if "preserved" in outcome:
        return {**base, "action": "skipped", "reason": outcome}
    if outcome == "stale":
        if reason in _STALE_SETTLED or (reason or "").startswith("admission_"):
            return {**base, "action": "skipped", "reason": f"stale:{reason}"}
        return {**base, "action": "stale", "reason": f"stale:{reason}"}
    if outcome in ("claim_lost", "revision_mismatch") or outcome.startswith("already_"):
        return {**base, "action": "skipped", "reason": outcome}
    if outcome in ("policy_inactive", "digest_mismatch"):
        return {**base, "action": "stale", "reason": outcome}
    action = _APPLIED_ACTIONS.get(outcome)
    if action == "pending":
        return {**base, "action": "pending", "retryAfterSeconds": decision.get("retryAfterSeconds")}
    if action:
        return {**base, "action": action}
    # Any other release outcome (assessment_incomplete, subject_state_conflict,
    # restricted_review_required, owner_unavailable, ...): nothing was released,
    # and the writer recorded the job. The subject stays held.
    return {**base, "action": "review", "reason": outcome}


# ---------------- legacy per-URL subjects (no admission row) ----------------

# Static table names only; no queued value can become a SQL identifier.
MESSAGE_SOURCE_TABLES = {"verse_chat_message": ("verse_chat_messages", "id"),
                         "main_dm_message": ("main_messages", "id"), "verse_dm_message": ("dm_messages", "id"),
                         "user_profile": ("user_profiles", "user_id"), "verse_profile": ("verse_sub_accounts", "id")}

_LEGACY_TO_DECISION = {"pass": "release", "remove": "refuse", "review": "hold_review", "manual": "hold_review",
                       "pending": "retry", "retry": "retry"}


def sanitize_general_result(result: Any) -> Dict[str, Any]:
    """A general classifier's legacy result, with the child-safety boundary enforced.

    Restricted codes are dropped (and logged) and never open a case; an
    unrecognised action is review. This is the invariant, applied to whatever
    `screen_media` returned — including a substituted provider.
    """
    if not isinstance(result, dict) or result.get("action") not in safety_providers.ACTION_PRIORITY:
        return {"action": "review", "reasonCodes": [media_policy.SCREENING_UNAVAILABLE], "opensChildSafetyCase": False}
    allowed, dropped = media_policy.assert_general_classifier_codes(result.get("reasonCodes") or [])
    clean = dict(result)
    clean["opensChildSafetyCase"] = False
    clean["reasonCodes"] = allowed
    if dropped:
        logger.error("A general classifier returned a child-safety code; dropped",
                     extra={"extra": {"codes": dropped}})
        if not allowed:
            # Nothing but a child-safety label: a person looks at it as an
            # ordinary review. No removal, case or report rests on that label.
            clean["reasonCodes"] = [media_policy.SCREENING_UNAVAILABLE]
            clean["action"] = "review"
        elif clean["action"] in ("pass", "pending", "retry"):
            clean["action"] = "review"
    return clean


def legacy_object(target: Optional[Dict[str, Any]], kind: Optional[str], result: Dict[str, Any],
                  policy: Dict[str, Any]) -> Dict[str, Any]:
    """The per-object record for a legacy scan, from the assessment when there is one."""
    assessed = result.get("assessment")
    if isinstance(assessed, dict):
        return assessed
    media_class = media_policy.class_for_mime((target or {}).get("mime")) if (target or {}).get("mime") \
        else media_policy.class_for_kind(kind)
    required = media_policy.required_for_class(media_class, policy)
    action = result.get("action")
    outcome = {"pass": "pass", "remove": "refuse", "review": "review"}.get(action)
    status = "completed" if outcome else ("pending" if action == "pending" else
                                          "unavailable_required" if action == "manual" else "failed")
    sha = (target or {}).get("sha256")
    return {"objectId": None, "sha256": sha if isinstance(sha, str) and len(sha) == 64 else None,
            "mime": (target or {}).get("mime"), "bytes": None, "class": media_class, "required": required,
            "capabilities": {cap: safety_providers.capability_result(
                status, provider=None, outcome=outcome, reason_codes=result.get("reasonCodes") or [])
                for cap in required}}


def legacy_media_safety(subject: Dict[str, Any], objects: List[Dict[str, Any]], verdict: Dict[str, Any],
                        policy: Dict[str, Any], job, timings: Dict[str, Any]) -> Dict[str, Any]:
    action = verdict.get("action")
    reasons = sorted(set(verdict.get("reasonCodes") or []))
    decision = {"action": _LEGACY_TO_DECISION.get(action, "hold_review"),
                "complete": action in ("pass", "remove") and all(
                    (cap or {}).get("status") == "completed"
                    for obj in objects for name, cap in (obj.get("capabilities") or {}).items()
                    if name in (obj.get("required") or [])),
                "reasonCodes": reasons,
                "suitability": {"verdict": "pass" if action == "pass" else "refuse" if action == "remove" else "review",
                                "reasonCodes": [c for c in reasons if c in media_policy.SUITABILITY_REASON_CODES]},
                "childSafety": {"status": "not_screened", "restrictedReview": False, "caseReference": None}}
    if decision["action"] == "release" and (not decision["complete"] or verdict.get("released") is False):
        # Media passed but nothing was released (a hold only a person can lift,
        # or an incomplete record): the subject stays held, and says so.
        decision["action"] = "hold_review"
    legacy = {k: verdict.get(k) for k in ("action", "reasonCodes", "completed", "scanned", "released", "reason")
              if k in verdict}
    return media_result.build_result(subject=subject, objects=objects, policy=policy, decision=decision,
                                     timings=timings, job_id=int(job[0]) if job else None, legacy=legacy)


def screen_message_media(subject_type, subject_id, media_url, media_type,
                         verse_type, user_id, subaccount_id, job):
    """A subject published before admission existed: screened after the fact, per URL.

    Kept for subjects with no `media_admissions` row. Its writes are the
    guarded direct writes it always made — and a general classifier can no
    longer give it a child-safety code.
    """
    address = MESSAGE_SOURCE_TABLES.get(subject_type)
    if not address:
        return {"action": "skipped", "reason": "unsupported_subject_requires_review"}
    if subject_type in ("main_dm_message", "verse_dm_message") and dm_suitability_skip(subject_type, subject_id):
        # Owner decision, 25 Nov 2026: an adults-only DM's media is not given to the general classifiers.
        return {"action": "skipped", "reason": media_assessment.NOT_SCREENED_PRIVATE_MESSAGE}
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
    policy = current_policy()
    if subject_type in ("main_dm_message", "verse_dm_message"):
        policy = media_policy.dm_nudity_policy(policy)  # #416/#417: no violence screening in any DM
    attempts = int(job[1]) if job else 1
    target = resolve_screening_target(media_url, user_id)
    t0 = time.monotonic()
    if target:
        # The message is already visible, so a provider failure is not retried
        # while it stays visible: it goes to a person now (maxAttempts=1), as
        # before. A video operation in flight is `pending` and polled later.
        with media_assessment.screening_context(owner=user_id, sha256=target.get("sha256"), mime=target.get("mime"),
                                                store=screening_store_for(job[0] if job else None),
                                                attempt=attempts, maxAttempts=1, policy=policy):
            result = safety_providers.screen_media(target["url"], target["kind"])
    else:
        result = {"action": "manual", "reasonCodes": ["screening_unavailable"]}
    result = sanitize_general_result(result)
    if result["action"] == "retry":
        result["action"] = "review"
    elapsed_ms = int((time.monotonic() - t0) * 1000)
    obj = legacy_object(target, media_type, result, policy)
    subject = {"type": subject_type, "id": str(subject_id), "revision": None}
    timings = _legacy_timings(job, [result], [obj], elapsed_ms)
    if result["action"] == "pending":
        partial = legacy_media_safety(subject, [obj], result, policy, job, timings)
        delay = min([float((cap or {}).get("retryAfterSeconds") or 5.0)
                     for cap in (obj.get("capabilities") or {}).values() if (cap or {}).get("status") == "pending"]
                    or [5.0])
        return {"action": "pending", "reason": "provider_pending", "retryAfterSeconds": delay, "mediaSafety": partial}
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
        restricted = set((current or (None, None, []))[2] or []) & media_policy.CHILD_SAFETY_RESTRICTED_CODES
        if current and current[0] is not None:
            result = {"action": "skipped", "reason": "human_decision_preserved"}
        elif current and current[1] == "removed" and restricted:
            # Legacy and restricted holds stay exactly as they are. Only a code
            # from a specialist capability a policy has activated gets a case
            # handoff retry; none is active at launch.
            active = restricted & media_policy.active_specialist_codes(active_specialist_capabilities(policy))
            result = {"action": "skipped", "reason": "already_decided"}
            if active:
                result["casePending"] = not bool(open_derived_child_safety_case(cur, subject_id, sorted(active),
                                                                                subject_type=subject_type))
        elif subject_type in ("user_profile", "verse_profile") and ":" not in str(subject_id) \
                and action in ("manual", "review") \
                and set(result.get("reasonCodes") or []) == {media_policy.SCREENING_UNAVAILABLE}:
            # 2.2.19z (#2693, #2708): a whole profile (an account, or a Verse persona) is never held because a
            # picture could not be screened (a legacy-host URL, or the canonical internal storage origin this
            # per-URL path cannot resolve). That hold hides the whole profile and silences its pushes (28,
            # 22 Nov; a persona 23 Nov, 20 s after its pictures passed admission). Each picture is screened as
            # its own slot subject (profileMediaAdmission.js, verseProfileMediaAdmission.js). A finding (remove,
            # or any other code) still holds as before.
            result = {"action": "skipped", "reason": "profile_hold_not_applied", "reasonCodes": result.get("reasonCodes") or []}
            logger.info("%s media job: screening unavailable, profile not held (rule profile_hold_not_applied)", subject_type)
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
        result["scanned"] = 1
        if not result.get("casePending"):
            # A preserved human decision or an already-decided restricted hold
            # is recorded as the skip it is, not as a decision nobody applied.
            record = legacy_media_safety(subject, [obj], result, policy, job, timings) \
                if result.get("action") != "skipped" else {k: v for k, v in result.items() if k != "mediaSafety"}
            result["mediaSafety"] = record
            cur.execute(MEDIA_DONE_SQL, ("done", json.dumps(record, default=str), job[0], WORKER_ID, job[1]))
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


def process_seed_asset_job(job_id: str, asset_id: str, verse_type: str, payload: Dict[str, Any], attempt_count: int) -> str:
    """One Pexels seed image: embeddings, aesthetic matching, then `processed` (the API's promotion job posts it).

    Owner decision, 12 Nov 2026: restored after the 9 Sep pause (legal release L-01) because the images come from a
    licensed source and the embeddings serve vector matching; NO safety screening runs here. An image that is not
    APPROVED (an earlier scanner or a person put it in review or blocked) is left exactly as it is: the job closes with
    a note and nothing is published. Returns "done" or "skipped"; raises on failure (the drainer requeues or gives up).
    """
    psycopg = _lazy_psycopg()

    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            asset_row = fetch_seed_asset_context(cur, str(asset_id))
            if not should_process(asset_row.get("moderation_status")):
                cur.execute(DONE_SEED_WITH_NOTE_SQL, (f"kept_{asset_row.get('moderation_status') or 'unknown'}", str(job_id)))
                return "skipped"

            cur.execute(UPDATE_SEED_ASSET_PROCESSING_SQL, (str(asset_id),))

            thresh = float(payload.get("thresh") or AESTHETIC_MATCH_THRESH)
            topk = int(payload.get("topk") or AESTHETIC_TOPK)
            feats = compute_seed_asset_embeddings(asset_row)

            img_lit = vec_literal(feats.get("img_emb"))
            txt_lit = vec_literal(feats.get("txt_emb"))
            query_lit = img_lit or txt_lit
            if not query_lit:
                raise Exception("No usable image or text embeddings for seed asset")

            top_aesthetic, top_sim, top_aesthetics, _aesthetic_vec = classify_aesthetic(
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

            # Unscreened by owner decision: recorded as the clean, visible state the pre-pause path wrote for an
            # image the scanner passed.
            upsert_moderation_subject_state(
                cur=cur,
                subject_type="seed_asset",
                subject_id=str(asset_id),
                origin_architecture="verse",
                verse_type=str(verse_type),
                owner_user_id=None,
                owner_subaccount_id=None,
                visibility_state="visible",
                decision_state="clean",
                reason_codes=[],
                confidence_scores={},
            )
            cur.execute(MARK_SEED_ASSET_PROCESSED_SQL, (str(asset_id),))
            cur.execute(DONE_SEED_SQL, (str(job_id),))
            return "done"


SEED_CLAIM_COLUMNS = ("job_id", "asset_id", "verse_type", "payload", "attempt_count")
_SEED_DRAINER: Optional[SeedDrainer] = None


def _claim_seed_rows(limit: int) -> List[Any]:
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
        with conn.cursor() as cur:
            cur.execute(CLAIM_SEED_BATCH_SQL, (int(limit), WORKER_ID))
            rows = cur.fetchall() or []
        conn.commit()
    return rows


def _run_seed_row(row: Any) -> str:
    job_id, asset_id, verse_type, payload, attempt_count = row
    return process_seed_asset_job(job_id, asset_id, verse_type, payload or {}, int(attempt_count or 1))


def _fail_seed_row(row: Any, error: BaseException) -> None:
    job_id, asset_id, _verse_type, _payload, attempt_count = row
    err_msg = f"{type(error).__name__}: {str(error)}"[:900]
    logger.error("Seed job failed", extra={"extra": {"job_id": str(job_id), "asset_id": str(asset_id), "error": err_msg}})
    action, delay = failure_action(int(attempt_count or 1), MAX_SEED_ASSET_RETRIES)
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            if action == "error":
                cur.execute(MARK_SEED_ASSET_ERROR_SQL, (str(asset_id),))
                cur.execute(ERROR_SEED_SQL, (err_msg, str(job_id)))
            else:
                cur.execute(MARK_SEED_ASSET_QUEUED_SQL, (str(asset_id),))
                cur.execute(REQUEUE_SEED_SQL, (err_msg, int(delay), str(job_id)))


def seed_drainer() -> SeedDrainer:
    global _SEED_DRAINER
    if _SEED_DRAINER is None:
        _SEED_DRAINER = SeedDrainer(_claim_seed_rows, _run_seed_row, _fail_seed_row, batch=SEED_DRAIN_BATCH,
                                    before_drain=reap_stale_seed_jobs)
    return _SEED_DRAINER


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


def post_tier_disposition(post: Dict[str, Any], action: str, reason_codes: List[str]) -> Dict[str, Any]:
    """The content tier for a scanned post, as the SFW launch applies it.

    The tier comes only from the post's own Verse (numeric id → that row). A
    MATURE relaxation is `classify_mature`, never `pass`, and the launch turns
    it into a hold: mature distribution is disabled everywhere.
    """
    tier = content_tier.resolve_authoritative_tier(post.get("verse_id"), fetch_authoritative_verse_row(post.get("verse_id")))
    decided = content_tier.apply_tier(action, reason_codes, tier)
    disposition = content_tier.launch_disposition(decided)
    out = {"action": disposition["action"], "reasonCodes": decided["reasonCodes"], "tier": tier}
    if disposition.get("reason"):
        out["tierHold"] = disposition["reason"]
    return out


def fetch_authoritative_verse_row(verse_id: Any) -> Optional[Dict[str, Any]]:
    """The Verse row for the content's OWN numeric verse id, for the content tier.

    Never by slug or verse_type (two Verses can share a template key). Read only
    while the tier switch is on; with it off every Verse is STANDARD anyway. An
    unreadable row is None, which resolves to STANDARD: the strict tier, which
    relaxes nothing.
    """
    if not content_tier.mature_verses_enabled() or content_tier.positive_verse_id(verse_id) is None:
        return None
    try:
        with _connect() as conn, conn.cursor() as cur:
            cur.execute("SELECT verse_id, status, governance FROM public.verses WHERE verse_id = %s",
                        (content_tier.positive_verse_id(verse_id),))
            row = cur.fetchone()
    except Exception as exc:  # noqa: BLE001
        logger.error("Could not read the Verse for its content tier; treating as STANDARD",
                     extra={"extra": {"error_type": type(exc).__name__}})
        return None
    return {"verse_id": row[0], "status": row[1], "governance": row[2]} if row else None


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
    # Release 2.1 F1: a video's registered cover pictures are screened in the same verdict (CS-1 chunk 2c), so
    # `completed` counts covers too. Every PLANNED screen must have passed, and every attachment must have been
    # planned; a verdict without the planned count (none in this process) keeps the old one-screen-per-attachment rule.
    expected = verdict.get("expected")
    if expected is None:
        screens_cleared = verdict.get("completed") == len(media)
    else:
        screens_cleared = (isinstance(expected, int) and expected >= len(media)
                           and verdict.get("completed") == expected and verdict.get("scanned") == expected
                           and verdict.get("attachments") == len(media))
    if (not media or not screens_cleared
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
    return {"url": target, "kind": mime.split("/")[0], "sha256": digest, "mime": mime, "bucket": bucket, "key": key}


#: PLATFORM-SWEEP 15 (CS-1 chunk 2c, PS-SAFE-API-906): a post video's registered cover pictures, under the same
#: rule as the admission builder's expansion: every registered part still a stored private image/jpeg stage of
#: the owner, created for exactly these video bytes. One row per registered part (null stage columns when that
#: part's stage no longer qualifies), or no row at all when the video has no registered set.
VIDEO_PARTS_SQL = """
SELECT s.part_count, st.bucket, st.object_key, st.sha256, p.kind, p.ordinal
  FROM public.media_scan_part_sets s
  LEFT JOIN public.media_scan_parts p
         ON p.parent_bucket = s.parent_bucket AND p.parent_object_key = s.parent_object_key AND p.parent_sha256 = s.parent_sha256
  LEFT JOIN public.media_upload_stages st
         ON st.id = p.part_stage_id AND st.status = 'stored' AND st.owner_user_id = s.owner_user_id
        AND st.sha256 = p.part_sha256 AND st.mime_type = 'image/jpeg'
        AND st.intended_use = 'scan_part:' || s.parent_sha256 AND st.expires_at > clock_timestamp()
 WHERE s.parent_bucket = %s AND s.parent_object_key = %s AND s.parent_sha256 = %s
   AND s.owner_user_id = %s AND s.parent_class = 'video'
 ORDER BY p.ordinal
"""

#: A whole post never screens more than this many images and videos (attachments plus their covers);
#: beyond it the post is held for a person, never truncated.
POST_MAX_SCREENS = 64


def video_part_targets(rows, parent_sha256: str) -> Optional[List[Dict[str, Any]]]:
    """VIDEO_PARTS_SQL rows -> [] (no registered covers), None (a registered set missing any part: hold
    for a person), or the cover targets, each screened as an image."""
    if not rows:
        return []
    count = int(rows[0][0] or 0)
    parts = [row for row in rows if row[1] and row[2] and row[3]]
    if count < 1 or len(parts) != count:
        return None
    base = SUPABASE_URL.rstrip("/") + "/storage/v1/object/public/"
    return [{"url": base + quote(bucket, safe="") + "/" + quote(key, safe="/"), "kind": "image", "sha256": digest,
             "mime": "image/jpeg", "bucket": bucket, "key": key, "partOf": parent_sha256, "partKind": kind}
            for (_count, bucket, key, digest, kind, _ordinal) in parts]


def registered_video_parts(target: Optional[Dict[str, Any]], owner_id) -> Optional[List[Dict[str, Any]]]:
    """The registered covers of a resolved post video (see video_part_targets for the three answers)."""
    if not target or target.get("kind") != "video" or not target.get("bucket") or not target.get("key") \
            or not target.get("sha256") or owner_id is None:
        return []
    if not _table_exists("media_scan_part_sets"):
        return []  # migration 15 not applied: the video is screened as before
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(VIDEO_PARTS_SQL, (target["bucket"], target["key"], target["sha256"], owner_id))
        rows = cur.fetchall() or []
    return video_part_targets(rows, target["sha256"])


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


def publication_hold_active(state: Optional[Dict[str, Any]]) -> bool:
    """A machine hold a scan can still decide: soft-hidden, pending review, no person's action."""
    state = state or {}
    return (state.get("visibility_state") == "soft_hidden" and state.get("decision_state") == "pending_review"
            and state.get("actioned_by") is None)


def screen_post_from_embedding(post_id: int) -> Dict[str, Any]:
    """The embedding batch screens only an orphaned hold.

    A visible post is never re-screened here (that was an implicit bulk rescreen
    of historic content after any mapping change), and a held post with a queued
    or running media job is left to that job, which owns the subject's claim.
    """
    with _connect() as conn, conn.cursor() as cur:
        snapshot = moderation_post_snapshot(cur, post_id)
        if not snapshot or not publication_hold_active(snapshot.get("state")):
            return {"action": "skipped", "reason": "no_active_hold"}
        cur.execute("""SELECT 1 FROM public.moderation_media_jobs
                       WHERE subject_type='post' AND subject_id=%s AND status IN ('pending','claimed') LIMIT 1""",
                    (str(post_id),))
        if cur.fetchone():
            return {"action": "skipped", "reason": "media_job_queued"}
    return screen_post_for_publication(post_id)


def screen_post_for_publication(post_id, *, job=None):
    """Both existing queues share one whole-post assessment and fenced apply.

    No provider call holds DB locks. The transaction then locks and compares the
    source and moderation state; an edit, deletion, human action or competing
    result invalidates this assessment. A retry scans the current whole subject.

    Only a post under an active hold is scanned. Once its hold is decided (by
    this scan, a sibling job's scan, or a person) the remaining per-attachment
    jobs are skipped instead of re-scanning the whole post each.
    """
    psycopg = _lazy_psycopg()
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        snapshot = moderation_post_snapshot(cur, post_id)
    if not snapshot:
        return {"action": "skipped", "reason": "source_unavailable"}
    if human_approval_covers_job("post", post_id, job):
        return {"action": "skipped", "reason": "human_decision_preserved"}
    state = snapshot.get("state") or {}
    policy = current_policy()
    if (state.get("actioned_by") is not None or state.get("decision_state") == "actioned"
            or state.get("visibility_state") in ("quarantined", "removed")):
        # A failed case RPC must not roll back removal. Retrying only the case
        # handoff recovers it without rescanning or changing the human decision —
        # and only for a code from a specialist capability a policy activated.
        # Legacy `csam_suspected_derived` holds stay as they are, with no new case.
        restricted = set(state.get("reason_codes") or []) & media_policy.CHILD_SAFETY_RESTRICTED_CODES
        suspected = restricted & media_policy.active_specialist_codes(active_specialist_capabilities(policy))
        if state.get("actioned_by") is None and suspected:
            with psycopg.connect(DATABASE_URL, autocommit=False) as conn, conn.cursor() as cur:
                current = moderation_post_snapshot(cur, post_id, lock=True)
                if current != snapshot:
                    return {"action": "stale", "reason": "source_or_decision_changed"}
                reference = open_derived_child_safety_case(cur, post_id, sorted(suspected))
                if not reference:
                    return {"action": "stale", "reason": "safety_case_pending"}
        return {"action": "skipped", "reason": "already_decided"}
    if not publication_hold_active(state):
        return {"action": "skipped", "reason": "gate_not_pending"}
    post = snapshot["post"]
    attachments = extract_screenable_media(post.get("media"))
    if not attachments:
        return {"action": "skipped", "reason": "no_media"}
    attempts = int(job[1]) if job else 1
    store = screening_store_for(job[0] if job else None)
    # Unknown and over-budget subjects stay held for a person, never truncated.
    verdict = {"action": "pass", "reasonCodes": [], "opensChildSafetyCase": False,
               "completed": 0, "scanned": 0, "expected": 0, "attachments": 0}
    targets, objects, delays, results = [], [], [], []
    t0 = time.monotonic()
    if len(attachments) > 16:
        verdict["action"] = "manual"
        verdict["reasonCodes"] = ["awaiting_manual_review"]
    else:
        for url, kind in attachments:
            target = resolve_screening_target(url, post.get("user_id"))
            targets.append(target)
            screens = [(target, kind)]
            if target and target.get("kind") == "video":
                # CS-1 chunk 2c (PS-SAFE-API-906): a video's stored cover pictures are screened as images in
                # the same whole-post verdict; a registered set missing any part holds the post for a person.
                covers = registered_video_parts(target, post.get("user_id"))
                screens += [(None, "image")] if covers is None else [(cover, "image") for cover in covers]
            if verdict["scanned"] + len(screens) > POST_MAX_SCREENS:
                verdict["action"] = safety_providers.strongest(verdict["action"], "manual")
                verdict["reasonCodes"] = sorted(set(verdict["reasonCodes"] + ["awaiting_manual_review"]))
                break
            # Release 2.1 F1: the screens this attachment needs (itself plus any registered covers); the release
            # requires every planned screen to pass.
            verdict["expected"] += len(screens)
            verdict["attachments"] += 1
            for screen_target, screen_kind in screens:
                if screen_target:
                    with media_assessment.screening_context(owner=post.get("user_id"), sha256=screen_target.get("sha256"),
                                                            mime=screen_target.get("mime"), store=store, attempt=attempts,
                                                            policy=policy):
                        result = safety_providers.screen_media(screen_target["url"], screen_target["kind"])
                else:
                    result = {"action": "manual", "reasonCodes": ["screening_unavailable"]}
                result = sanitize_general_result(result)
                results.append(result)
                action = result["action"]
                verdict["action"] = safety_providers.strongest(verdict["action"], action)
                verdict["reasonCodes"] = sorted(set(verdict["reasonCodes"] + (result.get("reasonCodes") or [])))
                verdict["completed"] += int(action == "pass")
                verdict["scanned"] += 1
                obj = legacy_object(screen_target, screen_kind, result, policy)
                if screen_target and screen_target.get("partOf"):
                    obj["partOf"] = screen_target["partOf"]
                objects.append(obj)
                delays += [float((cap or {}).get("retryAfterSeconds") or 5.0)
                           for cap in (obj.get("capabilities") or {}).values() if (cap or {}).get("status") == "pending"]
    elapsed_ms = int((time.monotonic() - t0) * 1000)
    subject = {"type": "post", "id": str(post_id), "revision": post_source_revision(post)}
    if verdict["action"] in ("pending", "retry"):
        # Still held; nothing is applied. A pending video is polled again soon
        # without spending an attempt; a provider failure backs off.
        verdict["mediaSafety"] = legacy_media_safety(subject, objects, verdict, policy, job,
                                                     _legacy_timings(job, results, objects, elapsed_ms))
        verdict["retryAfterSeconds"] = min(delays) if verdict["action"] == "pending" and delays else 120.0 * max(1, attempts)
        verdict["reason"] = "provider_pending" if verdict["action"] == "pending" else "provider_failure"
        return verdict
    verdict.update(post_tier_disposition(post, verdict["action"], verdict["reasonCodes"]))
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
        if verdict["action"] == "pass":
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
        record = legacy_media_safety(subject, objects, verdict, policy, job,
                                     _legacy_timings(job, results, objects, elapsed_ms))
        verdict["mediaSafety"] = record
        if job:
            cur.execute(MEDIA_DONE_SQL, ("done", json.dumps(record, default=str), job[0], WORKER_ID, job[1]))
    return verdict


def open_derived_child_safety_case(cur, post_id: int, reason_codes: List[str], *, subject_type="post") -> Optional[str]:
    """Put a specialist child-safety finding in front of an operator.

    Called only for codes from a specialist capability that a policy has
    activated (media_policy.active_specialist_codes); none is active at launch.
    A general classifier never reaches this: an adult score is not a
    child-safety finding. `open_child_safety_case_v1` only creates the internal
    case, and `external_report_status` stays `not_reported` until a named
    operator records a real referral. Nothing here reports externally.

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
