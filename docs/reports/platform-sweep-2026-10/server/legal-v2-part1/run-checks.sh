#!/usr/bin/env bash
# Legal v2 Part 1 checks on the work tree (no network writes). Usage: run-checks.sh <label>
W=/home/iamnaym0ri/rora-legal-v2/wt; L=$1
cd $W
echo "### $L $(date -u +%FT%TZ)"
echo '$ node scripts/checkLegalRelease.mjs'; node scripts/checkLegalRelease.mjs; echo "exit=$?"
echo '$ assertLegalArtifactIntegrity({verifySources:true})'; node -e "import('./shared/legal/releaseGuard.mjs').then(async m=>{let err=null,r=null;try{r=m.assertLegalArtifactIntegrity({verifySources:true})}catch(e){err=e.message}const s=m.readLegalRelease();console.log(JSON.stringify({integrityOk:!err,err,bindings:Object.keys(s.release.sourceBindings).length,activationAllowed:s.release.activationAllowed,effectiveDate:s.release.effectiveDate,serving:m.inspectLegalServing(s.catalog)}))})"
echo '$ (backend-logic) vitest run tests/legalActivationDue.test.mjs tests/legalRelease.test.mjs tests/riskPolicyRelease.test.mjs'
cd $W/backend-logic && SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=placeholder npx vitest run tests/legalActivationDue.test.mjs tests/legalRelease.test.mjs tests/riskPolicyRelease.test.mjs 2>&1 | grep -E "✓|✗|×|FAIL|Test Files|Tests |Error|AssertionError|expected" | head -40
echo '$ (backend-logic) node --test tests/legalArtifactGuard.test.mjs'; node --test tests/legalArtifactGuard.test.mjs 2>&1 | grep -E "^(✔|✖|ℹ (tests|pass|fail))"
cd $W/rora-frontend && echo '$ (rora-frontend) node --test src/pages/legal/CurrentPolicy.test.mjs'; node --test src/pages/legal/CurrentPolicy.test.mjs 2>&1 | grep -E "^(✔|✖|ℹ (tests|pass|fail))"
