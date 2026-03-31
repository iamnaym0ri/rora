# Post-Deployment Audit: Wave Logic Verification + Full Security Review

**For:** Claude Code implementation
**Date:** 2026-03-31
**Scope:** Two-part audit — (1) verify the three-wave Aesthetic Verse changes for algorithmic logic bugs, (2) full security review of the Rora codebase
**Output:** A detailed report with findings, severity ratings, and fix recommendations

---

## PART 1: Wave Logic Verification

### What was deployed

Three waves of changes were recently applied to the Aesthetic Verse system:

1. **Canonical expansion:** 40 aesthetic canonicals (up from 6) with CLIP text-encoded `seed_emb` vectors in the registry
2. **Learning unification:** `taste_emb` (512-dim CLIP) is now the primary taste signal, core decay (75-day half-life), pure embedding feed scoring, embedding-based tracker identity
3. **Feed intelligence:** impression tracking (`verse_feed_impressions`), impression-aware scoring penalties, explore slots (10% of feed), seed promotion moved to background job, builder `LINK_SIM_THRESH` raised to 0.38

Plus a batch reclassification of all existing posts and seed assets against the 40-canonical registry.

### What to inspect

Go through every file that was modified in these deployments. The key files are likely:

**Taste/learning layer:**
- The taste update function (search for `blendTaste`, `applyTasteSignal`, `updateTaste`, or similar)
- Look for where `taste_emb` is updated on feed events
- Look for where `taste_vec` / `aesthetic_vec` is updated as secondary

**Feed scoring:**
- `getFeed` or equivalent in `verseService.js`
- The similarity computation between `taste_emb` and post `img_emb`
- The impression penalty logic
- The explore slot selection and insertion

**Tracker:**
- `buildTrackerSnapshot` / `refreshAestheticTrackerSnapshot` or similar
- `classifyEmbAgainstCanonicals` function
- `computeLatelyTasteEmb` function
- Core/lately relationship computation

**Impression system:**
- `batchInsertImpressions` 
- `markImpressionEngaged`
- `getUnengagedImpressionCounts`
- Cleanup jobs

**Background jobs:**
- Seed promotion interval in `server.js`
- Impression cleanup interval
- Tripwire cleanup interval

**Builder:**
- `discoverEmergentSeeds.js` — specifically `LINK_SIM_THRESH` and any interaction with the expanded canonical set

### Specific logic bugs to hunt for

Check each of the following. These are the most likely failure modes based on what was changed:

#### 1. Taste embedding normalization

After blending a new signal into `taste_emb`, is the vector being L2-normalized?

```
taste_emb += alpha * post_emb
taste_emb = taste_emb / ||taste_emb||  // THIS MUST HAPPEN
```

If normalization is missing, `taste_emb` will grow in magnitude over time, which breaks cosine similarity (it becomes dominated by the direction of accumulated signal rather than relative preference). Check:
- Is normalization happening after EVERY blend, not just sometimes?
- Is the norm check guarding against division by zero (empty/new profiles)?
- Is normalization happening AFTER decay is applied, not before?

#### 2. Decay applied in the right order

The core decay should be: decay first, then blend new signal, then normalize.

```
CORRECT ORDER:
1. taste_emb *= decay_factor        // shrink old signal
2. taste_emb += alpha * post_emb    // add new signal
3. taste_emb = normalize(taste_emb) // re-normalize

WRONG ORDER (would cause issues):
1. taste_emb = normalize(taste_emb) // normalizing before decay does nothing
2. taste_emb *= decay_factor        // then shrinking
3. taste_emb += alpha * post_emb    // then adding
```

Check the actual code order.

#### 3. Decay time delta computation

The decay uses `last_taste_update_at` to compute elapsed time. Check:
- Is `last_taste_update_at` actually being WRITTEN on every update? If it's not updated after the blend, the next decay will use a stale timestamp and over-decay.
- Is the time delta in the right units? The formula expects days: `exp(-dt_days * ln2 / 75)`. If `dt` is accidentally in milliseconds or seconds, decay will either be zero (too small) or catastrophic (too large).
- What happens for a brand new user with no `last_taste_update_at`? Is there a null guard?

#### 4. Negative event handling in embedding space

Hide events have a negative alpha (-0.22). In embedding space:
```
taste_emb += (-0.22) * post_emb
```
This pushes the taste vector AWAY from the hidden post. Check:
- Does this actually work correctly after normalization? Subtracting a vector and re-normalizing can produce unexpected directions if the taste vector is short.
- Is the sign being preserved through the alpha computation? Some code paths might take `abs(alpha)` somewhere.

