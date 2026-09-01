#!/usr/bin/env python3
"""
Wave 1: Canonical Expansion — 34 new provisional canonical aesthetics.

Loads CLIP ViT-B-32 (laion2b_s34b_b79k), encodes multi-dimensional text prompts,
computes positive centroids with conditional negative correction, validates
pairwise similarity, and inserts into verse_aesthetics_seed.

Usage:
  DATABASE_URL="postgresql://..." python expand_canonicals.py
  python expand_canonicals.py --dry-run   # skip DB insertion
"""

import argparse
import json
import os
import sys
import datetime
import uuid
from pathlib import Path

import numpy as np

# --------------- CLI args ---------------

parser = argparse.ArgumentParser(description="Wave 1 canonical expansion")
parser.add_argument("--dry-run", action="store_true", help="Compute and report only, skip DB writes")
parser.add_argument("--database-url", type=str, default=None, help="Override DATABASE_URL")
parser.add_argument("--report-dir", type=str, default=None, help="Directory for validation report")
parser.add_argument("--dump-centroids", type=str, default=None,
                    help="Write the final corrected centroids to this .npz path. These are "
                         "the exact vectors a real run would write, so threshold tuning "
                         "measured against them is faithful rather than approximate.")
parser.add_argument("--no-db", action="store_true",
                    help="Dry run with no database at all. Valid only when the payload "
                         "supersedes every live canonical, so the DB load would contribute "
                         "nothing to the comparison space.")
ARGS = parser.parse_args()

# --------------- resolve DATABASE_URL ---------------

DATABASE_URL = "" if ARGS.no_db else (ARGS.database_url or os.environ.get("DATABASE_URL", "").strip())

if ARGS.no_db and not ARGS.dry_run:
    print("ERROR: --no-db is only valid with --dry-run (writes need a database).")
    sys.exit(1)

if not DATABASE_URL and not ARGS.no_db:
    env_path = Path(__file__).resolve().parent.parent / "backend-logic" / ".env"
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            line = line.strip()
            if line.startswith("DATABASE_URL="):
                DATABASE_URL = line.split("=", 1)[1].strip()
                break

if not DATABASE_URL and not ARGS.dry_run:
    print("ERROR: DATABASE_URL not set. Use --database-url, env var, or place in backend-logic/.env")
    sys.exit(1)

# Strip Supavisor-specific params that psycopg doesn't understand
if DATABASE_URL:
    from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
    _parsed = urlparse(DATABASE_URL)
    _params = parse_qs(_parsed.query)
    _params.pop("uselibpqcompat", None)
    _clean_query = urlencode({k: v[0] for k, v in _params.items()})
    DATABASE_URL = urlunparse(_parsed._replace(query=_clean_query))

# --------------- CLIP model ---------------

EMBED_MODEL = "ViT-B-32"
EMBED_PRETRAINED = "laion2b_s34b_b79k"
EMBED_DIM = 512

print(f"[1/12] Loading CLIP model {EMBED_MODEL} ({EMBED_PRETRAINED})...")

import torch
import open_clip

device = "cuda" if torch.cuda.is_available() else "cpu"
model, _, preprocess = open_clip.create_model_and_transforms(
    EMBED_MODEL, pretrained=EMBED_PRETRAINED, device=device
)
tokenizer = open_clip.get_tokenizer(EMBED_MODEL)
model.eval()
print(f"  Model loaded on {device}")

# --------------- helpers ---------------

def encode_text(prompt: str) -> np.ndarray:
    """Encode a single text prompt through CLIP, return L2-normalized 512-dim vector."""
    tokens = tokenizer(prompt)
    if tokens.shape[1] > 77:
        # Split at midpoint, encode both halves, average
        words = prompt.split()
        mid = len(words) // 2
        half1 = " ".join(words[:mid])
        half2 = " ".join(words[mid:])
        v1 = _encode_single(half1)
        v2 = _encode_single(half2)
        avg = (v1 + v2) / 2.0
        avg /= np.linalg.norm(avg) + 1e-12
        return avg
    return _encode_single(prompt)


