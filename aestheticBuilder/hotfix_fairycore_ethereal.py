#!/usr/bin/env python3
"""
Wave 1 Hotfix: Separate fairycore <-> ethereal (0.709 CRITICAL pair).
Re-encodes both with 5 negative prompts each (2 original + 3 targeted).
"""

import json
import os
import sys
import datetime
from pathlib import Path
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

import numpy as np
import torch
import open_clip

# --------------- DB URL ---------------

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if not DATABASE_URL:
    env_path = Path(__file__).resolve().parent.parent / "backend-logic" / ".env"
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            if line.strip().startswith("DATABASE_URL="):
                DATABASE_URL = line.strip().split("=", 1)[1].strip()
                break

if not DATABASE_URL:
    print("ERROR: DATABASE_URL not set")
    sys.exit(1)

_parsed = urlparse(DATABASE_URL)
_params = parse_qs(_parsed.query)
_params.pop("uselibpqcompat", None)
DATABASE_URL = urlunparse(_parsed._replace(query=urlencode({k: v[0] for k, v in _params.items()})))

# --------------- CLIP model ---------------

print("[1] Loading CLIP model...")
device = "cuda" if torch.cuda.is_available() else "cpu"
model, _, _ = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k", device=device)
tokenizer = open_clip.get_tokenizer("ViT-B-32")
model.eval()
print(f"  Loaded on {device}")


def encode_text(prompt: str) -> np.ndarray:
    tokens = tokenizer(prompt).to(device)
    with torch.no_grad():
        emb = model.encode_text(tokens)
    emb = emb.squeeze(0).cpu().numpy().astype(np.float64)
    emb /= np.linalg.norm(emb) + 1e-12
    return emb


def compute_centroid(prompts: list) -> np.ndarray:
    vecs = [encode_text(p) for p in prompts]
    c = np.mean(vecs, axis=0)
    c /= np.linalg.norm(c) + 1e-12
    return c


def cosine_sim(a, b):
    return float(np.dot(a, b))


def vec_to_pg(v):
    return "[" + ",".join(f"{x:.8f}" for x in v) + "]"


# --------------- positive prompts (same as expansion) ---------------

FAIRYCORE_POS = [
    "fairycore outfit with flowy translucent layered skirt, flower crown of tiny blossoms, barefoot with ankle bracelets, delicate silver butterfly jewelry",
    "enchanted forest clearing with bioluminescent mushrooms, sunbeams through dense canopy, moss-covered stones with tiny flowers, fairy ring of toadstools",
    "soft iridescent pastels, lavender, mint green, pale pink shimmer, morning dew sparkle, warm forest light, gentle bokeh photography",
    "dewdrops on spiderwebs, translucent butterfly wings, crystal pendants catching light, fairy lights in glass jars, dried pressed flower collections",
    "fairycore beauty with glitter on cheekbones, ethereal soft focus, flowers braided into loose flowing hair, shimmery iridescent eyeshadow, pointed ear cuffs",
    "fairycore inspired by midsummer folklore, woodland sprites, enchanted gardens, Studio Ghibli forest scenes, whimsical nature magic",
]

ETHEREAL_POS = [
    "ethereal outfit with flowing translucent white gown, sheer layered fabric blowing in wind, bare feet, minimal silver jewelry, otherworldly delicate silhouette",
    "misty lake shore at dawn with soft fog rolling over still water, pale light through dense forest, dreamy overgrown garden with morning dew",
    "pale silver, soft white, muted lavender, translucent ice blue, gentle overexposed backlighting, ethereal soft focus, transcendent fragile beauty",
    "sheer organza fabric floating in water, morning frost on petals, translucent butterfly wings, soft fog, refracted light through crystals, gossamer threads",
    "ethereal beauty with luminous pale skin, silvery highlight on cheekbones, soft flowing loose hair, barely-visible natural brow, otherworldly ghostly glow",
    "ethereal aesthetic inspired by Pre-Raphaelite Brotherhood paintings, Ophelia floating in water, Nordic folklore, celestial beings, transcendent beauty beyond human",
]

# --------------- expanded negative prompts (2 original + 3 targeted) ---------------

