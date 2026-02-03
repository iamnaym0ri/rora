# rora_embed_worker.py
# Option B: HTTP-triggered processor (scale-to-zero friendly)
#
# IMPORTANT: This file is intentionally "lazy-import" hardened.
# Why? Because Railway's "Could not import module" error often means:
#   - the module exists, but a dependency inside (torch/open_clip/psycopg/Pillow) failed to import
# With lazy imports, the app can boot and you can hit /debug/imports to see what's missing.

import os
import time
import json
import uuid
import traceback
from typing import Any, Dict, List, Optional, Tuple

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

# ---------------- config ----------------

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
EMBED_MODEL = os.environ.get("EMBED_MODEL", "ViT-B-32")
EMBED_PRETRAINED = os.environ.get("EMBED_PRETRAINED", "laion2b_s34b_b79k")
WORKER_ID = os.environ.get("WORKER_ID", f"rora-embed-{uuid.uuid4().hex[:8]}")
MAX_IMAGES = int(os.environ.get("MAX_IMAGES", "4"))

# Poller is optional (debug only). For serverless, leave this off.
RUN_POLLER = os.environ.get("RUN_POLLER", "0").strip().lower() in ("1", "true", "yes", "on")
LOAD_MODEL_ON_STARTUP = os.environ.get("LOAD_MODEL_ON_STARTUP", "0").strip().lower() in ("1", "true", "yes", "on")

AUTH_TOKEN = os.environ.get("AUTH_TOKEN", os.environ.get("EMBED_WORKER_TOKEN", "")).strip()

# NEW: canonical matching controls (safe defaults)
AESTHETIC_MATCH_THRESH = float(os.environ.get("AESTHETIC_MATCH_THRESH", "0.24"))
AESTHETIC_TOPK = int(os.environ.get("AESTHETIC_TOPK", "3"))

# NEW: embedding + labeling versions (keeps experiments cheap)
EMB_VERSION = int(os.environ.get("EMB_VERSION", "1"))
LABEL_VERSION = int(os.environ.get("LABEL_VERSION", "1"))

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


def _lazy_requests_pil():
    requests = _import_or_500("requests", "requests")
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

    print(f"[model] loading {EMBED_MODEL} / {EMBED_PRETRAINED} on {device} ...", flush=True)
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
        tb = traceback.format_exc()
        print("[model] load failed:\n", tb, flush=True)
        raise HTTPException(status_code=500, detail=f"Model load failed: {type(e).__name__}: {str(e)}")

    try:
        with torch.no_grad():
            t = _tokenizer(["test"]).to(device)
            emb = _l2_normalize(_model.encode_text(t), torch)
            print("[model] text emb dim:", emb.shape[-1], flush=True)
    except Exception as e:
        print("[model] dim check failed:", e, flush=True)


@app.on_event("startup")
def _startup():
    if LOAD_MODEL_ON_STARTUP:
        load_model()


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
        tb = traceback.format_exc()
        print("[embed/text] error:\n", tb, flush=True)
        raise HTTPException(status_code=500, detail=f"embed/text failed: {type(e).__name__}: {str(e)}")


