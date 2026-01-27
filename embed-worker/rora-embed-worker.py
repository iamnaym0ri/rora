import os
import time
import json
import math
import uuid
from typing import Any, Dict, List, Optional

import requests
from PIL import Image

import torch
import open_clip
import psycopg

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel


# ---------------- config ----------------

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if not DATABASE_URL:
    # You can still start the API endpoints without DB (for local testing),
    # but the poller will crash if you try to use it.
    print("[WARN] DATABASE_URL is not set. Job poller will be disabled.")

EMBED_MODEL = os.environ.get("EMBED_MODEL", "ViT-B-32")
EMBED_PRETRAINED = os.environ.get("EMBED_PRETRAINED", "laion2b_s34b_b79k")
WORKER_ID = os.environ.get("WORKER_ID", f"rora-embed-{uuid.uuid4().hex[:8]}")
POLL_INTERVAL_SEC = float(os.environ.get("POLL_INTERVAL_SEC", "1.0"))
MAX_IMAGES = int(os.environ.get("MAX_IMAGES", "4"))

RUN_POLLER = os.environ.get("RUN_POLLER", "0").strip() in ("1","true","yes","on")
LOAD_MODEL_ON_STARTUP = os.environ.get("LOAD_MODEL_ON_STARTUP", "0").strip() in ("1","true","yes","on")

AUTH_TOKEN = os.environ.get("AUTH_TOKEN", os.environ.get("EMBED_WORKER_TOKEN", "")).strip()

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
torch.set_grad_enabled(False)


# ---------------- model ----------------

app = FastAPI()

_model = None
_preprocess = None
_tokenizer = None


def _l2_normalize(x: torch.Tensor) -> torch.Tensor:
    return x / (x.norm(dim=-1, keepdim=True) + 1e-12)


def _as_float_list(x: torch.Tensor) -> List[float]:
    # x: (dim,) on CPU
    return [float(v) for v in x.tolist()]


def load_model():
    global _model, _preprocess, _tokenizer
    if _model is not None:
        return

    print(f"[model] loading {EMBED_MODEL} / {EMBED_PRETRAINED} on {DEVICE} ...")
    model, _, preprocess = open_clip.create_model_and_transforms(
        EMBED_MODEL,
        pretrained=EMBED_PRETRAINED,
        device=DEVICE,
    )
    tokenizer = open_clip.get_tokenizer(EMBED_MODEL)

    model.eval()
    _model = model
    _preprocess = preprocess
    _tokenizer = tokenizer

    # sanity: print embedding dim
    try:
        with torch.no_grad():
            t = tokenizer(["test"]).to(DEVICE)
            emb = _l2_normalize(model.encode_text(t))
            print("[model] text emb dim:", emb.shape[-1])
    except Exception as e:
        print("[model] dim check failed:", e)


@app.on_event("startup")
def _startup():
    # Option B: keep startup light. Only load the model if explicitly requested.
    if LOAD_MODEL_ON_STARTUP:
        load_model()


# ---------------- API ----------------

def _check_auth(auth_header: Optional[str]):
    if not AUTH_TOKEN:
        return
    if not auth_header:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    if auth_header.startswith("Bearer "):
        token = auth_header[len("Bearer "):].strip()
    else:
        token = auth_header.strip()
    if token != AUTH_TOKEN:
        raise HTTPException(status_code=403, detail="Invalid token")


class TextReq(BaseModel):
    text: str


@app.post("/embed/text")
def embed_text(req: TextReq, authorization: Optional[str] = Header(default=None)):
    _check_auth(authorization)
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Missing text")

    load_model()

    with torch.no_grad():
        tokens = _tokenizer([text]).to(DEVICE)
        emb = _model.encode_text(tokens)
        emb = _l2_normalize(emb)[0].detach().cpu()

    return {"embedding": _as_float_list(emb)}


class ImageReq(BaseModel):
    url: str