FAIRYCORE_NEG = [
    # Original 2
    "goblincore with dirt, bones, mushrooms on rotting logs, chaotic messy nature hoarding, and feral energy",
    "witchcore with dark candles, spell books, occult symbols, crystals on black velvet, and dark mystical power",
    # New 3 targeting ethereal
    "ethereal misty lakeside dawn with pale ghostly figure in translucent white gown, Pre-Raphaelite painting mood, soft fog over still water, otherworldly melancholy",
    "ethereal floating sheer fabric in water, pale silver and ice blue tones, haunting otherworldly beauty without nature elements, ghostly luminous bare skin",
    "ethereal transcendent fragile beauty with overexposed backlighting, muted lavender haze, no flowers no butterflies no forest, minimal and spectral",
]

ETHEREAL_NEG = [
    # Original 2
    "angelcore with specific white wings, gold halos, cherubs, and explicitly divine Christian heavenly imagery",
    "dark romance with deep red and black, velvet corsets, candlelight passion, and gothic romantic intensity",
    # New 3 targeting fairycore
    "fairycore woodland scene with colorful butterflies, flower crowns, bioluminescent mushrooms, fairy lights in jars, playful enchanted forest clearing",
    "fairycore whimsical nature magic with glitter on cheekbones, pointed ear cuffs, iridescent pastel shimmer, barefoot dancing in mossy fairy ring of toadstools",
    "fairycore delicate silver butterfly jewelry, pressed flower collections, dewdrops on spiderwebs, warm green forest canopy light, Studio Ghibli woodland sprites",
]

# --------------- Step 1-2: Compute corrected centroids ---------------

print("[2] Computing positive centroids...")
fairycore_pos = compute_centroid(FAIRYCORE_POS)
ethereal_pos = compute_centroid(ETHEREAL_POS)

print("[3] Computing negative centroids (5 prompts each)...")
fairycore_neg = compute_centroid(FAIRYCORE_NEG)
ethereal_neg = compute_centroid(ETHEREAL_NEG)

WEIGHT = 0.4
print(f"[4] Applying negative correction (weight={WEIGHT})...")

fairycore_corrected = fairycore_pos - WEIGHT * fairycore_neg
fairycore_corrected /= np.linalg.norm(fairycore_corrected) + 1e-12

ethereal_corrected = ethereal_pos - WEIGHT * ethereal_neg
ethereal_corrected /= np.linalg.norm(ethereal_corrected) + 1e-12

# --------------- Step 3: Check pair similarity ---------------

new_sim = cosine_sim(fairycore_corrected, ethereal_corrected)
print(f"\n  fairycore <-> ethereal: {new_sim:.4f}  (was 0.7087)")

if new_sim > 0.60:
    print(f"  Still > 0.60, escalating to weight=0.5...")
    WEIGHT = 0.5
    fairycore_corrected = fairycore_pos - WEIGHT * fairycore_neg
    fairycore_corrected /= np.linalg.norm(fairycore_corrected) + 1e-12
    ethereal_corrected = ethereal_pos - WEIGHT * ethereal_neg
    ethereal_corrected /= np.linalg.norm(ethereal_corrected) + 1e-12
    new_sim = cosine_sim(fairycore_corrected, ethereal_corrected)
    print(f"  fairycore <-> ethereal (weight=0.5): {new_sim:.4f}")

print(f"\n  FINAL: fairycore <-> ethereal = {new_sim:.4f}  {'OK' if new_sim < 0.60 else 'STILL HIGH'}")

# --------------- Step 4: Collateral damage check ---------------

print("\n[5] Checking collateral damage against all other canonicals...")

import psycopg

with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        cur.execute("""
            SELECT seed_key, seed_emb::text
            FROM verse_aesthetics_seed
            WHERE kind = 'canonical' AND is_active = true AND seed_emb IS NOT NULL
              AND verse_type = 'aesthetics'
            ORDER BY seed_key
        """)
        all_canonicals = {}
        for key, emb_str in cur.fetchall():
            vals = [float(x) for x in emb_str.strip("[]").split(",")]
            all_canonicals[key] = np.array(vals, dtype=np.float64)
            all_canonicals[key] /= np.linalg.norm(all_canonicals[key]) + 1e-12

# Replace with corrected versions for full matrix
all_canonicals["fairycore"] = fairycore_corrected
all_canonicals["ethereal"] = ethereal_corrected

