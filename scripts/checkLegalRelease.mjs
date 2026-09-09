import { assertLegalReleaseReady } from '../shared/legal/releaseGuard.mjs';
try {
  const release = assertLegalReleaseReady({ forCollection: false, verifySources: true });
  process.stdout.write(JSON.stringify({ ready: true, selected: release.intendedSelection, effectiveDate: release.effectiveDate }) + '\n');
} catch (error) {
  process.stderr.write(JSON.stringify({ ready: false, code: error.code, issues: error.issues || ['missing_release_artifact'] }) + '\n');
  process.exitCode = 1;
}
