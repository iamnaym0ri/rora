#!/usr/bin/env bash
# Run SQL on the production data host's supabase-db, over the tailnet. SQL on stdin. Always -At, pipe-separated
# via SQL concatenation rather than psql -F, which does not survive ssh quoting.
set -euo pipefail
ssh -i ~/.ssh/rora_vps_migration -o BatchMode=yes -o ConnectTimeout=15 \
    -o StrictHostKeyChecking=accept-new ubuntu@rora-data-vps.tail3e8e6b.ts.net \
    'docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -At'
