#!/usr/bin/env bash
# WebKit review of the Aesthetic desktop/tablet refinement (2026-10-10).
#
# Run on a machine where Playwright's WebKit launches (macOS, or Linux with
# WebKit's system libraries). It never deploys, never touches a phone and
# never writes outside the two worktrees and OUT.
#
#   scripts/aestheticWebkitReview.sh <branch-worktree> <r2-worktree> <out-dir>
#
#   <branch-worktree>  checkout of fable/aesthetic-desktop-tablet-parity at the
#                      SHA under review (repository root, not rora-frontend)
#   <r2-worktree>      checkout of R2 1605270d40847ee95a9d9c869b7c0fa3496cd683
#                      (repository root); the harness files are copied into
#                      it, untracked, and its harness config is moved to 4196
#   <out-dir>          empty directory for captures, logs and diff summaries
#
# Both worktrees need `npm ci` in rora-frontend and
# `npx playwright install webkit` (Playwright 1.58.2, from package.json).
set -euo pipefail

BRANCH_ROOT=$(cd "${1:?branch worktree}" && pwd)
R2_ROOT=$(cd "${2:?R2 worktree}" && pwd)
OUT=$(mkdir -p "${3:?out dir}" && cd "$3" && pwd)
R2_SHA=1605270d40847ee95a9d9c869b7c0fa3496cd683

BRANCH_FE="$BRANCH_ROOT/rora-frontend"
R2_FE="$R2_ROOT/rora-frontend"

actual_r2=$(git -C "$R2_ROOT" rev-parse HEAD)
if [ "$actual_r2" != "$R2_SHA" ]; then
  echo "R2 worktree is at $actual_r2, expected $R2_SHA" >&2
  exit 2
fi
echo "branch under review: $(git -C "$BRANCH_ROOT" rev-parse HEAD)" | tee "$OUT/identity.txt"
echo "frontend tree:       $(git -C "$BRANCH_ROOT" rev-parse HEAD:rora-frontend)" | tee -a "$OUT/identity.txt"
echo "R2:                  $actual_r2" | tee -a "$OUT/identity.txt"

# 1. Harness into the R2 worktree (untracked copies; R2 source untouched).
HARNESS=(
  tests/visual/aestheticLargeScreenMock.ts
  tests/visual/aesthetic-large-screen.fixture.json
  tests/visual/aesthetic-phone-guard-capture.spec.ts
  tests/visual/aesthetic-phone-guard-protection.spec.ts
  tests/visual/aesthetic-large-screen-capture.spec.ts
)
for file in "${HARNESS[@]}"; do
  cp "$BRANCH_FE/$file" "$R2_FE/$file"
done
sed 's/4195/4196/g' "$BRANCH_FE/playwright.aesthetic.config.ts" > "$R2_FE/playwright.aesthetic.config.ts"

# 2. One Vite server per worktree (never two servers on one root).
start_server() {
  local dir=$1 port=$2
  (cd "$dir" && rm -rf node_modules/.vite && nohup npm run dev -- --host 127.0.0.1 --port "$port" --strictPort > "$OUT/vite-$port.log" 2>&1 &)
  for _ in $(seq 1 60); do
    curl -s -o /dev/null "http://127.0.0.1:$port/" && return 0
    sleep 2
  done
  echo "dev server on $port did not start" >&2
  exit 3
}
start_server "$BRANCH_FE" 4195
start_server "$R2_FE" 4196

run() {
  local dir=$1 label=$2 spec=$3 log=$4
  (cd "$dir" && AES_CAPTURE_DIR="$OUT/captures" AES_CAPTURE_LABEL="$label" AES_CAPTURE_TIMEOUT_MS=900000 \
    ./node_modules/.bin/playwright test --config=playwright.aesthetic.config.ts --project=webkit --trace off \
    "$spec" --reporter=line > "$OUT/$log" 2>&1) || true
  echo "$label $spec: $(grep -oE '[0-9]+ (passed|failed|skipped|flaky)' "$OUT/$log" | tr '\n' ' ')"
}

# 3. Focused checks on the branch.
run "$BRANCH_FE" branch tests/visual/aesthetic-desktop-tablet-parity.spec.ts parity-webkit.log

# 4. Phone protection: same steps on both trees, then compare.
run "$R2_FE" r2 tests/visual/aesthetic-phone-guard-protection.spec.ts protect-r2-webkit.log
run "$BRANCH_FE" branch tests/visual/aesthetic-phone-guard-protection.spec.ts protect-branch-webkit.log
run "$R2_FE" r2 tests/visual/aesthetic-phone-guard-capture.spec.ts guard-r2-webkit.log
run "$BRANCH_FE" branch tests/visual/aesthetic-phone-guard-capture.spec.ts guard-branch-webkit.log
(cd "$BRANCH_FE" && node scripts/aestheticProtectionDiff.mjs "$OUT/captures/r2" "$OUT/captures/branch" --out "$OUT/protect-diff")
(cd "$BRANCH_FE" && node scripts/aestheticCaptureDiff.mjs "$OUT/captures/r2/webkit" "$OUT/captures/branch/webkit" --filter '^(phone|edge-phone)-' --out "$OUT/guard-diff")

# 5. Large-screen captures on the branch, for review by eye.
run "$BRANCH_FE" branch tests/visual/aesthetic-large-screen-capture.spec.ts capture-branch-webkit.log

echo "done: $OUT (protect-diff/summary.md, guard-diff/summary.json, captures/branch/webkit/*.png)"
echo "stop the two dev servers on 4195 and 4196 when finished"