def _encode_single(text: str) -> np.ndarray:
    tokens = tokenizer(text).to(device)
    with torch.no_grad():
        emb = model.encode_text(tokens)
    emb = emb.squeeze(0).cpu().numpy().astype(np.float64)
    emb /= np.linalg.norm(emb) + 1e-12
    return emb


def compute_centroid(prompts: list[str]) -> np.ndarray:
    """Encode all prompts, average, L2-normalize."""
    vecs = [encode_text(p) for p in prompts]
    centroid = np.mean(vecs, axis=0)
    centroid /= np.linalg.norm(centroid) + 1e-12
    return centroid


def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    return float(np.dot(a, b))


def vec_to_pg_literal(v: np.ndarray) -> str:
    """Format as pgvector literal: '[0.1,0.2,...]'"""
    return "[" + ",".join(f"{x:.8f}" for x in v) + "]"

# --------------- 34 new aesthetics ---------------

# The 100 authored bundles live in their own generated module. It is produced by
# backend-logic/scripts/synthesizeCanonical101.mjs from the three delivered result
# files and must not be hand-edited — regenerate it instead.
#
# It replaces the inline Wave 1 list that used to sit here.
from canonical_bundles_101 import NEW_AESTHETICS  # noqa: E402

# RETIRED — seeds deliberately dropped, which omission alone does NOT accomplish.
#
# A retired aesthetic is simply absent from NEW_AESTHETICS, so the replacement
# guard below RETAINS it as an "existing" canonical: it keeps its old vector in
# the comparison space and stays is_active = true, which means classification
# goes on using the very vector the retirement was a verdict against. Retiring
# has to be an explicit write.
RETIRED_KEYS = {
    # kept 0 of the 12 images nearest its own vector, and those resolved to
    # dreamcore / weirdcore / cybercore / alt — the signature of a bare colour
    # word. Its territory is already held by barbiecore, coquette, softgirl,
    # pastel_goth and rose_baroque.
    "pink": "bare colour word; no ownable surface",
}

# --------------- STEP 2-3: DB connection + existing canonicals ---------------

print(f"[2/12] Connecting to database...")

existing_canonicals = {}  # seed_key -> np.ndarray