@app.post("/embed/image")
def embed_image(req: ImageReq, authorization: Optional[str] = Header(default=None)):
    _check_auth(authorization)
    url = (req.url or "").strip()
    if not url:
        raise HTTPException(status_code=400, detail="Missing url")

    load_model()
    img = fetch_image(url)
    if img is None:
        raise HTTPException(status_code=400, detail="Failed to fetch image")

    with torch.no_grad():
        inp = _preprocess(img).unsqueeze(0).to(DEVICE)
        emb = _model.encode_image(inp)
        emb = _l2_normalize(emb)[0].detach().cpu()

    return {"embedding": _as_float_list(emb)}


@app.get("/health")
def health():
    return {"ok": True, "worker_id": WORKER_ID, "device": DEVICE}



class ProcessResp(BaseModel):
    ok: bool
    claimed: int
    done: int
    errors: int
    worker_id: str


@app.post("/process")
def process_queue(
    max_jobs: int = 3,
    max_seconds: float = 25.0,
    authorization: Optional[str] = Header(default=None),
):
    """
    Option B: event-driven processor. Call this endpoint to claim+process jobs.
    Safe to call concurrently; job claiming uses SKIP LOCKED.
    """
    _check_auth(authorization)

    if not DATABASE_URL:
        raise HTTPException(status_code=500, detail="DATABASE_URL not set")

    max_jobs = int(max(1, min(max_jobs, 50)))
    max_seconds = float(max(1.0, min(max_seconds, 120.0)))

    t0 = time.time()
    claimed = 0
    done = 0
    errors = 0

    while claimed < max_jobs and (time.time() - t0) < max_seconds:
        # claim a batch of remaining jobs in one shot
        remaining = max_jobs - claimed
        rows = []
        try:
            with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
                with conn.cursor() as cur:
                    cur.execute(CLAIM_BATCH_SQL, (remaining, WORKER_ID))
                    rows = cur.fetchall() or []
                conn.commit()
        except Exception as e:
            # DB hiccup; don't spin forever
            raise HTTPException(status_code=500, detail=f"DB claim failed: {str(e)[:200]}")

        if not rows:
            break

        claimed += len(rows)

        # process each job sequentially (keep it simple + memory-safe)
        for (job_id, post_id, verse_type, payload) in rows:
            try:
                payload = payload or {}
                feats = compute_post_embeddings(payload)
                img_lit = vec_literal(feats["img_emb"])
                txt_lit = vec_literal(feats["txt_emb"])

                with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            UPSERT_FEATURES_SQL,
                            (
                                int(post_id),
                                str(verse_type),
                                img_lit,
                                txt_lit,
                                feats["emb_model"],
                                int(feats["emb_version"]),
                            ),
                        )
                        cur.execute(DONE_SQL, (int(job_id),))

                done += 1
            except Exception as e:
                errors += 1
                err_msg = str(e)[:900]
                try:
                    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                        with conn.cursor() as cur:
                            cur.execute(ERROR_SQL, (err_msg, int(job_id)))
                except Exception:
                    # swallow secondary failures
                    pass

        # small safety: if we’re close to the max_seconds budget, stop
        if (time.time() - t0) >= max_seconds:
            break

    return {"ok": True, "claimed": claimed, "done": done, "errors": errors, "worker_id": WORKER_ID}
# ---------------- job loop ----------------

CLAIM_SQL = """
with job as (
  select id
  from verse_embedding_jobs
  where status = 'pending'
  order by created_at asc
  limit 1
  for update skip locked
)
update verse_embedding_jobs j
set status = 'processing',
    attempts = j.attempts + 1,
    locked_at = now(),
    locked_by = %s,
    updated_at = now()
from job
where j.id = job.id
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

UPSERT_FEATURES_SQL = """
insert into verse_feed_post_features (
  post_id, verse_type,
  img_emb, txt_emb,
  emb_model, emb_version, emb_updated_at,
  updated_at
) values (
  %s, %s,
  %s::vector(512), %s::vector(512),
  %s, %s, now(),
  now()
)
on conflict (post_id, verse_type)
do update set
  img_emb = excluded.img_emb,
  txt_emb = excluded.txt_emb,
  emb_model = excluded.emb_model,
  emb_version = excluded.emb_version,
  emb_updated_at = excluded.emb_updated_at,
  updated_at = excluded.updated_at;
