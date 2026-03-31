# Batch Reclassification: Reclassify All Existing Posts Against 40 Canonicals

**For:** Codex / Claude Code implementation
**Date:** 2026-03-30
**Scope:** One-time batch job to reclassify every existing post's `top_aesthetic` against the expanded canonical set
**Why:** The system recently expanded from 6 canonical aesthetics to 40. All existing posts were classified against the old 6, so their `top_aesthetic` labels are stale. Posts that should be "fairycore" or "dark_academia" are currently labeled NULL or shoved into one of the original 6 buckets.

---

## Before You Start: Understand the Architecture

### What happened

The Aesthetic Verse system uses CLIP ViT-B-32 image embeddings (512-dim vectors) to classify posts into aesthetic categories. Each canonical aesthetic has a `seed_emb` — a 512-dim vector representing that aesthetic's visual identity. When a post is processed, its image embedding (`img_emb`) is compared against all canonical `seed_emb` vectors via cosine similarity. The highest-scoring canonical above a threshold becomes that post's `top_aesthetic`.

Previously, there were only 6 canonicals: goth, softgirl, scene, grunge, y2k, pink. Now there are 40. But only new posts coming through the embed worker get classified against all 40. Every post that was already processed still has its old label. This batch job fixes that.

### What you need to find

1. **The aesthetic registry table.** Run `\dt verse_aesthetic*` to see what exists. The canonical aesthetics with their `seed_emb` vectors are stored in one of these tables — likely `verse_aesthetics_seed` or `verse_aesthetics`. Look for rows where the aesthetic is active/canonical and has a non-null `seed_emb` (a 512-dim vector). There should be ~40 rows.

2. **The post features table.** This is likely `verse_feed_post_features`. It stores per-post computed features including:
   - `img_emb` — the post's CLIP image embedding (512-dim vector, stored via pgvector)
   - `top_aesthetic` — the currently assigned aesthetic label (text/slug)
   - `aesthetic_confidence` — the cosine similarity score of the top match (may or may not exist)
   - `post_id` — foreign key to `rora_posts`

3. **The classification threshold.** The system uses `AESTHETIC_MATCH_THRESH = 0.30`. If no canonical's cosine similarity with a post exceeds 0.30, the post gets `top_aesthetic = NULL` (meaning it's unclassified and available for the emergent builder to cluster).

4. **Seed asset features table.** There may also be a `verse_seed_asset_features` table with similar structure for seed assets (imported content). These also need reclassification if they have `img_emb` vectors.

### Inspect before writing code

```sql
-- Find the registry table and its schema
\dt verse_aesthetic*
-- Then inspect whichever table(s) exist:
\d verse_aesthetics_seed
\d verse_aesthetics

-- Find the post features table
\d verse_feed_post_features

-- Count posts that have CLIP embeddings
SELECT COUNT(*) FROM verse_feed_post_features WHERE img_emb IS NOT NULL;

-- See current classification distribution
SELECT top_aesthetic, COUNT(*) 
FROM verse_feed_post_features 
WHERE img_emb IS NOT NULL 
GROUP BY top_aesthetic 
ORDER BY COUNT(*) DESC;

-- Check if seed asset features table exists and has embeddings
\d verse_seed_asset_features
SELECT COUNT(*) FROM verse_seed_asset_features WHERE img_emb IS NOT NULL;

-- Load canonical embeddings to verify they exist
SELECT slug, seed_key, kind, 
       CASE WHEN seed_emb IS NOT NULL THEN 'has_emb' ELSE 'no_emb' END as emb_status
FROM verse_aesthetics_seed  -- or whatever the real table is
WHERE is_active = true
ORDER BY kind, slug;
```

---

## What the Reclassification Job Does

For every post (and seed asset) that has a CLIP image embedding:

1. Load all ~40 canonical `seed_emb` vectors from the registry
2. Compute cosine similarity between the post's `img_emb` and every canonical's `seed_emb`
3. Find the canonical with the highest similarity
4. If highest similarity >= 0.30 → set `top_aesthetic` to that canonical's slug
5. If highest similarity < 0.30 → set `top_aesthetic` to NULL (unclassified)
6. Update the row in the post features table

### Cosine similarity with pgvector

If the embeddings are stored as pgvector `vector(512)` columns, you can do this entirely in SQL using pgvector's cosine distance operator. This is much faster than pulling embeddings into Python and computing in-memory.

pgvector uses `<=>` for cosine distance (which equals `1 - cosine_similarity`). So:
- `cosine_similarity = 1 - (a <=> b)`
- Higher similarity = better match
- Threshold of 0.30 similarity = cosine distance of 0.70

---

## Implementation: Pure SQL Approach (Preferred)

