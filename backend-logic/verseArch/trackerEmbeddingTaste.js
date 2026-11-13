/**
 * Release 2.2.17 (owner item 12): the embedding path's taste vector, sharpened before it is normalised.
 *
 * The core and lately layers classify a CLIP taste embedding against every canonical aesthetic (~100) and turn the
 * cosine similarities into a taste vector. Before 2.2.17 the similarities themselves were normalised
 * (`max(0, sim) / sum`): ~100 nearly equal shares, so the identity's concentration was ~0 and its confidence stayed
 * around 0.1, far under the 0.34 that "ready" needs. A core never formed, while a leader (and so a name) existed.
 *
 * Here each similarity is first standardised against the member's own spread over the canonicals
 * (z = (sim - mean) / sd; CLIP image-to-seed similarities are small and close together, so a fixed temperature
 * on raw similarities would not transfer), then a softmax at `temperature` keeps only the `topK` strongest. The
 * order of aesthetics is unchanged (the same leader), only the shape: a focused taste concentrates on a few
 * aesthetics, a scattered one stays flat.
 *
 * Calibrated on real-shaped data (production Pexels seed-image embeddings against the live canonicals, 300 simulated
 * members per kind, 40 interactions): with temperature 0.9 and topK 12 a focused member (85% of its interactions in
 * one aesthetic) forms a core 89% of the time, two aesthetics 40%, a loose 40% focus 28%, a scattered member 6%.
 * The old vector formed 0% in every case. Pinned by tests/trackerEmbeddingTaste.test.mjs.
 */
export const EMBEDDING_TASTE_DEFAULTS = Object.freeze({ temperature: 0.9, topK: 12 });

/** @param {{slug: string, sim: number}[]} similarities  @returns {Record<string, number>} shares summing to 1, or {} */
export function embSimilaritiesToTasteVec(similarities, { temperature = EMBEDDING_TASTE_DEFAULTS.temperature, topK = EMBEDDING_TASTE_DEFAULTS.topK } = {}) {
  const rows = (Array.isArray(similarities) ? similarities : [])
    .filter((entry) => entry && typeof entry.slug === "string" && entry.slug && Number.isFinite(Number(entry.sim)))
    .map((entry) => ({ slug: entry.slug, sim: Number(entry.sim) }));
  if (!rows.length) return {};
  if (rows.length === 1) return { [rows[0].slug]: 1 };
  const t = Number(temperature) > 0 ? Number(temperature) : EMBEDDING_TASTE_DEFAULTS.temperature;
  const k = Math.max(1, Math.floor(Number(topK) || EMBEDDING_TASTE_DEFAULTS.topK));
  const mean = rows.reduce((sum, row) => sum + row.sim, 0) / rows.length;
  const sd = Math.sqrt(rows.reduce((sum, row) => sum + (row.sim - mean) ** 2, 0) / rows.length);
  // Every canonical equally similar: no shape at all, so nothing to concentrate on.
  if (!(sd > 1e-9)) return {};
  const top = [...rows].sort((a, b) => b.sim - a.sim).slice(0, k).map((row) => ({ slug: row.slug, z: (row.sim - mean) / sd }));
  const lead = top[0].z;
  const weights = top.map((row) => ({ slug: row.slug, w: Math.exp((row.z - lead) / t) })).filter((row) => row.w > 1e-4);
  const sum = weights.reduce((total, row) => total + row.w, 0);
  const out = {};
  for (const row of weights) out[row.slug] = row.w / sum;
  return out;
}