"""


def fetch_image(url: str) -> Optional[Image.Image]:
    try:
        r = requests.get(url, timeout=15)
        if r.status_code != 200:
            return None
        img = Image.open(io_bytes(r.content)).convert("RGB")
        return img
    except Exception:
        return None


def io_bytes(b: bytes):
    # tiny helper to avoid importing io globally in cold path
    import io
    return io.BytesIO(b)


def compute_post_embeddings(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    payload expected shape (from Node):
      {
        "media": [ { "url": "...", "kind": "image", ... }, ... ],
        "caption": "...",
      }
    """
    load_model()

    media = payload.get("media")
    if isinstance(media, str):
        try:
            media = json.loads(media)
        except Exception:
            media = None

    urls: List[str] = []
    if isinstance(media, list):
        # prefer cover, then first N images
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

    # --- image emb (avg over available images) ---
    img_embs = []
    for u in urls:
        img = fetch_image(u)
        if img is None:
            continue
        with torch.no_grad():
            inp = _preprocess(img).unsqueeze(0).to(DEVICE)
            emb = _l2_normalize(_model.encode_image(inp))[0].detach().cpu()
            img_embs.append(emb)

    if img_embs:
        img_emb = torch.stack(img_embs, dim=0).mean(dim=0)
        img_emb = _l2_normalize(img_emb)
    else:
        img_emb = None

    # --- text emb ---
    txt_emb = None
    if caption:
        with torch.no_grad():
            tokens = _tokenizer([caption]).to(DEVICE)
            txt_emb = _l2_normalize(_model.encode_text(tokens))[0].detach().cpu()

    return {
        "img_emb": _as_float_list(img_emb) if img_emb is not None else None,
        "txt_emb": _as_float_list(txt_emb) if txt_emb is not None else None,
        "emb_model": f"{EMBED_MODEL}/{EMBED_PRETRAINED}",
        "emb_version": 1,
    }


def vec_literal(arr: Optional[List[float]]) -> Optional[str]:
    if not arr:
        return None
    # already normalized in compute_post_embeddings
    return "[" + ",".join(f"{float(x):.6f}" for x in arr) + "]"


def run_forever():
    if not DATABASE_URL:
        print("[poller] disabled (no DATABASE_URL)")
        return

    print(f"[poller] starting as {WORKER_ID} ...")

    while True:
        try:
            with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
                with conn.cursor() as cur:
                    # claim
                    cur.execute(CLAIM_SQL, (WORKER_ID,))
                    row = cur.fetchone()
                    if not row:
                        conn.rollback()
                        time.sleep(POLL_INTERVAL_SEC)
                        continue

                    job_id, post_id, verse_type, payload = row
                    conn.commit()  # release lock quickly

            # compute outside the transaction
            try:
                payload = payload or {}
                feats = compute_post_embeddings(payload)
                img_lit = vec_literal(feats["img_emb"])
                txt_lit = vec_literal(feats["txt_emb"])

                # write results
                with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                    with conn.cursor() as cur:
                        cur.execute(
                            UPSERT_FEATURES_SQL,
                            (
                                int(post_id),
                                str(verse_type),
                                img_lit,
                                txt_lit,
                                feats["emb_model"],
                                int(feats["emb_version"]),
                            ),
                        )
                        cur.execute(DONE_SQL, (int(job_id),))

                print(f"[poller] done post_id={post_id} verse_type={verse_type}")

            except Exception as e:
                err_msg = str(e)[:900]
                with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
                    with conn.cursor() as cur:
                        cur.execute(ERROR_SQL, (err_msg, int(job_id)))
                print(f"[poller] ERROR job_id={job_id} post_id={post_id}: {err_msg}")

        except Exception as e:
            print("[poller] loop error:", e)
            time.sleep(max(1.0, POLL_INTERVAL_SEC))


# If you want the poller running in the same process as the API:
# run with:  python worker.py
if __name__ == "__main__":
    # Local/debug usage only. In Railway you should run:
    #   uvicorn rora_embed_worker:app --host 0.0.0.0 --port $PORT
    if RUN_POLLER:
        run_forever()
    else:
        print("[main] RUN_POLLER is false; start with uvicorn to use the HTTP API.")