if DATABASE_URL:
    import psycopg

    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT seed_key, seed_emb::text
                FROM verse_aesthetics_seed
                WHERE kind = 'canonical' AND is_active = true AND seed_emb IS NOT NULL
                  AND verse_type = 'aesthetics'
                ORDER BY created_at
            """)
            rows = cur.fetchall()
            for seed_key, emb_str in rows:
                # parse pgvector string '[0.1,0.2,...]'
                vals = [float(x) for x in emb_str.strip("[]").split(",")]
                vec = np.array(vals, dtype=np.float64)
                vec /= np.linalg.norm(vec) + 1e-12
                existing_canonicals[seed_key] = vec

    print(f"  Loaded {len(existing_canonicals)} existing canonicals: {list(existing_canonicals.keys())}")
    for k, v in existing_canonicals.items():
        assert v.shape == (EMBED_DIM,), f"Existing {k} has wrong dims: {v.shape}"
else:
    print("  No DATABASE_URL — skipping existing canonical load (dry-run)")

# --------------- REPLACEMENT GUARD ---------------
#
# This script was written for an INCREMENTAL expansion: a set of brand-new
# aesthetics added alongside the canonicals already in the database, where
# NEW_AESTHETICS and existing_canonicals were disjoint by construction.
#
# That assumption breaks the moment a run REPLACES an aesthetic that already
# exists — which is the whole shape of the 101-bundle rebuild, where all 40 live
# canonicals are re-authored. Without this guard:
#
#   all_keys = list(existing_canonicals) + list(positive_centroids)
#
# is a LIST, not a set, so every replaced key appears twice. Each duplicate then
# self-pairs in the similarity matrix at cosine 1.0, clearing both the 0.45
# confusion gate and the 0.55 escalation gate, so the run invents one spurious
# confusion pair per replaced aesthetic and applies negative correction to fix a
# collision between a bundle and itself. Worse, `all_keys.index(key)` returns the
# FIRST occurrence — the stale DB entry — so the escalation step reads and writes
# the wrong matrix positions entirely.
#
# The fix is to drop any existing canonical this run is replacing: its new
# centroid is authoritative, and its old vector must not sit beside it in the
# comparison space.
_replacing = {a["seed_key"] for a in NEW_AESTHETICS} | set(RETIRED_KEYS)
_superseded = sorted(_replacing & set(existing_canonicals))
if _superseded:
    for k in _superseded:
        del existing_canonicals[k]
    print(f"  Replacement guard: dropped {len(_superseded)} superseded canonical(s) "
          f"from the comparison set — their new bundles are authoritative")
    print(f"    {', '.join(_superseded)}")
assert not (set(existing_canonicals) & _replacing), "existing/new key overlap survived the guard"
print(f"  Comparison space: {len(existing_canonicals)} retained existing + "
      f"{len(NEW_AESTHETICS)} authored = {len(existing_canonicals) + len(NEW_AESTHETICS)} unique")

# --------------- STEP 5: Encode positive prompts ---------------

print(f"[5/12] Encoding {len(NEW_AESTHETICS)} new aesthetics ({sum(len(a['positive']) for a in NEW_AESTHETICS)} total prompts)...")

positive_centroids = {}  # seed_key -> np.ndarray

for i, aes in enumerate(NEW_AESTHETICS):
    key = aes["seed_key"]
    centroid = compute_centroid(aes["positive"])
    positive_centroids[key] = centroid
    if (i + 1) % 10 == 0:
        print(f"  Encoded {i + 1}/{len(NEW_AESTHETICS)}...")

print(f"  All positive centroids computed ({len(positive_centroids)} aesthetics)")

# --------------- STEP 6: Pairwise similarity matrix (all 40) ---------------

print("[6/12] Computing pairwise cosine similarity matrix...")

all_keys = list(existing_canonicals.keys()) + list(positive_centroids.keys())
all_vecs = {}
all_vecs.update(existing_canonicals)
all_vecs.update(positive_centroids)

n = len(all_keys)
sim_matrix = np.zeros((n, n))
for i in range(n):
    for j in range(n):
        sim_matrix[i, j] = cosine_sim(all_vecs[all_keys[i]], all_vecs[all_keys[j]])

print(f"  {n}x{n} matrix computed")

# --------------- STEP 7: Identify confusion pairs ---------------

print("[7/12] Identifying confusion pairs (similarity > 0.45)...")

CONFUSION_THRESH = 0.45
confusion_pairs = []
new_key_set = set(positive_centroids.keys())

for i in range(n):
    for j in range(i + 1, n):
        if sim_matrix[i, j] > CONFUSION_THRESH:
            confusion_pairs.append((all_keys[i], all_keys[j], sim_matrix[i, j]))

confusion_pairs.sort(key=lambda x: -x[2])

# keys that need negative correction (only new aesthetics in confusion pairs)
needs_correction = set()
for a, b, s in confusion_pairs:
    if a in new_key_set:
        needs_correction.add(a)
    if b in new_key_set:
        needs_correction.add(b)

print(f"  Found {len(confusion_pairs)} confusion pairs")
for a, b, s in confusion_pairs:
    print(f"    {a} <-> {b}: {s:.4f}")
print(f"  {len(needs_correction)} new aesthetics need negative correction")

# --------------- STEP 8: Apply conditional negative correction ---------------

print("[8/12] Applying conditional negative correction...")

NEG_WEIGHT = 0.3
corrected_centroids = dict(positive_centroids)  # copy
aes_by_key = {a["seed_key"]: a for a in NEW_AESTHETICS}

corrections_applied = {}
for key in needs_correction:
    aes = aes_by_key[key]
    neg_prompts = aes.get("negative", [])
    if not neg_prompts:
        continue

    neg_centroid = compute_centroid(neg_prompts)
    pos = positive_centroids[key]
    corrected = pos - NEG_WEIGHT * neg_centroid
    corrected /= np.linalg.norm(corrected) + 1e-12
    corrected_centroids[key] = corrected
    corrections_applied[key] = {
        "before_sim_max": None,  # filled in recompute
        "after_sim_max": None,
        "neg_weight": NEG_WEIGHT,
    }

print(f"  Applied negative correction to {len(corrections_applied)} aesthetics")

# --------------- STEP 9: Recompute and escalate ---------------

print("[9/12] Recomputing pairwise matrix with corrections...")

all_vecs_corrected = {}
all_vecs_corrected.update(existing_canonicals)
all_vecs_corrected.update(corrected_centroids)

sim_matrix_corrected = np.zeros((n, n))
for i in range(n):
    for j in range(n):
        sim_matrix_corrected[i, j] = cosine_sim(
            all_vecs_corrected[all_keys[i]], all_vecs_corrected[all_keys[j]]
        )

# check if any pair still > 0.55 — escalate to 0.4 weight
ESCALATE_THRESH = 0.55
escalated = []
for a, b, orig_sim in confusion_pairs:
    i = all_keys.index(a)
    j = all_keys.index(b)
    new_sim = sim_matrix_corrected[i, j]
    if new_sim > ESCALATE_THRESH:
        # try 0.4 weight for both aesthetics in the pair
        for key in [a, b]:
            if key not in new_key_set:
                continue
            aes = aes_by_key.get(key)
            if not aes or not aes.get("negative"):
                continue
            neg_centroid = compute_centroid(aes["negative"])
            pos = positive_centroids[key]
            corrected = pos - 0.4 * neg_centroid
            corrected /= np.linalg.norm(corrected) + 1e-12
            corrected_centroids[key] = corrected
            all_vecs_corrected[key] = corrected
            if key in corrections_applied:
                corrections_applied[key]["neg_weight"] = 0.4
        escalated.append((a, b, orig_sim, new_sim))

# final recompute after escalation
if escalated:
    for i in range(n):
        for j in range(n):
            sim_matrix_corrected[i, j] = cosine_sim(
                all_vecs_corrected[all_keys[i]], all_vecs_corrected[all_keys[j]]
            )

# fill before/after data for corrections
for key in corrections_applied:
    i = all_keys.index(key)
    before_sims = [sim_matrix[i, j] for j in range(n) if j != i]
    after_sims = [sim_matrix_corrected[i, j] for j in range(n) if j != i]
    corrections_applied[key]["before_sim_max"] = max(before_sims)
    corrections_applied[key]["after_sim_max"] = max(after_sims)

print(f"  Escalated {len(escalated)} pairs to 0.4 weight")

# --------------- STEP 10: Validation report ---------------

if ARGS.dump_centroids:
    import numpy as _np
    _keys = sorted(corrected_centroids)
    _np.savez(ARGS.dump_centroids,
              keys=_np.array(_keys),
              vecs=_np.stack([corrected_centroids[k] for k in _keys]))
    print(f"  Dumped {len(_keys)} corrected centroids -> {ARGS.dump_centroids}")

print("[10/12] Generating validation report...")

report_lines = []
report_lines.append("=" * 72)
report_lines.append("WAVE 1 CANONICAL EXPANSION — VALIDATION REPORT")
report_lines.append(f"Generated: {datetime.datetime.utcnow().isoformat()}Z")
report_lines.append(f"Total canonicals: {n} ({len(existing_canonicals)} existing + {len(NEW_AESTHETICS)} new)")
report_lines.append("=" * 72)
report_lines.append("")

# all pairs sorted by similarity
report_lines.append("PAIRWISE SIMILARITY (descending):")
report_lines.append("-" * 50)
all_pairs = []
for i in range(n):
    for j in range(i + 1, n):
        all_pairs.append((all_keys[i], all_keys[j], sim_matrix_corrected[i, j]))
all_pairs.sort(key=lambda x: -x[2])

warnings_055 = 0
warnings_070 = 0
for a, b, s in all_pairs:
    flag = ""
    if s > 0.70:
        flag = " *** CRITICAL ***"
        warnings_070 += 1
    elif s > 0.55:
        flag = " ** WARNING **"
        warnings_055 += 1
    report_lines.append(f"  {a:20s} <-> {b:20s}: {s:.4f}{flag}")

report_lines.append("")
report_lines.append(f"Pairs > 0.55 (WARNING): {warnings_055}")
report_lines.append(f"Pairs > 0.70 (CRITICAL): {warnings_070}")
report_lines.append("")

# before/after for corrected
if corrections_applied:
    report_lines.append("NEGATIVE CORRECTION APPLIED:")
    report_lines.append("-" * 50)
    for key, info in sorted(corrections_applied.items()):
        report_lines.append(
            f"  {key:20s}: weight={info['neg_weight']:.1f}  "
            f"max_sim_before={info['before_sim_max']:.4f}  "
            f"max_sim_after={info['after_sim_max']:.4f}"
        )
    report_lines.append("")

# escalated pairs
if escalated:
    report_lines.append("ESCALATED PAIRS (weight increased to 0.4):")
    report_lines.append("-" * 50)
    for a, b, orig, after_first in escalated:
        i = all_keys.index(a)
        j = all_keys.index(b)
        final = sim_matrix_corrected[i, j]
        report_lines.append(f"  {a} <-> {b}: {orig:.4f} -> {after_first:.4f} -> {final:.4f}")
    report_lines.append("")

report_text = "\n".join(report_lines)
print(report_text)

# save report to file
report_dir = Path(ARGS.report_dir) if ARGS.report_dir else Path(__file__).resolve().parent.parent / "docs" / "reports"
report_dir.mkdir(parents=True, exist_ok=True)
report_path = report_dir / f"wave1-expansion-validation-{datetime.date.today()}.txt"
report_path.write_text(report_text, encoding="utf-8")
print(f"\n  Report saved to {report_path}")

# --------------- STEP 11: Insert into database ---------------

if ARGS.dry_run:
    print("\n[11/12] DRY RUN — skipping DB insertion")
    print("[12/12] DRY RUN — skipping keyword generation in DB")
    print("\nDone (dry run). Review the report above.")
    sys.exit(0)

print("\n[11/12] Inserting 34 new provisional canonicals into verse_aesthetics_seed...")

INSERT_SQL = """
INSERT INTO verse_aesthetics_seed (
    id, verse_type, seed_key, kind, title, subtitle, seed_text,
    seed_tags, image_url, sample_post_id,
    seed_vec, seed_emb,
    n_posts, is_active, meta, created_at, updated_at
) VALUES (
    %s, 'aesthetics', %s, 'canonical', %s, NULL, NULL,
    %s, NULL, NULL,
    %s, %s::vector(512),
    0, true, %s, NOW(), NOW()
)
ON CONFLICT (verse_type, seed_key) DO UPDATE SET
    title = EXCLUDED.title,
    seed_tags = EXCLUDED.seed_tags,
    seed_vec = EXCLUDED.seed_vec,
    seed_emb = EXCLUDED.seed_emb,
    meta = EXCLUDED.meta,
    updated_at = NOW()
