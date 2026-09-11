// scripts/requeue_embed_jobs.js
import pg from "pg";

const { Client } = pg;

const DATABASE_URL = (process.env.DATABASE_URL || "").trim();
if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL");
  process.exit(1);
}

const VERSE_TYPE = (process.env.VERSE_TYPE || "aesthetics").trim();
const EMB_VERSION = Number(process.env.EMB_VERSION || 1);
// Safety cap — run script multiple times if >500 jobs need requeuing
const LIMIT = Number(process.env.LIMIT || 0) || 500;
const DRY_RUN = String(process.env.DRY_RUN || "").toLowerCase() === "1";

// NEW: job mode controls
const MODE = String(process.env.MODE || process.env.EMBED_MODE || "embed").toLowerCase(); // label|embed
const THRESH =
  process.env.THRESH != null && String(process.env.THRESH).trim() !== ""
    ? Number(process.env.THRESH)
    : null;
const TOPK =
  process.env.TOPK != null && String(process.env.TOPK).trim() !== ""
    ? Number(process.env.TOPK)
    : null;

const RELABEL_ALL = String(process.env.RELABEL_ALL || "").toLowerCase() === "1";
const LABEL_VERSION = Number(process.env.LABEL_VERSION || 1);

// candidates (edit if your schema differs)
const POSTS_TABLE_CANDIDATES = ["verse_posts", "rora_posts", "verse_posts_v2", "verse_posts_table"];
const FEATURES_TABLE_CANDIDATES = ["verse_feed_post_features", "verse_post_features"];
const JOBS_TABLE = "verse_embedding_jobs";

function isSafeIdent(name) {
  return typeof name === "string" && /^[a-zA-Z0-9_]+$/.test(name);
}
function qi(name) {
  if (!isSafeIdent(name)) throw new Error(`Unsafe identifier: ${name}`);
  return `"${name}"`;
}

async function firstExistingTable(client, candidates) {
  for (const t of candidates) {
    const res = await client.query(`select to_regclass($1) as reg`, [`public.${t}`]);
    if (res?.rows?.[0]?.reg) return t;
  }
  return null;
}

async function getColumns(client, tableName) {
  const res = await client.query(
    `
    select column_name
    from information_schema.columns
    where table_schema = 'public' and table_name = $1
    `,
    [tableName]
  );
  return new Set((res.rows || []).map((r) => r.column_name));
}

function pickFirstCol(cols, list) {
  for (const c of list) if (cols.has(c)) return c;
  return null;
}

function normalizeHashtags(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string") {
    // could be comma string or json
    const s = raw.trim();
    if (!s) return [];
    if (s.startsWith("[") && s.endsWith("]")) {
      try {
        const arr = JSON.parse(s);
        return Array.isArray(arr) ? arr.map(String) : [];
      } catch {
        return [];
      }
    }
    return s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  }
  // jsonb may come as object-ish
  return [];
}