This approach does everything in the database — no Python, no CLIP model loading, no external scripts. It's faster and simpler because the embeddings already exist in the database.

### Step 1: Create a temporary classification view

```sql
-- For each post, compute similarity against ALL canonicals and pick the best
-- This uses a LATERAL join to find the top match per post

-- First, verify the query works on a small sample:
SELECT 
  pf.post_id,
  pf.top_aesthetic as old_aesthetic,
  best.slug as new_aesthetic,
  best.similarity as new_confidence
FROM verse_feed_post_features pf
CROSS JOIN LATERAL (
  SELECT 
    a.slug,
    1 - (pf.img_emb <=> a.seed_emb) as similarity
  FROM verse_aesthetics_seed a  -- CHANGE THIS to the real registry table name
  WHERE a.is_active = true
    AND a.seed_emb IS NOT NULL
  ORDER BY pf.img_emb <=> a.seed_emb ASC  -- lowest distance = highest similarity
  LIMIT 1
) best
WHERE pf.img_emb IS NOT NULL
LIMIT 20;  -- test on 20 first
```

Review the output. You should see posts getting reclassified from old labels (or NULL) to new ones. Verify:
- Do the new assignments look reasonable?
- Are previously-NULL posts now getting assigned to new canonicals like dark_academia, cottagecore, etc.?
- Are any posts switching from one old canonical to a different old canonical? (This is fine if the new 40-canonical landscape makes a different match stronger.)

### Step 2: Run the batch update for posts

```sql
-- Reclassify all posts with CLIP embeddings
-- Uses a CTE to compute the best canonical match per post

WITH best_match AS (
  SELECT 
    pf.post_id,
    best.slug as new_aesthetic,
    best.similarity as new_confidence
  FROM verse_feed_post_features pf
  CROSS JOIN LATERAL (
    SELECT 
      a.slug,
      1 - (pf.img_emb <=> a.seed_emb) as similarity
    FROM verse_aesthetics_seed a  -- CHANGE THIS to the real registry table name
    WHERE a.is_active = true
      AND a.seed_emb IS NOT NULL
    ORDER BY pf.img_emb <=> a.seed_emb ASC
    LIMIT 1
  ) best
  WHERE pf.img_emb IS NOT NULL
)
UPDATE verse_feed_post_features pf
SET 
  top_aesthetic = CASE 
    WHEN bm.new_confidence >= 0.30 THEN bm.new_aesthetic 
    ELSE NULL 
  END,
  aesthetic_confidence = bm.new_confidence,
  updated_at = NOW()
FROM best_match bm
WHERE pf.post_id = bm.post_id;
```

**Note on `aesthetic_confidence`:** This column may or may not exist. If it doesn't exist, remove that line from the SET clause. If you want to add it:

```sql
-- Add confidence column if it doesn't exist
ALTER TABLE verse_feed_post_features 
ADD COLUMN IF NOT EXISTS aesthetic_confidence REAL;
```

### Step 3: Run the batch update for seed assets (if applicable)

```sql
-- Check if seed asset features table exists and has the same structure
-- If it does, run the same reclassification:

WITH best_match AS (
  SELECT 
    sf.asset_id,  -- or whatever the primary key is
    best.slug as new_aesthetic,
    best.similarity as new_confidence
  FROM verse_seed_asset_features sf
  CROSS JOIN LATERAL (
    SELECT 
      a.slug,
      1 - (sf.img_emb <=> a.seed_emb) as similarity
    FROM verse_aesthetics_seed a  -- CHANGE THIS to the real registry table name
    WHERE a.is_active = true
      AND a.seed_emb IS NOT NULL
    ORDER BY sf.img_emb <=> a.seed_emb ASC
    LIMIT 1
  ) best
  WHERE sf.img_emb IS NOT NULL
)
UPDATE verse_seed_asset_features sf
SET 
  top_aesthetic = CASE 
    WHEN bm.new_confidence >= 0.30 THEN bm.new_aesthetic 
    ELSE NULL 
  END,
  updated_at = NOW()
FROM best_match bm
WHERE sf.asset_id = bm.asset_id;  -- match the actual primary key
```

**Adapt column names to the actual schema.** The seed asset features table may use different column names (`asset_id` vs `seed_asset_id`, etc.). Inspect the table first.

### Step 4: Also update the `rora_posts` table if it stores `top_aesthetic` directly

Some systems denormalize the `top_aesthetic` onto the posts table itself (not just the features table). Check:

```sql
-- Does rora_posts have a top_aesthetic column?
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'rora_posts' AND column_name = 'top_aesthetic';

-- If yes, sync it from the features table:
UPDATE rora_posts p
SET top_aesthetic = pf.top_aesthetic
FROM verse_feed_post_features pf
WHERE p.id = pf.post_id
  AND p.top_aesthetic IS DISTINCT FROM pf.top_aesthetic;
```

