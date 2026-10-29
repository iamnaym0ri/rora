// Read-only (BEGIN TRANSACTION READ ONLY): R-036 carried ID. How many operator
// media_delivery_reviews exceptions exist and their review_until range. Counts and dates only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  reviews: await q("media_delivery_reviews: count and review_until range", `SELECT count(*)::int n, min(review_until) first_until, max(review_until) last_until FROM media_delivery_reviews`),
}));
fs.writeFileSync(new URL("./r036-media-reviews-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
