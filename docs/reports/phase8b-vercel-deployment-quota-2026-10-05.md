# Vercel deployment quota — follow-up diagnosis

Rechecked at 2026-10-06 05:33–05:35 UTC (5 October in the owner timezone).
The last recorded app deployment failure is a deployment-rate limit, not a
branch-count limit or an application compile failure. No new deployment was
started solely to test whether the quota has freed a slot.

## Direct evidence

- GitHub returned 24 branch names. Branch existence is not the deployment quota.
- Repair commit `98b15344c7461f40dfeca5a7eedb2a9cd72b1170`, published on the
  non-main inbox-repair branch, successfully deployed all three Vercel projects
  at02:46:49,02:47:09 and02:47:31Z: app, waitlist and landing page.
- Main commit `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1` was rejected on all
  three projects at02:56:33Z: “Deployment rate limited — retry in 24 hours.”
- Documentation-only server receipt `71441f584f737c63363a4ad65fdbb3a0592da67c`
  also triggered all three projects; their statuses report the same quota error.
  Server-only publication prevents a main push, but does not prevent Vercel
  preview deployment attempts. Earlier server receipt publications contributed
  to this unnecessary activity.
- At05:33:50Z both public app domains still serve the old C0 index-C3hH-Out.js,
  hash b22bff2ed62d9a88498f24c7300d963da6c8093841931e8af939a9d8f3e94019.
- Management access remains403: the CLI credential is invalid; the configured
  release token cannot access the existing team. Exact billing plan, consumed
  counter and reset timestamp cannot be verified with this access.

One push can therefore cause three deployments. Frequent pushes across the
working branches amplify use of the shared deployment allowance. This mechanism
is verified; the exact number of successfully charged deployments is unknown.
Idle branches do not repeatedly deploy. Removing a branch or old deployment does
not undo already-created deployment events in the quota window.

## Initial diagnosis and options

Keep the branches and their work. Restrict Git-triggered deployments to main and
any deliberately selected preview branch. Vercel supports this through
`git.deploymentEnabled` in each project's configuration. Disabling just the
server/Android/iOS work-branch patterns would preserve unrelated preview workflows;
a main-only allowlist is stricter. The configuration must reach the branches whose
pushes trigger builds; changing only main must not be claimed to have reconfigured
existing branches that still carry the old files. The three project roots in this
repository are rora-frontend, rora-landing and rora-waitlist. At diagnosis only
rora-frontend has vercel.json, and it contains no branch deployment filter.

Do not use Ignored Build Step as the fix for this quota: Vercel explicitly says
those canceled builds still count toward deployment limits. Its automatic
unaffected-project skipping has workspace/dependency requirements; this repo's
root package.json does not declare workspaces. Converting the full repository's
package layout is not a small deployment fix and was not attempted.

For the current failed production deployment, either capacity must become
available as the allowance resets, or the owner must raise the existing
account limit. Then retry the tested main source, not an unreviewed preview just
because it exists. No purchase, branch deletion, settings change, repeated retry,
production deployment or phone operation was performed in this investigation.
The owner subsequently selected deliberate milestone releases; see below.

This diagnostic accompanies the deployment-control handoff and is saved in the
owner packet. GitHub itself remains available.

Primary documentation:
- [Default deployment per connected project](https://vercel.com/docs/monorepos)
- [Branch deployment controls](https://vercel.com/docs/project-configuration/git-configuration)
- [Deployment limits and owner-scoped 24-hour counters](https://vercel.com/docs/limits)

Evidence: phase8b-product-readiness-server-2026-10-05-evidence/vercel-quota-diagnosis.json
and vercel-quota-recheck.json. No credential values are included.

## Subsequent owner decision: coordinator-controlled milestone releases

The owner requested meaningful releases only and explicitly kept reconciliation
with the central coordinator. The server track now carries `git.deploymentEnabled:
false` in all three project configs. Application code/rewrites remain unchanged;
main and other tracks are not edited. The config-only handoff is usable for the
coordinator. Existing remote branch snapshots without it remain a deployment risk.
Ordinary Git updates are saved work; one deliberate deployment of the reconciled
main milestone is the release. The pending app release does not require deploying
landing or waitlist. Existing provider quota/access are not bypassed by this change.

At 05:43:52Z the reset timestamp still cannot be obtained. Recent GitHub records are
only generic quota failures; they are not a live countdown. The 24-hour documented
window is not a promise that exactly 24 hours remain now. No new deployment was
started to probe the reset.