### Step 5: Also update `verse_seed_assets` if it stores `top_aesthetic` directly

```sql
-- Same check for seed assets
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'verse_seed_assets' AND column_name = 'top_aesthetic';

-- If yes, sync:
UPDATE verse_seed_assets sa
SET top_aesthetic = sf.top_aesthetic
FROM verse_seed_asset_features sf
WHERE sa.id = sf.asset_id  -- match actual FK column
  AND sa.top_aesthetic IS DISTINCT FROM sf.top_aesthetic;
```

---

## Implementation: Python Approach (If SQL approach has issues)

If the database doesn't support the LATERAL join approach (older pgvector, missing indexes, etc.), here's the Python fallback:

```python
import numpy as np
import psycopg2  # or asyncpg, whatever the project uses

AESTHETIC_MATCH_THRESH = 0.30

def cosine_similarity(a, b):
    """Cosine similarity between two vectors."""
    dot = np.dot(a, b)
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)

def reclassify_all_posts():
    conn = psycopg2.connect(DATABASE_URL)  # use the project's connection string
    cur = conn.cursor()

    # Step 1: Load all canonical embeddings
    cur.execute("""
        SELECT slug, seed_emb
        FROM verse_aesthetics_seed  -- CHANGE to real table
        WHERE is_active = true AND seed_emb IS NOT NULL
    """)
    canonicals = []
    for slug, emb in cur.fetchall():
        # pgvector returns as string or list depending on driver
        if isinstance(emb, str):
            emb = np.array([float(x) for x in emb.strip('[]').split(',')])
        else:
            emb = np.array(emb)
        canonicals.append((slug, emb))

    print(f"Loaded {len(canonicals)} canonicals")

    # Step 2: Load all posts with embeddings
    cur.execute("""
        SELECT post_id, img_emb, top_aesthetic
        FROM verse_feed_post_features
        WHERE img_emb IS NOT NULL
    """)
    posts = cur.fetchall()
    print(f"Reclassifying {len(posts)} posts...")

    # Step 3: Reclassify each post
    updates = []
    changes = {'null_to_new': 0, 'old_to_new': 0, 'unchanged': 0, 'to_null': 0}

    for post_id, img_emb_raw, old_aesthetic in posts:
        if isinstance(img_emb_raw, str):
            img_emb = np.array([float(x) for x in img_emb_raw.strip('[]').split(',')])
        else:
            img_emb = np.array(img_emb_raw)

        # Find best canonical match
        best_slug = None
        best_sim = -1
        for slug, seed_emb in canonicals:
            sim = cosine_similarity(img_emb, seed_emb)
            if sim > best_sim:
                best_sim = sim
                best_slug = slug

        # Apply threshold
        new_aesthetic = best_slug if best_sim >= AESTHETIC_MATCH_THRESH else None

        # Track changes
        if old_aesthetic is None and new_aesthetic is not None:
            changes['null_to_new'] += 1
        elif old_aesthetic != new_aesthetic and new_aesthetic is not None:
            changes['old_to_new'] += 1
        elif new_aesthetic is None and old_aesthetic is not None:
            changes['to_null'] += 1
        else:
            changes['unchanged'] += 1

        updates.append((new_aesthetic, best_sim, post_id))

    # Step 4: Batch update
    BATCH_SIZE = 500
    for i in range(0, len(updates), BATCH_SIZE):
        batch = updates[i:i+BATCH_SIZE]
        cur.executemany("""
            UPDATE verse_feed_post_features
            SET top_aesthetic = %s, aesthetic_confidence = %s, updated_at = NOW()
            WHERE post_id = %s
        """, batch)
        conn.commit()
        print(f"Updated {min(i + BATCH_SIZE, len(updates))}/{len(updates)} posts")

    # Step 5: Print results
    print(f"\nReclassification complete:")
    print(f"  NULL → new canonical: {changes['null_to_new']}")
    print(f"  Old canonical → different canonical: {changes['old_to_new']}")
    print(f"  Was classified → now NULL: {changes['to_null']}")
    print(f"  Unchanged: {changes['unchanged']}")

    # Step 6: Print new distribution
    cur.execute("""
        SELECT top_aesthetic, COUNT(*)
        FROM verse_feed_post_features
        WHERE img_emb IS NOT NULL
        GROUP BY top_aesthetic
        ORDER BY COUNT(*) DESC
    """)
    print(f"\nNew classification distribution:")
    for row in cur.fetchall():
        print(f"  {row[0] or 'NULL':25s} {row[1]}")

    conn.close()

if __name__ == '__main__':
    reclassify_all_posts()
```