all_keys = sorted(all_canonicals.keys())
n = len(all_keys)

new_warnings = []
old_warnings_055 = 9  # from Wave 1 report

for key in all_keys:
    if key in ("fairycore", "ethereal"):
        continue
    sim_f = cosine_sim(fairycore_corrected, all_canonicals[key])
    sim_e = cosine_sim(ethereal_corrected, all_canonicals[key])
    if sim_f > 0.55:
        print(f"  WARNING: {key} — fairycore: {sim_f:.4f}")
        new_warnings.append(f"fairycore <-> {key}: {sim_f:.4f}")
    if sim_e > 0.55:
        print(f"  WARNING: {key} — ethereal: {sim_e:.4f}")
        new_warnings.append(f"ethereal <-> {key}: {sim_e:.4f}")

# Natural neighbor check
for neighbor, label in [("cottagecore", "fairycore->cottagecore"), ("goblincore", "fairycore->goblincore"),
                         ("dreamcore", "ethereal->dreamcore"), ("angelcore", "ethereal->angelcore")]:
    if neighbor in all_canonicals:
        if "fairycore" in label:
            s = cosine_sim(fairycore_corrected, all_canonicals[neighbor])
        else:
            s = cosine_sim(ethereal_corrected, all_canonicals[neighbor])
        print(f"  Natural neighbor {label}: {s:.4f}")

# --------------- Full matrix recompute for snapshot ---------------

print("\n[6] Computing full 40x40 matrix for snapshot...")

sim_matrix = np.zeros((n, n))
for i in range(n):
    for j in range(n):
        sim_matrix[i, j] = cosine_sim(all_canonicals[all_keys[i]], all_canonicals[all_keys[j]])

pairs_055 = 0
pairs_070 = 0
all_warnings = []
for i in range(n):
    for j in range(i + 1, n):
        s = sim_matrix[i, j]
        if s > 0.70:
            pairs_070 += 1
            all_warnings.append(f"CRITICAL: {all_keys[i]} <-> {all_keys[j]}: {s:.4f}")
        elif s > 0.55:
            pairs_055 += 1
            all_warnings.append(f"WARNING: {all_keys[i]} <-> {all_keys[j]}: {s:.4f}")

print(f"  Pairs > 0.55: {pairs_055}  (was 9)")
print(f"  Pairs > 0.70: {pairs_070}  (was 1)")

# --------------- Step 5: Update database ---------------

print("\n[7] Updating fairycore and ethereal in database...")

with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        for key, vec, weight_used in [
            ("fairycore", fairycore_corrected, WEIGHT),
            ("ethereal", ethereal_corrected, WEIGHT),
        ]:
            emb_lit = vec_to_pg(vec)
            cur.execute("""
                UPDATE verse_aesthetics_seed
                SET seed_emb = %s::vector(512),
                    meta = meta || %s::jsonb,
                    updated_at = NOW()
                WHERE seed_key = %s AND verse_type = 'aesthetics'
            """, (
                emb_lit,
                json.dumps({
                    "hotfix": "wave1_fairycore_ethereal",
                    "neg_weight": weight_used,
                    "n_negative_prompts": 5,
                    "hotfix_at": datetime.datetime.now(datetime.UTC).isoformat() + "Z",
                }),
                key,
            ))
        print(f"  Updated fairycore and ethereal seed_emb")

# --------------- Step 6: Log similarity snapshot ---------------

print("[8] Storing hotfix similarity snapshot...")

snapshot_data = {
    "keys": all_keys,
    "matrix": [[round(float(sim_matrix[i, j]), 6) for j in range(n)] for i in range(n)],
}

with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
    with conn.cursor() as cur:
        cur.execute("""
            INSERT INTO verse_canonical_similarity_snapshots (
                wave_version, total_canonicals, pairs_above_055,
                pairs_above_070, full_matrix, warnings
            ) VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            "wave1_hotfix",
            n,
            pairs_055,
            pairs_070,
            json.dumps(snapshot_data),
            all_warnings if all_warnings else None,
        ))

print(f"\nHotfix complete.")
print(f"  fairycore <-> ethereal: 0.7087 -> {new_sim:.4f}")
print(f"  Pairs > 0.55: {pairs_055}")
print(f"  Pairs > 0.70: {pairs_070}")