@app.post("/embed/image")
def embed_image(req: ImageReq, authorization: Optional[str] = Header(default=None)):
    _check_auth(authorization)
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
        tb = traceback.format_exc()
        print("[embed/image] error:\n", tb, flush=True)
        raise HTTPException(status_code=500, detail=f"embed/image failed: {type(e).__name__}: {str(e)}")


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

    t0 = time.time()
    claimed = 0
    done = 0
    errors = 0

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
            tb = traceback.format_exc()
            print("[process] DB claim failed:\n", tb, flush=True)
            raise HTTPException(status_code=500, detail=f"DB claim failed: {type(e).__name__}: {str(e)[:200]}")

        if not rows:
            break

        claimed += len(rows)

        for (job_id, post_id, verse_type, payload) in rows:
            try:
                payload = payload or {}

                # mode:
                #   - "embed": compute embeddings + label (old behavior)
                #   - "label": ONLY re-label using existing embeddings in verse_feed_post_features
                #   - "auto": prefer label-only if embeddings exist and are up-to-date, else embed
                mode = str(payload.get("mode") or "embed").strip().lower()
                force_embed = bool(payload.get("force_embed") or False)

                # allow per-job overrides (optional)
                thresh = float(payload.get("thresh") or AESTHETIC_MATCH_THRESH)
                topk = int(payload.get("topk") or AESTHETIC_TOPK)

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
                                top_aesthetics = None
                                top_sim = None

                                if query_lit:
                                    top_aesthetic, top_sim, top_aesthetics = classify_aesthetic(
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
                                                int(post_id),
                                                str(verse_type),
                                            ),
                                        )

                                cur.execute(DONE_SQL, (int(job_id),))

                                done += 1
                                continue  # next job

                # ---------------- embed path (old behavior) ----------------
                feats = compute_post_embeddings(payload)

                img_lit = vec_literal(feats.get("img_emb"))
                txt_lit = vec_literal(feats.get("txt_emb"))

                # NEW: canonical matching (uses img_emb first, then txt_emb)
                query_lit = img_lit or txt_lit

                top_aesthetic = None
                top_aesthetics = None
                top_sim = None

                with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                    with conn.cursor() as cur:
                        if query_lit:
                            top_aesthetic, top_sim, top_aesthetics = classify_aesthetic(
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

                done += 1

            except Exception as e:
                errors += 1
                tb = traceback.format_exc()
                print(f"[process] ERROR job_id={job_id} post_id={post_id}:\n", tb, flush=True)
                err_msg = f"{type(e).__name__}: {str(e)}"[:900]
                try:
                    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                        with conn.cursor() as cur:
                            cur.execute(ERROR_SQL, (err_msg, int(job_id)))
                except Exception:
                    pass

        if (time.time() - t0) >= max_seconds:
            break

    return {"ok": True, "claimed": claimed, "done": done, "errors": errors, "worker_id": WORKER_ID}


# ---------------- SQL ----------------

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

ERROR_SQL = """
update verse_embedding_jobs
set status = 'error',
    last_error = %s,
    updated_at = now()
where id = %s;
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
    updated_at = now()
where post_id = %s and verse_type = %s;
"""

# NEW: top-k canonical lookup (pgvector cosine distance via <=>)
TOPK_CANON_SQL = """
select seed_key,
       (1 - (seed_emb <=> %s::vector(512))) as sim
from verse_aesthetics_seed
where verse_type = %s
  and kind = 'canonical'
  and is_active = true
  and seed_emb is not null
order by seed_emb <=> %s::vector(512)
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


# ---------------- canonical matching helper ----------------

def classify_aesthetic(
    cur,
    verse_type: str,
    emb_lit: str,
    topk: int = 3,
    thresh: float = 0.34
) -> Tuple[Optional[str], Optional[float], Optional[List[str]]]:
    """
    Returns:
      top_aesthetic (str or None),
      top_sim (float or None),
      top_aesthetics (list[str] or None)
    """
    try:
        cur.execute(TOPK_CANON_SQL, (emb_lit, verse_type, emb_lit, int(topk)))
        rows = cur.fetchall() or []
        if not rows:
            return (None, None, None)

        # rows: [(seed_key, sim), ...]
        top_key = rows[0][0]
        top_sim = float(rows[0][1]) if rows[0][1] is not None else None
        top_list = [r[0] for r in rows if r and r[0]]

        if top_sim is not None and top_sim >= float(thresh):
            return (str(top_key), float(top_sim), top_list)

        # below threshold: keep top_list + sim for debugging, label is NULL (emergent pool)
        return (None, float(top_sim) if top_sim is not None else None, top_list)

    except Exception as e:
        # fail-safe: don't crash the worker just because matching had an issue
        print("[classify] error:", type(e).__name__, str(e)[:200], flush=True)
        return (None, None, None)


# ---------------- embedding helpers ----------------

def io_bytes(b: bytes):
    import io
    return io.BytesIO(b)


def fetch_image(url: str):
    requests, PIL = _lazy_requests_pil()
    Image = PIL.Image
    try:
        r = requests.get(url, timeout=15)
        if r.status_code != 200:
            return None
        img = Image.open(io_bytes(r.content)).convert("RGB")
        return img
    except Exception:
        return None


def compute_post_embeddings(payload: Dict[str, Any]) -> Dict[str, Any]:
    load_model()

    torch, _ = _lazy_torch_openclip()
    device = _get_device()

    media = payload.get("media")
    if isinstance(media, str):
        try:
            media = json.loads(media)
        except Exception:
            media = None

    urls: List[str] = []
    if isinstance(media, list):
        cover = None
        for m in media:
            if isinstance(m, dict) and m.get("isCover"):
                cover = m.get("url")
                break
        if cover:
            urls.append(str(cover))
        for m in media:
            if len(urls) >= MAX_IMAGES:
                break
            if not isinstance(m, dict):
                continue
            if m.get("kind") and str(m.get("kind")) != "image":
                continue
            u = m.get("url") or m.get("image") or m.get("src")
            if u and str(u) not in urls:
                urls.append(str(u))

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
    if not DATABASE_URL:
        print("[poller] disabled (no DATABASE_URL)")
        return
    print(f"[poller] starting as {WORKER_ID} ...", flush=True)
    while True:
        try:
            process_queue(
                max_jobs=3,
                max_seconds=25.0,
                authorization=(f"Bearer {AUTH_TOKEN}" if AUTH_TOKEN else None),
            )
        except Exception as e:
            print("[poller] loop error:", e, flush=True)
        time.sleep(max(1.0, float(poll_interval_sec)))


if __name__ == "__main__":
    if RUN_POLLER:
        run_forever()
    else:
        print("[main] RUN_POLLER is false; start with uvicorn to use the HTTP API.", flush=True)