function buildCaptionForEmb({ caption, hashtags }) {
  const cap = String(caption || "").trim();
  const tags = normalizeHashtags(hashtags)
    .map((t) => String(t || "").replace(/^#/, "").trim())
    .filter(Boolean)
    .slice(0, 24);

  const hashText = tags.map((t) => `#${t}`).join(" ");
  return [cap, hashText].filter(Boolean).join(" ").trim();
}

async function main() {
  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const featsTable = await firstExistingTable(client, FEATURES_TABLE_CANDIDATES);
    if (!featsTable)
      throw new Error(`No features table found. Tried: ${FEATURES_TABLE_CANDIDATES.join(", ")}`);

    // Only require posts table when doing embed jobs
    const postsTable = MODE === "label" ? null : await firstExistingTable(client, POSTS_TABLE_CANDIDATES);
    if (MODE !== "label" && !postsTable) {
      throw new Error(`No posts table found. Tried: ${POSTS_TABLE_CANDIDATES.join(", ")}`);
    }

    const featCols = await getColumns(client, featsTable);
    const jobCols = await getColumns(client, JOBS_TABLE);

    const featPostIdCol = pickFirstCol(featCols, ["post_id"]);
    const featVerseTypeCol = pickFirstCol(featCols, ["verse_type", "versetype"]);
    if (!featPostIdCol || !featVerseTypeCol) {
      throw new Error(`Could not find post_id/verse_type on ${featsTable}`);
    }

    const hasTopSim = featCols.has("top_aesthetic_sim");
    const hasEmbVersion = featCols.has("emb_version");
    const hasEmbUpdated = featCols.has("emb_updated_at");

    const hasImgEmb = featCols.has("img_emb");
    const hasTxtEmb = featCols.has("txt_emb");
    const hasLabelVersion = featCols.has("label_version");
    const hasLabelUpdated = featCols.has("label_updated_at");

    let rows = [];

    if (MODE === "label") {
      if (!hasImgEmb && !hasTxtEmb) {
        throw new Error(
          `Features table ${featsTable} has no img_emb/txt_emb columns; label-only mode needs stored embeddings`
        );
      }

      const whereParts = [];

      // Only relabel posts that already have embeddings stored
      whereParts.push(`(f.img_emb is not null or f.txt_emb is not null)`);

      // Build params dynamically (this is the bug fix)
      const labelParams = [VERSE_TYPE];
      let labelVersionParamIdx = null;

      if (!RELABEL_ALL) {
        // If you track label_version/label_updated_at, relabel when stale; otherwise relabel missing sim.
        if (hasLabelVersion) {
          labelVersionParamIdx = labelParams.length + 1; // next $N
          labelParams.push(LABEL_VERSION);
          whereParts.push(`(f.label_version is null or f.label_version < $${labelVersionParamIdx})`);
        }
        if (hasLabelUpdated) whereParts.push(`f.label_updated_at is null`);
        if (hasTopSim) whereParts.push(`f.top_aesthetic_sim is null`);
      }

      const limitSql = LIMIT > 0 ? `limit ${Math.floor(LIMIT)}` : "";

      const labelSql = `
        select
          f.${qi(featPostIdCol)} as id,
          f.${qi(featVerseTypeCol)} as verse_type
        from ${qi(featsTable)} f
        where f.${qi(featVerseTypeCol)} = $1
          and (${whereParts.join(" or ")})
        order by f.${qi(featPostIdCol)} asc
        ${limitSql};
      `;

      rows = (await client.query(labelSql, labelParams)).rows || [];
      console.log(`[requeue] posts needing re-label: ${rows.length} (verse_type=${VERSE_TYPE})`);
    } else {
      // MODE === "embed"
      const postCols = await getColumns(client, postsTable);

      const postIdCol = pickFirstCol(postCols, ["id"]);
      const postVerseTypeCol = pickFirstCol(postCols, ["verse_type", "versetype", "verseType"]);
      const postMediaCol = pickFirstCol(postCols, ["media"]);
      const postCaptionCol = pickFirstCol(postCols, ["caption", "text_content", "textContent", "text", "content"]);
      const postHashtagsCol = pickFirstCol(postCols, ["hashtags", "tags"]);

      if (!postIdCol) throw new Error(`Could not find post id column on ${postsTable}`);
      if (!postVerseTypeCol) throw new Error(`Could not find verse_type column on ${postsTable}`);
      if (!postMediaCol) throw new Error(`Could not find media column on ${postsTable}`);
      if (!postCaptionCol) throw new Error(`Could not find caption/text column on ${postsTable}`);

      // Build params dynamically (same class of bug)
      const embedParams = [VERSE_TYPE];
      let embVersionParamIdx = null;

      const whereParts = [];
      if (hasTopSim) whereParts.push(`f.top_aesthetic_sim is null`);
      if (hasEmbVersion) {
        embVersionParamIdx = embedParams.length + 1; // next $N
        embedParams.push(EMB_VERSION);
        whereParts.push(`(f.emb_version is null or f.emb_version < $${embVersionParamIdx})`);
      }
      if (hasEmbUpdated) whereParts.push(`f.emb_updated_at is null`);
      whereParts.push(`f.${qi(featPostIdCol)} is null`);

      const limitSql = LIMIT > 0 ? `limit ${Math.floor(LIMIT)}` : "";

      const selectSql = `
        select
          p.${qi(postIdCol)} as id,
          p.${qi(postVerseTypeCol)} as verse_type,
          p.${qi(postMediaCol)} as media,
          p.${qi(postCaptionCol)} as caption
          ${postHashtagsCol ? `, p.${qi(postHashtagsCol)} as hashtags` : ""}
        from ${qi(postsTable)} p
        left join ${qi(featsTable)} f
          on f.${qi(featPostIdCol)} = p.${qi(postIdCol)}
         and f.${qi(featVerseTypeCol)} = p.${qi(postVerseTypeCol)}
        where p.${qi(postVerseTypeCol)} = $1
          and (${whereParts.join(" or ")})
        order by p.${qi(postIdCol)} asc
        ${limitSql};
      `;

      rows = (await client.query(selectSql, embedParams)).rows || [];
      console.log(`[requeue] posts needing re-embed: ${rows.length} (verse_type=${VERSE_TYPE})`);
    }

    if (DRY_RUN) {
      console.log("[requeue] DRY_RUN=1, not writing jobs");
      process.exit(0);
    }

    // Build insert/upsert dynamically based on jobs table columns
    const cols = ["post_id", "verse_type", "payload", "status", "updated_at"];
    const vals = ["$1", "$2", "$3", `'pending'`, "now()"];

    if (jobCols.has("attempts")) {
      cols.push("attempts");
      vals.push("0");
    }
    if (jobCols.has("created_at")) {
      cols.push("created_at");
      vals.push("now()");
    }
    if (jobCols.has("locked_at")) {
      cols.push("locked_at");
      vals.push("null");
    }
    if (jobCols.has("locked_by")) {
      cols.push("locked_by");
      vals.push("null");
    }
    if (jobCols.has("last_error")) {
      cols.push("last_error");
      vals.push("null");
    }

    const upsertSets = [`payload = excluded.payload`, `status = 'pending'`, `updated_at = now()`];
    if (jobCols.has("locked_at")) upsertSets.push(`locked_at = null`);
    if (jobCols.has("locked_by")) upsertSets.push(`locked_by = null`);
    if (jobCols.has("last_error")) upsertSets.push(`last_error = null`);

    const upsertSql = `
      insert into ${qi(JOBS_TABLE)} (${cols.map(qi).join(", ")})
      values (${vals.join(", ")})
      on conflict (post_id, verse_type)
      do update set ${upsertSets.join(", ")};
    `;

    let ok = 0;

    for (const r of rows) {
      let payload;

      if (MODE === "label") {
        payload = { mode: "label" };
      } else {
        const captionForEmb = buildCaptionForEmb({
          caption: r.caption,
          hashtags: r.hashtags,
        });

        payload = {
          mode: "embed",
          media: r.media,
          caption: captionForEmb, // worker uses payload.caption + payload.media
        };
      }

      // optional overrides for experimentation
      if (THRESH != null && Number.isFinite(THRESH)) payload.thresh = THRESH;
      if (TOPK != null && Number.isFinite(TOPK)) payload.topk = TOPK;

      await client.query(upsertSql, [Number(r.id), String(r.verse_type), payload]);
      ok += 1;
      if (ok % 250 === 0) console.log(`[requeue] queued ${ok}/${rows.length}`);
    }

    console.log(`[requeue] done. queued=${ok}`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error("requeue failed:", e);
  process.exit(1);
});