"""

with psycopg.connect(DATABASE_URL, autocommit=False) as conn:
    with conn.cursor() as cur:
        # check for unique constraint existence
        cur.execute("""
            SELECT 1 FROM pg_constraint
            WHERE conname LIKE '%verse_aesthetics_seed%'
              AND contype = 'u'
        """)
        has_unique = cur.fetchone() is not None

        if not has_unique:
            # create unique constraint for upsert
            print("  Creating unique constraint on (verse_type, seed_key)...")
            cur.execute("""
                ALTER TABLE verse_aesthetics_seed
                ADD CONSTRAINT verse_aesthetics_seed_verse_type_seed_key_key
                UNIQUE (verse_type, seed_key)
            """)

        # Retire first, so a seed being stood down cannot survive as an active
        # competitor in the same transaction that installs its replacements.
        # is_active = false is what the classifier reads; deleting the row would
        # break the foreign keys on content already labelled with it.
        retired_count = 0
        for rk, why in RETIRED_KEYS.items():
            cur.execute(
                """
                UPDATE verse_aesthetics_seed
                   SET is_active = false,
                       meta = coalesce(meta, '{}'::jsonb)
                              || jsonb_build_object('retired_reason', %s::text,
                                                    'retired_at', NOW()::text),
                       updated_at = NOW()
                 WHERE verse_type = 'aesthetics' AND kind = 'canonical'
                   AND seed_key = %s AND is_active = true
                """,
                (why, rk),
            )
            if cur.rowcount:
                retired_count += cur.rowcount
                print(f"  Retired '{rk}' (is_active -> false): {why}")
        if RETIRED_KEYS and not retired_count:
            print(f"  Retirement: nothing to do — {list(RETIRED_KEYS)} already inactive or absent")

        inserted = 0
        for aes in NEW_AESTHETICS:
            key = aes["seed_key"]
            vec = corrected_centroids[key]
            emb_literal = vec_to_pg_literal(vec)

            # seed_vec: one-hot for this aesthetic
            seed_vec = {key: 1.0}

            meta = {
                "status": "provisional",
                "method": "text-centroid",
                "wave": "wave1",
                "model": f"{EMBED_MODEL}/{EMBED_PRETRAINED}",
                "n_positive_prompts": len(aes["positive"]),
                "n_negative_prompts": len(aes.get("negative", [])),
                "neg_correction_applied": key in corrections_applied,
                "neg_weight": corrections_applied.get(key, {}).get("neg_weight", 0),
                "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
            }

            row_id = str(uuid.uuid4())
            cur.execute(INSERT_SQL, (
                row_id,
                key,
                aes["title"],
                aes["tags"],
                json.dumps(seed_vec),
                emb_literal,
                json.dumps(meta),
            ))
            inserted += 1

        conn.commit()
        print(f"  Inserted/updated {inserted} rows")

# --------------- STEP 12: Store similarity snapshot ---------------

print("[12/12] Storing similarity snapshot in verse_canonical_similarity_snapshots...")

snapshot_data = {
    "keys": all_keys,
    "matrix": [[round(float(sim_matrix_corrected[i, j]), 6) for j in range(n)] for i in range(n)],
}

warning_texts = []
for a, b, s in all_pairs:
    if s > 0.55:
        warning_texts.append(f"{a} <-> {b}: {s:.4f}")

with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        # create snapshot table if not exists
        cur.execute("""
            CREATE TABLE IF NOT EXISTS verse_canonical_similarity_snapshots (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                wave_version TEXT NOT NULL,
                total_canonicals INTEGER,
                pairs_above_055 INTEGER,
                pairs_above_070 INTEGER,
                full_matrix JSONB,
                warnings TEXT[]
            )
        """)

        cur.execute("""
            INSERT INTO verse_canonical_similarity_snapshots (
                wave_version, total_canonicals, pairs_above_055,
                pairs_above_070, full_matrix, warnings
            ) VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            "wave1",
            n,
            warnings_055,
            warnings_070,
            json.dumps(snapshot_data),
            warning_texts if warning_texts else None,
        ))

# final verification
with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        cur.execute("""
            SELECT COUNT(*) FROM verse_aesthetics_seed
            WHERE kind = 'canonical' AND is_active = true AND verse_type = 'aesthetics'
        """)
        total = cur.fetchone()[0]
        print(f"\n  Total active canonicals in DB: {total}")
        # Wave 1 hardcoded 40 here. The expected count is now derived from what
        # this run actually authored, so the check keeps working as the
        # vocabulary changes size instead of failing after a successful write.
        expected = len(NEW_AESTHETICS)
        assert total == expected, (
            f"Expected {expected} active canonicals, found {total}. "
            "Some seed outside this payload is still active, or an upsert failed."
        )

print("\nCanonical expansion complete.")
print(f"  - {len(NEW_AESTHETICS)} provisional canonicals inserted")
print(f"  - {len(corrections_applied)} had negative correction applied")
print(f"  - {warnings_055} pairs above 0.55 (WARNING)")
print(f"  - {warnings_070} pairs above 0.70 (CRITICAL)")
print(f"  - Report: {report_path}")
