#!/usr/bin/env bash
# PLATFORM-SWEEP release 2.2.3 (2.2.2 tools/rel.sh retargeted to the R2.2.3 export): run R2.2.3's infra/release/rel.mjs (sha256 83ab9619…, unchanged since R2.1) and its
# ciGate.mjs (R2.2's own, sha256 91201d7b…: adds Embed Worker Proofs) from the git archive of R2.2.
# The Railway project token goes from the backend .env into the environment only (never argv, never printed);
# rel.mjs reads the GitHub token from ~/.config/rora-release/github-token itself.
set -euo pipefail
S=/home/iamnaym0ri/rora-ps-release223/src/infra/release
[ "$(sha256sum "$S/rel.mjs" | cut -c1-64)" = 83ab9619739f1b2fda407d0d4a08cce08b6b7f0606b8b5861fedd7393bbb51be ] || { echo "rel.mjs hash mismatch"; exit 3; }
[ "$(sha256sum "$S/ciGate.mjs" | cut -c1-64)" = 91201d7b30bcb869c46f2f0969544d263b951791685815c268b8700e93cb4df2 ] || { echo "ciGate.mjs hash mismatch"; exit 3; }
ENVF=/home/iamnaym0ri/projects/rora/backend-logic/.env
export RAILWAY_PROJECT_TOKEN="$(node -e "const t=require('fs').readFileSync('$ENVF','utf8');const m=t.match(/^BUILD_RAILWAY_TOKEN=(.*)\$/m);process.stdout.write(m?m[1].trim().replace(/^['\"]|['\"]\$/g,''):'')")"
exec node "$S/rel.mjs" "$@"
