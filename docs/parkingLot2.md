You are investigating an existing codebase for a project called Rora. Do NOT implement anything yet. Do NOT modify files. Do NOT guess. Your job is to inspect the current image-processing, embedding, classification, and feed flow in detail so you can later design a new daily cron/fetcher service cleanly.

## Mission

I want to add a new daily Railway service that fetches licensed/open images from approved APIs, stores them in the backend in a safe structured way, enqueues them for the existing CLIP/embedding pipeline, lets the Python worker process them, and then makes them available for classification, aesthetic-building, and later selective feed distribution in Aesthetic Verse.

Before building that service, I need a precise investigation of how the current flow already works.

Your task right now is to TRACE THE FLOW and produce a highly detailed report with file paths, function names, table names, and architecture notes.

Do not write code yet.
Do not patch anything yet.
Do not provide vague summaries.
I want a real implementation-grade investigation.

---

## Important product intent

The new imported images are NOT supposed to be fake user content by default.

They are intended to become:
- system/editorial/seed/reference assets first
- processed through the embedding + classification pipeline
- useful for cold-start feed population and algorithm bootstrapping
- optionally surfaced later in the Aesthetic Verse feed as curated/editorial inspiration content

So during your investigation, pay attention to whether the current architecture:
- assumes all media belongs to normal posts
- has any existing concept of non-user seed/reference/editorial content
- would need a separate table/entity type
- can safely support feed display of imported assets later without contaminating the normal user-post architecture

---

## What I need you to investigate

### 1. Current image/media ingestion and storage flow
Trace how media currently enters the system.
Find:
- upload entry points
- media normalization logic
- storage destination (Supabase Storage, object keys, public URLs, etc.)
- how media URLs are stored in DB
- whether media is attached directly to posts or can exist independently

Questions to answer:
- Is there currently a standalone asset/media concept, or only media-inside-posts?
- Can the system support imported images without immediately creating normal public posts?
- What files/functions define this?

### 2. Current embedding/CLIP worker flow
Find the Python embedding worker and trace:
- how jobs are created
- what table the jobs live in
- how jobs are claimed
- how the worker wakes/runs/sleeps
- what endpoints or triggers are used
- what the worker reads from and writes to
- how image URLs are fetched for embedding
- what output fields are written back

I believe there may be a Railway-hosted Python worker and a job queue table. Confirm exact file names, endpoints, env vars, and job lifecycle.

Questions to answer:
- What exact entity types can the worker process today?
- Is it hardcoded to posts only?
- How difficult would it be to support a second entity type like `seed_asset`?
- What DB writes happen after embedding finishes?

### 3. Current classification flow
Trace how processed images/posts get classified into aesthetics.
Find:
- canonical aesthetic seed lookup
- top_aesthetic / top_aesthetics assignment
- similarity thresholds
- feature tables
- any keyword-vector seasoning
- any post-feature upsert logic

Questions to answer:
- Which files/functions do the classification?
- Which tables hold the classification outputs?
- Could the same classification logic work for imported seed assets, or is it tied to posts only?

### 4. Current aesthetic builder flow
Trace the builder process that discovers or promotes aesthetics.
Find:
- entry-point files/scripts/services
- what tables it reads
- whether it reads post features only
- whether it could include processed imported assets later
- whether it assumes every embedded item is a user post

Questions to answer:
- What exact files and queries drive the builder?
- What data shape would imported assets need to match in order to participate?

### 5. Current feed/content delivery flow
Trace how Aesthetic Verse feed items are fetched and rendered.
Find:
- backend feed endpoints
- ranking/filtering logic
- which tables are treated as feed content
- whether feed items must be normal posts
- whether there is already any notion of curated/system/editorial content
- how the frontend expects feed items to be shaped

Questions to answer:
- If we wanted to surface processed imported assets later, would they need to become normal posts?
- Or could the feed support a second content type with moderate changes?
- What is the cleanest integration path based on the current code?

### 6. Existing cron/service patterns
Find how current Railway cron services are structured.
Inspect:
- any existing cron scripts/services
- naming conventions
- environment variables
- service boot/start pattern
- how daily or scheduled services are currently implemented

Questions to answer:
- What existing cron service is the best template for the new daily licensed-image fetcher?
- How should a new Railway daily service be shaped to match the repo style?

### 7. Database and schema implications
Inspect relevant schema/migrations/models and report:
- current tables for posts/media/embedding/features/seeds/builder artifacts
- whether a new table like `verse_seed_assets` or `verse_reference_assets` is warranted
- whether `verse_embedding_jobs` already supports polymorphic entity types or would need to
- whether there are any constraints that assume everything is a post

Questions to answer:
- What new table(s) would likely be needed?
- What current table(s) would need extension?
- What is the cleanest low-chaos path?

### 8. Safety/provenance/attribution considerations in the architecture
Inspect whether there is any existing support for:
- source attribution
- external source links
- license metadata
- creator metadata
- non-native content labels
- moderation assumptions that may break if imported assets are introduced

Questions to answer:
- Where would source/license/attribution metadata fit today?
- Are there UI/backend assumptions that all feed items are user-generated uploads?

---

## Files and areas to search first

Search broadly, but prioritize likely files/areas such as:
- backend logic related to verse posts/media/uploads
- sharedModels / verseModel / verseService
- Python worker files (possibly FastAPI or similar)
- scripts related to embedding jobs or builder runs
- files related to `verse_embedding_jobs`
- files related to `verse_feed_post_features`
- files related to `verse_aesthetics_seed`
- files related to feed delivery / getFeed / getFeedItem / post features
- files related to Supabase Storage migration / media URL resolution
- Railway service scripts / cron services

If exact names differ, find the real ones.

---

## Output format I want

Produce a structured report with these exact sections:

# Rora licensed-image fetcher investigation

## 1. Current media/storage flow
- file paths
- functions
- step-by-step flow
- constraints

## 2. Current embedding worker flow
- file paths
- endpoints
- job lifecycle
- env vars
- tables read/written
- constraints

## 3. Current classification flow
- file paths
- functions
- tables
- thresholds / logic
- constraints

## 4. Current aesthetic builder flow
- file paths
- queries
- assumptions
- constraints

## 5. Current feed/content delivery flow
- backend path
- frontend expectations
- whether non-post content is possible
- constraints

## 6. Existing cron/service patterns
- file paths
- service structure
- best template

## 7. DB/schema implications
- tables involved
- what supports extension
- what is tightly post-coupled
- likely new tables needed

## 8. Recommended integration point for a daily licensed-image fetcher
Give a reasoned recommendation for:
- where the new fetcher should insert data
- whether imported assets should be separate from posts
- whether the embedding jobs table should support multiple entity types
- whether the feed should later render imported assets directly or only after promotion

## 9. Risks / coupling / hidden gotchas
List all architecture traps, including:
- assumptions that everything is a post
- moderation issues
- attribution gaps
- ranking/feed contamination risks
- worker limitations
- builder limitations

## 10. Final recommendation before implementation
A concise implementation-direction recommendation based on the investigation only.
No code yet.

---

## Investigation rules

- Do not modify files.
- Do not invent behavior that you did not verify.
- Quote exact file paths and function names.
- If uncertain, say exactly what is uncertain and why.
- Prefer tracing actual code paths over summarizing architecture loosely.
- Be thorough enough that the next step can be a clean implementation prompt with minimal ambiguity.

Now inspect the codebase and return the report.