#!/usr/bin/env python3
"""Local report reconciliation; does not connect to or modify infrastructure."""
import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
REPORT = Path(__file__).resolve().parents[1]
NODE = Path('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/node22-bin/node')


def read(path):
    return json.loads(path.read_text())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


observed = read(REPORT / 'public-cache-production-before.json')
runtime = read(REPORT / 'public-cache-runtime-before.json')
plan = read(REPORT / 'migration-phases.json')
approval = read(REPORT / 'owner-approval-2026-09-08.json')
catalog = read(ROOT / 'docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json')
tests = read(REPORT / 'public-cache-report-tests.json')
files = [
    'backend-logic/mediaArch/mediaContract.js',
    'backend-logic/mediaArch/mediaRouter.js',
    'backend-logic/mediaArch/ownedMedia.js',
    'backend-logic/scripts/sql/2026-09-08_media_cache_preparation.sql',
    'backend-logic/scripts/sql/2026-09-08_media_cache_cutover.sql',
    'backend-logic/scripts/sql/2026-09-08_legal_media_invalidation.sql',
    'docs/reports/legal-release-execution-2026-09-07/harness/observe-public-cache-runtime.mjs',
    'docs/reports/legal-release-execution-2026-09-07/harness/verify-public-cache-before.mjs',
]
syntax = []
for file in files:
    if file.endswith(('.js', '.mjs')):
        check = subprocess.run([str(NODE), '--check', str(ROOT / file)], capture_output=True, text=True)
        syntax.append({'file': file, 'passed': check.returncode == 0})

helper = subprocess.run([str(NODE), '--input-type=module', '-e', '''
import assert from 'node:assert/strict';
import {CACHE_POLICY, publicCacheControl} from './backend-logic/mediaArch/mediaContract.js';
const now = Date.parse('2026-09-08T00:00:00Z');
assert.equal(publicCacheControl({versioned: true}), 'public, max-age=0, s-maxage=3600, must-revalidate');
assert.equal(publicCacheControl({}), 'public, max-age=0, s-maxage=300, must-revalidate');
assert.equal(publicCacheControl({versioned: true, now, cacheUntil: new Date(now+12000).toISOString()}), 'public, max-age=0, s-maxage=12, must-revalidate');
assert.equal(publicCacheControl({now, cacheUntil: new Date(now-1).toISOString()}), CACHE_POLICY.PRIVATE);
assert.equal(publicCacheControl({now, cacheUntil: 'invalid'}), CACHE_POLICY.PRIVATE);
assert.match(CACHE_POLICY.PRIVATE, /no-store/);
assert.equal(Object.values(CACHE_POLICY).some(v => /immutable|stale-while-revalidate/.test(v)), false);
'''], cwd=ROOT, capture_output=True, text=True)

sql = ROOT / 'backend-logic/scripts/sql'
all_sql_hashes_match = all(digest(sql / m['id'].split(':')[2]) == m['sha256'] for m in observed['migrations'])
pending_mismatches = [name for name, expected in plan['transitionHashes'].items() if digest(sql / name) != expected]
candidate_checks = {
    kind: hashlib.sha256(catalog['documents'][doc_id]['contentText'].encode()).hexdigest() == approval['documentHashes'][kind]
    for kind, doc_id in approval['documents'].items()
}
result = {
    'reviewedAt': datetime.now(timezone.utc).isoformat(),
    'scope': 'Local source, existing observations, preserved approval hashes and targeted local tests. No fresh production connection or mutation in this report update.',
    'branch': subprocess.check_output(['git', 'branch', '--show-current'], cwd=ROOT, text=True).strip(),
    'head': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
    'restorationComplete': False,
    'deploymentReady': False,
    'sourceFiles': {f: digest(ROOT / f) for f in files},
    'syntaxChecks': syntax,
    'cacheHelperChecks': {'assertions': 7, 'passed': helper.returncode == 0, 'scope': 'Pure cache-header helper only; no route, SQL or CDN proof'},
    'targetedExistingTests': {
        'total': tests['numTotalTests'], 'passed': tests['numPassedTests'], 'failed': tests['numFailedTests'],
        'success': tests['success'], 'artifact': 'public-cache-report-tests.json',
    },
    'lastProductionObservationAt': observed['observedAt'],
    'recordedAppliedMigrations': len(observed['migrations']),
    'allRecordedAppliedSqlHashesPreserved': all_sql_hashes_match,
    'plannedPendingTransitions': len(plan['transitionOrder']) + len(plan['transitionPostlude']),
    'pendingHashMismatches': pending_mismatches,
    'newPreparationRegisteredInPlan': '2026-09-08_media_cache_preparation.sql' in plan['controlsOrder'],
    'newCutoverRegisteredInPlan': '2026-09-08_media_cache_cutover.sql' in plan['transitionPostlude'],
    'newPreparationOrCutoverInRecordedLedger': any('media_cache_' in m['id'] for m in observed['migrations']),
    'externalInventorySqlSha256': digest(sql / '2026-09-08_owned_media_historical_inventory.sql'),
    'approvedCandidateBodiesUnchanged': candidate_checks,
    't19TextUnchanged': digest(REPORT / 't19-replacement.txt') == approval['t19SectionTextSha256'],
    'candidateSelection': catalog['current'],
    'lastObservedLiveSelection': observed['selected'],
    'lastRuntimeObservationAt': runtime['observedAt'],
    'productionPerformanceMeasurementsForCorrection': None,
    'productionWarmUrlRevocationProofForCorrection': None,
    'reportUpdateInfrastructureMutations': 0,
}
(REPORT / 'public-cache-report-audit.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result, indent=2))