---

## Performance Considerations

### For the SQL approach

The LATERAL join computes cosine distance for every (post × canonical) pair. With 40 canonicals and N posts:
- 1,000 posts → 40,000 distance computations. Fast, under 5 seconds.
- 10,000 posts → 400,000 computations. Should still be under a minute.
- 100,000 posts → 4,000,000 computations. May take several minutes.

If performance is an issue, batch the update:

```sql
-- Process in chunks of 1000
WITH batch AS (
  SELECT post_id FROM verse_feed_post_features
  WHERE img_emb IS NOT NULL
  ORDER BY post_id
  LIMIT 1000 OFFSET 0  -- increment OFFSET by 1000 each run
),
best_match AS (
  SELECT 
    pf.post_id,
    best.slug as new_aesthetic,
    best.similarity as new_confidence
  FROM verse_feed_post_features pf
  CROSS JOIN LATERAL (
    SELECT 
      a.slug,
      1 - (pf.img_emb <=> a.seed_emb) as similarity
    FROM verse_aesthetics_seed a
    WHERE a.is_active = true AND a.seed_emb IS NOT NULL
    ORDER BY pf.img_emb <=> a.seed_emb ASC
    LIMIT 1
  ) best
  WHERE pf.post_id IN (SELECT post_id FROM batch)
)
UPDATE verse_feed_post_features pf
SET 
  top_aesthetic = CASE WHEN bm.new_confidence >= 0.30 THEN bm.new_aesthetic ELSE NULL END,
  aesthetic_confidence = bm.new_confidence,
  updated_at = NOW()
FROM best_match bm
WHERE pf.post_id = bm.post_id;
```

### pgvector index

If there's already an IVFFlat or HNSW index on the `img_emb` column for nearest-neighbor search, the LATERAL join may use it. If not, the computation is brute-force but still fast for <100K rows.

---

## Verification After Reclassification

### Check 1: New distribution

```sql
SELECT top_aesthetic, COUNT(*) as post_count
FROM verse_feed_post_features
WHERE img_emb IS NOT NULL
GROUP BY top_aesthetic
ORDER BY post_count DESC;
```

You should see posts spread across many of the new 34 provisionals, not just the original 6. If all posts are still only in the original 6 + NULL, something went wrong — the query isn't reading the new canonical embeddings.

### Check 2: NULL rate

```sql
SELECT 
  COUNT(*) FILTER (WHERE top_aesthetic IS NULL) as null_count,
  COUNT(*) as total,
  ROUND(100.0 * COUNT(*) FILTER (WHERE top_aesthetic IS NULL) / COUNT(*), 1) as null_pct
FROM verse_feed_post_features
WHERE img_emb IS NOT NULL;
```

The NULL rate should decrease compared to before (when only 6 canonicals existed). More anchors = more posts find a match above 0.30.

### Check 3: Log to classification tripwire

If `verse_classification_tripwire` exists, insert a snapshot of the new distribution:

```sql
INSERT INTO verse_classification_tripwire (
  batch_id, timestamp, total_processed, null_count, distribution, wave_version
) VALUES (
  'batch_reclassification',
  NOW(),
  (SELECT COUNT(*) FROM verse_feed_post_features WHERE img_emb IS NOT NULL),
  (SELECT COUNT(*) FROM verse_feed_post_features WHERE img_emb IS NOT NULL AND top_aesthetic IS NULL),
  (SELECT jsonb_object_agg(COALESCE(top_aesthetic, 'NULL'), cnt) 
   FROM (SELECT top_aesthetic, COUNT(*) as cnt FROM verse_feed_post_features WHERE img_emb IS NOT NULL GROUP BY top_aesthetic) sub),
  'reclassification'
);
```

### Check 4: Verify denormalized tables are in sync

If `rora_posts` also has a `top_aesthetic` column, verify it matches:

```sql
SELECT COUNT(*) 
FROM rora_posts p
JOIN verse_feed_post_features pf ON p.id = pf.post_id
WHERE p.top_aesthetic IS DISTINCT FROM pf.top_aesthetic;
-- Should be 0 after syncing
```

---

## When to Run This Again

This is a one-time job for the current expansion from 6 → 40 canonicals. You would need to run it again only if:

- New canonicals are added (e.g., emergent aesthetics get promoted by the builder)
- Existing canonical `seed_emb` vectors are recomputed (e.g., refined from real image centroids after the provisional → canonical promotion)
- The classification threshold changes

For ongoing classification of new content, the embed worker handles it automatically — it reads the current canonical set from the registry every time it processes a post.

---

*End of reclassification brief.*