#### 5. Impression penalty double-counting

The impression system inserts a row every time a post is shown. The penalty is based on count of unengaged impressions. Check:
- If a user loads the same feed page twice (refresh, back button, etc.), does that insert duplicate impression rows for the same posts? This would double the penalty unfairly.
- Is there deduplication? Something like: only insert an impression if one doesn't already exist for this user+post within the last N minutes.
- The cleanup job deletes impressions older than 30 days. Is the index on `shown_at` being used, or is it doing a full table scan on every cleanup?

#### 6. Explore slot position collisions

Explore slots are inserted at specific positions (e.g., positions 3 and 7 in a 20-item feed). Check:
- What happens if the scored feed has fewer posts than the explore slot position? (e.g., only 5 scored posts but explore slot at position 7)
- What happens if there are no posts from unfamiliar aesthetics to fill explore slots? Does the code gracefully fall back to regular scored posts, or does it leave a gap?
- Are explore posts excluded from the regular scored list? If not, the same post could appear twice — once in its natural position and once in an explore slot.

#### 7. Tracker embedding classification edge cases

`classifyEmbAgainstCanonicals` compares `taste_emb` against all canonical `seed_emb` vectors. Check:
- What happens when `taste_emb` is a zero vector (brand new user, no events)? Cosine similarity with a zero vector is undefined (0/0). Does the code handle this?
- What happens when no canonical similarity exceeds some minimum threshold? Does the tracker assign "unknown" or does it force-assign the highest match even if it's 0.05?
- Are the canonical embeddings being cached or loaded fresh every snapshot? If loaded fresh, is there a race condition where the registry changes mid-snapshot?

#### 8. Lately computation using correct embeddings

`computeLatelyTasteEmb` builds a short-term taste vector from recent events. Check:
- Is it pulling the POST's `img_emb` (CLIP image embedding from `verse_feed_post_features`) or something else?
- If a post's features have been deleted or the post was removed, does the computation handle null/missing embeddings gracefully?
- Is the 10-day window computed correctly? Check whether the timestamp comparison is `>= NOW() - 10 days` or if there's an off-by-one.

#### 9. Feed scoring null safety

The feed scoring uses `taste_emb` for similarity. Check:
- What happens when `taste_emb` is null (new user)? Does the scoring formula produce NaN, or does it gracefully fall back to recency+popularity only?
- What happens when a post has no `img_emb`? The brief said keyword similarity is the fallback — is that actually implemented, or does the code return 0 / NaN / crash?
- Are all the score components (`emb_sim`, `recency`, `pop`, `aestheticBoost`, `socialBoost`, `impressionPenalty`) guaranteed to be numbers? Or could any be undefined/null and produce NaN when summed?

#### 10. Background job error isolation

Three background jobs were added to `server.js`:
- Seed promotion (every 5 min)
- Impression cleanup (daily)
- Tripwire cleanup (weekly)

Check:
- Is each job wrapped in try/catch? An unhandled exception in a setInterval callback can crash the entire Node process.
- Are the jobs using the same database pool as request handlers? Under load, background jobs competing for connections could starve the feed endpoint.
- Is there any guard against overlapping runs? If seed promotion takes longer than 5 minutes, could two runs overlap and create duplicate promoted posts?

#### 11. Promoted post sync after reclassification

The reclassification updated `verse_seed_asset_features` and synced to promoted post projections. Check:
- Is the promotion service aware of the new classification? When new seed assets are promoted going forward, does the promotion copy the correct `top_aesthetic` from the updated seed asset features?
- Could there be a window where a seed asset gets reclassified but its already-promoted post still has the old label? (The batch sync handled existing promotions, but what about promotions that happen during/after the batch?)

#### 12. Threshold consistency

The reclassification used 0.24 (matching the live worker) but the brief originally said 0.30. Check:
- What threshold does the live `classify_aesthetic` function in the embed worker actually use?
- What threshold does the `getFeed` aesthetic boost use (if any)?
- What threshold does the builder use for novelty checking (`NOVELTY_SIM_CAP`)?
- Are there any hardcoded 0.30 values from the wave deployments that should be 0.24?
- Document every place a classification threshold appears and what value it has.

---

## PART 2: Full Security Review

### Scope

Review the ENTIRE Rora codebase for security vulnerabilities. Not just the Aesthetic Verse — everything. The backend handles user authentication, file uploads, database queries, API endpoints, and external service integrations. All of it is in scope.

### Critical vulnerability categories to check

#### A. SQL Injection

Search the entire codebase for raw SQL queries. For every query, check:

- Is user input EVER concatenated directly into a SQL string?
- Are all parameters passed via parameterized queries ($1, $2, etc.) or a query builder?
- Pay special attention to:
  - Search endpoints (users often type arbitrary strings)
  - Filter/sort parameters (column names, ORDER BY clauses — these can't always be parameterized)
  - Pagination (LIMIT/OFFSET from user input)
  - Any endpoint that accepts arrays, JSON, or complex objects

```bash
# Find potential SQL injection vectors
grep -rn "query(" --include="*.js" | grep -v "node_modules" | grep -v "\$[0-9]"
grep -rn '`SELECT\|`INSERT\|`UPDATE\|`DELETE' --include="*.js" | grep -v "node_modules"
grep -rn "string concatenation in SQL" --include="*.js" | grep -v "node_modules"
```

Look specifically for patterns like:
```javascript
// DANGEROUS — user input directly in query string
query(`SELECT * FROM users WHERE username = '${username}'`)
query("SELECT * FROM posts WHERE id = " + postId)
query(`SELECT * FROM posts ORDER BY ${sortColumn}`)  // column name injection

// SAFE — parameterized
query('SELECT * FROM users WHERE username = $1', [username])
```

#### B. Authentication & Authorization

Review the auth system:

- How are sessions/tokens managed? JWT? Session cookies?
- Is there proper token expiration and refresh?
- Are auth tokens validated on EVERY protected endpoint, or are some endpoints accidentally unprotected?
- Is there rate limiting on login/signup to prevent brute force?
- Can a user access another user's data by changing an ID in the request? (IDOR — Insecure Direct Object Reference)
  - Example: `GET /api/user/123/profile` — can user 456 access this?
  - Example: `DELETE /api/posts/789` — does it verify the requester owns the post?
- Are admin/moderator endpoints properly gated?

```bash
# Find all route definitions
grep -rn "router\.\(get\|post\|put\|delete\|patch\)" --include="*.js" | grep -v "node_modules"
# Find which ones have auth middleware
grep -rn "requireAuth\|authenticate\|isAuthenticated\|verifyToken" --include="*.js" | grep -v "node_modules"
```

#### C. Input Validation

For every API endpoint, check:

- Is request body validated with Zod, Joi, or similar before use?
- Are path parameters validated (UUID format, string length limits)?
- Are query parameters validated and sanitized?
- Can oversized payloads crash the server? (request body size limits)
- Are file uploads validated for type, size, and content?

```bash
# Find endpoints and their validation
grep -rn "req\.body\|req\.params\|req\.query" --include="*.js" | grep -v "node_modules"
# Find Zod validation
grep -rn "z\.\|zod\|\.parse\|\.safeParse" --include="*.js" | grep -v "node_modules"
```

#### D. Rate Limiting

- Is there rate limiting on authentication endpoints (login, signup, password reset)?
- Is there rate limiting on expensive endpoints (feed generation, search, embed worker triggers)?
- Is there rate limiting on write endpoints (post creation, comment creation)?
- Can an attacker spam the impression tracking endpoint to bloat the database?
- Can an attacker spam feed requests to overload the scoring computation?

#### E. Cross-Site Scripting (XSS)

If the backend returns user-generated content (captions, comments, usernames, aesthetic names):

- Is HTML escaped before rendering?
- Are user inputs stored raw but escaped on output?
- Can a user inject `<script>` tags via post captions, comments, profile bios, or aesthetic tags?
- Are Content-Security-Policy headers set?

#### F. Cross-Site Request Forgery (CSRF)

- If using cookies for auth, are CSRF tokens implemented?
- Is SameSite cookie attribute set?
- Are state-changing operations (POST/PUT/DELETE) protected against CSRF?

#### G. API Key / Secret Exposure

- Are API keys (Pexels, Google Vision, Supabase, etc.) hardcoded in source code?
- Are they loaded from environment variables?
- Is `.env` in `.gitignore`?
- Are there any API keys accidentally committed in git history?
- Are there any keys in frontend code that should be backend-only?

```bash
# Find potential hardcoded secrets
grep -rn "apiKey\|api_key\|API_KEY\|secret\|SECRET\|password\|PASSWORD" --include="*.js" --include="*.ts" --include="*.env*" | grep -v "node_modules" | grep -v ".env.example"
# Check gitignore
cat .gitignore | grep -i "env"
```

#### H. Database Security

- Is the database connection using SSL?
- Are database credentials in environment variables (not hardcoded)?
- Is the database user role limited to necessary permissions (not superuser)?
- Are there any raw `DROP TABLE`, `TRUNCATE`, or `ALTER TABLE` commands accessible via API?
- Could a malicious input trigger a denial-of-service via expensive queries? (e.g., searching with a regex that causes catastrophic backtracking)

#### I. File Upload Security

If users can upload images:

- Is the file type validated (not just extension — check magic bytes)?
- Is file size limited?
- Are uploaded files stored in a safe location (not executable)?
- Is the filename sanitized (path traversal prevention)?
- Are image processing libraries up to date (ImageMagick/Sharp vulnerabilities)?

#### J. Dependency Vulnerabilities

```bash
# Check for known vulnerabilities in npm packages
npm audit
# Check for outdated packages
npm outdated
```

#### K. Error Handling / Information Leakage

- Do error responses expose stack traces in production?
- Do error responses expose database schema or query details?
- Is there a global error handler that sanitizes errors before sending to client?
- Are 500 errors logged server-side but only a generic message sent to client?

```bash
# Find error handling patterns
grep -rn "catch\|\.catch\|error" --include="*.js" | grep -v "node_modules" | grep "res\." | head -30
```

#### L. Supabase-Specific Security

If using Supabase:

- Are Row Level Security (RLS) policies enabled on all tables?
- Is the anon key used only for public operations?
- Is the service role key ONLY used server-side, never exposed to frontend?
- Are Supabase auth policies correctly restricting data access?
- Can a user bypass RLS by calling the Supabase API directly with the anon key?

#### M. External Service Security

- Pexels API: Is the API key rate-limited? Could an attacker trigger excessive Pexels API calls?
- Google Vision: Same question. Is there cost protection?
- CLIP embed worker: Can external requests trigger embed jobs? Is there authentication on the worker trigger?

#### N. Headers and Transport Security

- Is HTTPS enforced in production?
- Are security headers set? Check for:
  - `Strict-Transport-Security` (HSTS)
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY` or `SAMEORIGIN`
  - `Content-Security-Policy`
  - `X-XSS-Protection`
- Are CORS settings restrictive (not `*` for all origins)?

```bash
# Find CORS configuration
grep -rn "cors\|CORS\|Access-Control" --include="*.js" | grep -v "node_modules"
# Find header settings
grep -rn "setHeader\|helmet\|security" --include="*.js" | grep -v "node_modules"
```

---

## Report Format

Produce a single report with these sections:

### Section 1: Wave Logic Audit

For each of the 12 logic checks above, report:
- **Status:** PASS / FAIL / WARNING
- **Finding:** What you found in the code
- **Location:** File and line number
- **Impact:** What would go wrong if this is a bug
- **Fix:** Specific code change if needed

### Section 2: Security Audit

For each vulnerability category (A through N), report:
- **Status:** SECURE / VULNERABLE / NEEDS REVIEW
- **Findings:** Specific instances found (with file/line references)
- **Severity:** CRITICAL / HIGH / MEDIUM / LOW
- **Fix:** Specific remediation for each finding

### Section 3: Critical Fixes (Do Immediately)

List any finding with CRITICAL or HIGH severity that should be fixed before anything else. Include exact code changes.

### Section 4: Recommended Fixes (Do Soon)

List MEDIUM severity findings with recommended fixes.

### Section 5: Hardening Suggestions (Do Eventually)

List LOW severity findings and general hardening recommendations.

### Section 6: Threshold Consistency Map

List every place in the codebase where a classification/similarity threshold appears, what value it has, and whether they're consistent.

---

## How to Execute This Audit

1. Read this entire brief first
2. Systematically go through PART 1 (logic checks 1-12), inspecting the actual code for each
3. Systematically go through PART 2 (security categories A-N), using the grep commands and manual inspection
4. Write the report in the format specified above
5. If you find a CRITICAL security vulnerability, flag it prominently at the top of the report

Do NOT fix anything during this audit. This is an inspection-only pass. The report will be reviewed before any fixes are made.

---

*End of audit brief.*