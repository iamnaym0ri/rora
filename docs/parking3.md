# Rora Admin Control Plane
# Phase 5 — Incidents, Automation Policy, Autonomous Recovery & Emergency Control

## Executor

**Claude Opus**

## Phase Type

**Final Admin Control-Plane Architecture + Implementation Phase**

Phase 5 completes the planned evolution of Rora's Admin system into a genuine platform control plane.

Phases 1–4 established:

```text
Phase 1
TRUTH

Phase 2
CONTROL-PLANE ARCHITECTURE

Phase 3
OBSERVATION + INTELLIGENCE

Phase 4
BOUNDED HUMAN OPERATIONS

Phase 5
INCIDENTS + POLICY-GOVERNED AUTOMATION + RECOVERY
```

This is the most authority-sensitive phase.

Do not optimize for the amount of automation implemented.

Optimize for:

```text
correct authority
bounded blast radius
deterministic policy
clear human ownership
reversibility
evidence
recovery
and the ability to refuse unsafe automation
```

---

# 1. Mandatory Orientation

Before changing code, gather current repository context.

Read in this order:

```text
1. Admin platform-control-plane reconnaissance

2. Phase 1
   Authority, Safety & Truth Repair

3. Phase 2
   Control-Plane Core

4. Phase 3
   Observability, Resident Observer &
   Infrastructure Intelligence

5. Phase 4
   Bounded Platform Operations &
   Owner-Authorized Verse Support

6. backend-logic/controlPlaneArch/

7. backend-logic/observerArch/

8. backend-logic/verseSupportArch/

9. current operation registry and adapters

10. current emergency architecture

11. current worker/job/scheduler architecture

12. privileged audit / ops-run / intent architecture

13. current Admin frontend
```

Treat reports as orientation.

Treat current executable repository reality as authoritative.

Do not assume an operation remains automatable merely because Phase 4 described it that way.

Revalidate everything.

---

# 2. Existing Baseline

The following are hard constraints.

## Phase 1

```text
truthful authority
fail-closed security evidence
execution intents
explicit emergency semantics
Admin CI
```

## Phase 2

```text
33-system registry
dependency graph
capability model
scope model
two authority planes
risk model
operation registry
operation engine
two-axis run state
actor model
evidence correlation
recommendation separation
```

## Phase 3

```text
resident observer
durable observations
health
anomalies
intelligence analysis
reports
recommendations
read-only observer
fast / reasoning / critical logical tiers
```

## Phase 4

```text
26 operations
24 engine-backed
bounded human operations
human reconciliation
Verse inventory
Verse platform envelope inspection
owner-authorized Verse support drawbridge
```

None of these should be replaced.

---

# 3. Phase Mission

Phase 5 must create the architecture through which Rora can:

```text
detect operational problems
        ↓
determine whether they constitute incidents
        ↓
diagnose them
        ↓
recommend responses
        ↓
route decisions to the appropriate authority
        ↓
automatically execute ONLY pre-authorized safe responses
        ↓
verify effects
        ↓
recover / reconcile
        ↓
close the incident with durable evidence
```

This phase creates:

```text
Incident Management

Automation Policy

Automation Actor

Approval Routing

Safe Autonomous Execution

Autonomous Recovery

Subsystem Containment

Emergency Escalation

Incident Timeline

Post-action Verification

Control-Plane Closure
```

---

# 4. Fundamental Separation of Powers

The final system must preserve three completely separate concepts:

```text
INTELLIGENCE
"What probably happened?"
"What should we consider doing?"


POLICY
"Is software permitted to do that?"


OPERATION ENGINE
"Perform this exact registered action."
```

The architecture must make it impossible to collapse them accidentally.

---

# 5. AI Does Not Receive Authority

Phase 3 created:

```text
FAST SCOUT

REASONING INVESTIGATOR

CRITICAL ANALYST
```

These remain **reasoning tiers**, not actors.

All model-assisted analysis remains under the Observer/intelligence architecture.

Increasing model capability must never increase authority.

Conceptually:

```text
FAST
   │
REASONING
   │
CRITICAL
   │
   ▼
ANALYSIS / RECOMMENDATION


NOT


FAST       → little authority
REASONING  → more authority
CRITICAL   → Root
```

No such relationship may exist.

---

# 6. Automation Is Not the AI

The automation actor must be distinct from the Observer.

Phase 2 declared:

```text
ACTOR_KIND.AUTOMATION
GRANT_SOURCE.AUTOMATION_POLICY
```

but intentionally granted them nothing.

Phase 5 may now implement them.

The architecture should become:

```text
Observer
   │
   ├── measures
   ├── detects
   ├── analyzes
   └── recommends
          │
          ▼
   Automation Policy
          │
    deterministic decision
          │
        allowed?
       /       \
     no         yes
     │           │
     ▼           ▼
   stop      Automation Actor
                  │
                  ▼
           Operation Engine
```

The model does not become the Automation Actor.

---

# 7. Separate Automation Identity

Create a stable automation identity distinct from:

```text
privileged_account
observer
system
verse_owner_delegate
```

For example conceptually:

```text
actor kind:
automation

identity:
rora.automation.resident
```

Exact naming should follow existing conventions.

It must have:

```text
no human tier
no privileged session
no owner grant
no observer token reuse
```

Do not authenticate automation using:

```text
Root credentials
privileged cookies
observer credentials
```

Use a separately bounded system identity.

---

# 8. Observer and Automation Credentials Must Be Distinct

A compromised Observer credential must not grant mutation authority.

Therefore:

```text
RORA_OBSERVER_TOKEN
```

must never authenticate:

```text
ACTOR_KIND.AUTOMATION
```

If an automation service credential is required, define a separate secret.

Prove outside-in that:

```text
observer credential
    → observer only

automation credential
    → automation only

privileged cookie/session
    → human only
```

---

# 9. Evolve the Run Ledger Carefully

Phase 2 deliberately retained:

```text
privileged_ops_runs.actor_account_id NOT NULL
```

because it structurally prevented non-human privileged runs.

Phase 5 must not casually relax this constraint.

If Automation is going to execute operations through the same Operation Engine, design an explicit durable actor representation.

A valid shape may require concepts such as:

```text
actor_kind

actor_account_id

automation_policy_id

automation_identity
```

with mutually exclusive CHECK constraints.

Example conceptual invariants:

```text
privileged_account
    → actor_account_id REQUIRED
    → automation_policy_id NULL


automation
    → actor_account_id NULL
    → automation_policy_id REQUIRED


observer
    → INVALID FOR OPS RUN
```

Do not simply:

```sql
ALTER actor_account_id DROP NOT NULL;
```

and trust application code.

The database should make invalid actor shapes unwritable.

---

# 10. Observer Must Remain Structurally Unable to Start Runs

After any Phase 5 ledger migration:

```text
observerReadOnlyProof() == []
```

must still hold.

Additionally prove at the database level where practical:

```text
observer actor
    cannot form a valid operation-run actor shape
```

Phase 5 must strengthen the distinction:

```text
Observer watches.

Automation acts only under policy.
```

---

# 11. Incident Model

Phase 3 created **anomalies**.

Do not rename anomalies into incidents.

They represent different concepts.

```text
ANOMALY
Something unusual was observed.


INCIDENT
Rora has entered an operational response process.
```

Not every anomaly becomes an incident.

---

# 12. Incident Creation

An incident may originate from:

```text
confirmed anomaly

multiple correlated anomalies

manual operator declaration

security signal

data-integrity concern

repeated unresolved degradation
```

AI analysis may recommend incident creation.

AI analysis must not be the sole authorization source for operational action.

Creating an incident record itself is non-destructive and may be automated when deterministic criteria are satisfied.

---

# 13. Incident State Machine

Design an explicit incident lifecycle.

A likely conceptual shape is:

```text
declared
    ↓
triage
    ↓
investigating
    ↓
contained
    ↓
recovering
    ↓
monitoring
    ↓
resolved
    ↓
closed
```

Do not use these exact names blindly.

The state machine must represent actual Rora workflow.

Avoid a single:

```text
open / closed
```

boolean.

---

# 14. Incident Severity

Use a closed severity model.

Severity should be initially derived from deterministic evidence such as:

```text
affected systems

system criticality

health state

duration

dependency centrality

security classification

data-integrity risk

user impact

repeat occurrence
```

Intelligence may refine interpretation.

It must not be the sole source of severity for objectively measurable failures.

---

# 15. Incident Evidence

Every incident must correlate to evidence.

Possible links include:

```text
anomalies

observations

analyses

recommendations

operation runs

automation policy decisions

human approvals

reconciliation findings

recovery observations
```

One incident should allow the operator to reconstruct:

> What happened, what Rora knew, what Rora believed, what was recommended, what was authorized, what actually happened, and how the system recovered.

---

# 16. Incident Timeline

Implement a durable, preferably append-oriented incident timeline.

Event classes might include:

```text
incident created

severity changed

analysis completed

recommendation created

human acknowledged

automation policy evaluated

operation attempted

operation verified

operation failed

containment applied

recovery started

system recovered

incident resolved

incident closed
```

Do not rewrite history when state changes.

---

# 17. Automatic Incident Promotion

Define deterministic conditions under which an anomaly may become an incident automatically.

Examples:

```text
confirmed critical anomaly

multiple confirmed high anomalies
sharing a critical dependency

persistent unavailable core system

security anomaly crossing a defined threshold
```

Do not promote every moderate anomaly.

Prevent incident spam.

---

# 18. Incident Deduplication

Multiple anomalies may represent one incident.

Use deterministic correlation where possible:

```text
shared dependency
same affected system
same failure classification
overlapping time window
same evidence family
```

Do not use AI prose as incident identity.

AI may suggest that two episodes are related.

Deterministic logic must establish the durable relationship or route it for human confirmation.

---

# 19. Automation Policy Store

Build the policy system **before granting Automation any capability**.

The policy store is the source of operational permission for non-human action.

Automation defaults to:

```text
DENY
```

No policy:

```text
NO ACTION
```

Unknown policy state:

```text
NO ACTION
```

Unavailable policy store:

```text
NO ACTION
```

---

# 20. Architecture Identity vs Dynamic Policy

Follow Phase 2's established rule:

```text
static architecture → code

dynamic operational state → database
```

Therefore:

## Code should define

```text
which operations may EVER be automated

which condition types exist

which scope types may be used

which safety requirements apply

maximum policy capabilities
```

## Database may define

```text
whether an eligible policy is enabled

target operation

target scope

condition parameters

cooldown

attempt limit

effective window

approval mode
```

Do not create a database-driven language capable of inventing arbitrary behavior.

---

# 21. Closed Automation Condition Vocabulary

Do not store:

```text
JavaScript

SQL

shell

arbitrary expressions

user-supplied executable code
```

as policy.

Create a closed condition vocabulary.

Examples may include:

```text
anomaly_confirmed

system_health_is

system_health_for_duration

dependency_health_is

consecutive_failures

collector_failure_count

job_error_count_above

operation_not_run_within

incident_severity_at_least

cooldown_elapsed
```

Only add conditions backed by real evidence.

---

# 22. Policy Modes

Distinguish at least:

```text
RECOMMEND_ONLY

HUMAN_ACTION_REQUIRED

AUTO_EXECUTE
```

or equivalent.

Meaning:

## Recommend only

Rora can generate guidance.

## Human action required

Rora surfaces the operation and routes it to an authorized person.

## Auto execute

The Automation Actor may execute the exact registered operation if every policy condition holds.

Do not conflate these.

---

# 23. All Policies Disabled By Default

Creating an automation policy must not silently arm it.

Default:

```text
enabled = false
```

Activation of an `AUTO_EXECUTE` policy should require high human authority.

Given the power involved, strongly evaluate Root-only activation.

Use the existing:

```text
risk
preview
intent
audit
```

architecture for policy activation itself.

---

# 24. Automation Policy Is Itself Controlled State

Operations such as:

```text
create automation policy

modify automation policy

enable automation policy

disable automation policy
```

are privileged Control-Plane operations.

They must themselves receive:

```text
capability
risk
scope
preview
audit
verification
```

Do not mutate policy rows through miscellaneous Admin CRUD.

---

# 25. Automation Eligibility Gate

Before a policy can reference an operation, verify:

```text
operation is registered

operation is engine-backed

operation risk permits automation

riskPolicy.automationEligibleEver == true

capability allows automation policy grant

operation does not require owner grant

operation has sufficient verification

operation has an acceptable recovery story
```

If any fails:

```text
policy creation/activation refused
```

---

# 26. Never Automate Owner Grants

This invariant is absolute.

Automation may not:

```text
receive a Verse owner grant

approve a Verse owner grant

use a Verse owner grant

perform Verse-internal support reads

request expanded owner capability
```

Support access is human-to-human delegated authority.

Keep:

```text
verse_owner_grant
```

and:

```text
automation_policy
```

disjoint.

---

# 27. Never Automate Sensitive Mutation Or Above

The Phase 4 handoff states that current:

```text
sensitive_mutation
high_blast
security_critical
```

levels are not automation-eligible.

Preserve that.

Do not weaken the risk model merely to demonstrate automation.

Automatic execution should initially live only inside already eligible risk classes.

---

# 28. Initial Automation Candidate Recon

Revalidate the three Phase 4 candidate operations:

```text
ops.embed_jobs.retry_failed

ops.embed_jobs.reap_stale

platform.schedulers.set_pause
```

For each determine:

```text
Is automatic execution actually beneficial?

What exact evidence should trigger it?

What scope is allowed?

What batch limit?

What cooldown?

How many attempts?

What recovery exists?

What would make automatic execution unsafe?
```

Do not enable all three merely because they are eligible.

---

# 29. Minimum Autonomous Demonstration

Phase 5 should prove at least one genuine:

```text
evidence
    ↓
policy evaluation
    ↓
automation actor
    ↓
operation engine
    ↓
verification
    ↓
incident/timeline evidence
```

flow.

This should occur through:

```text
tests

controlled non-production execution

or transaction/fixture-backed verification
```

Do not mutate production merely to produce a dramatic screenshot.

---

# 30. Automated Execution Must Use the Existing Operation Engine

Do not create:

```text
automationRunnerThatDirectlyCallsDomainService()
```

behind the Control Plane.

Automation must enter through the same bounded operation system humans use.

Conceptually:

```text
Automation Actor
      │
Automation Policy Grant
      │
      ▼
Operation Engine
      │
      ▼
Risk
Scope
Capability
Run
Adapter
Verify
Reconcile
Audit
```

The actor/authorization source differs.

The operation does not.

---

# 31. No Machine Execution Intents

Do not invent a fake human execution intent for Automation.

Initial auto-eligible operations should not require human intent by risk policy.

If an operation requires:

```text
step-up
execution intent
typed acknowledgement
```

then it is not eligible for autonomous execution in this phase.

Do not create:

```text
robot step-up token
```

to get around that architecture.

---

# 32. Policy Decision Record

Every automation evaluation that could have caused an action should generate durable evidence.

Record:

```text
policy

incident

operation

scope

input evidence

conditions

condition outcomes

decision

reason

timestamp
```

At minimum distinguish:

```text
allowed

denied

cooldown

attempt_limit

policy_disabled

condition_not_met

dependency_unavailable

operation_unavailable

human_required
```

---

# 33. AI Cannot Be a Policy Condition By Itself

Do not permit:

```text
if model.confidence > 0.92:
    execute
```

as sufficient authority.

AI analysis may contribute evidence such as:

```text
hypothesis
confidence
classification
recommendedOperationId
```

but `AUTO_EXECUTE` must still rely on deterministic safety predicates.

Example:

```text
Reasoning model:
"Worker appears stuck."

Policy:
confirmed anomaly
AND worker heartbeat stale for 15m
AND queue depth > 0
AND no active operation run
AND cooldown elapsed
AND operation eligible
```

Only then may the deterministic policy authorize.

---

# 34. Intelligence Tiers Remain Advisory

Preserve Phase 3:

```text
FAST
    routine synthesis

REASONING
    anomaly diagnosis

CRITICAL
    high-impact uncertainty
```

All three may:

```text
analyze
recommend
request escalation
```

None may:

```text
approve policy
modify policy
issue automation grant
execute operation
```

---

# 35. Human Approval Routing

For operations automation cannot perform, Phase 5 should route the incident toward the appropriate human.

Use existing capability/risk metadata.

Conceptually:

```text
Incident
    │
Recommended operation
    │
    ▼
required authority
    │
    ├── Moderator
    ├── Admin
    └── Root
```

The human still performs the operation through the normal operation lifecycle.

---

# 36. Approval Is Not Execution

Even within incidents:

```text
human acknowledges recommendation
```

must not itself mutate product state.

If a human chooses to execute:

```text
Open Control
    ↓
preview
    ↓
authorization
    ↓
intent where required
    ↓
execute
```

Preserve Phase 4.

---

# 37. Automation Attempt Limits

Every auto-execute policy must define bounded attempts.

For example:

```text
max attempts per incident

max attempts per hour

cooldown

maximum consecutive failures
```

No infinite recovery loop.

---

# 38. Automation Circuit Breaker

If automated recovery repeatedly fails:

```text
STOP AUTOMATION
```

and escalate.

Possible triggers include:

```text
operation failed_after_effect

verification_failed

reconciliation_required

same policy fails N times

health worsens after action

new critical anomaly appears

dependency becomes unavailable
```

Do not keep trying because a model keeps recommending the same action.

---

# 39. Open Outcome Means Human Escalation

An automated operation landing in:

```text
failed_after_effect

verification_failed

reconciliation_required
```

must stop that policy's automatic action loop.

Create/update incident evidence and route to human review.

Automation must never autonomously mark its own uncertainty resolved unless a bounded deterministic reconciliation can prove the outcome.

---

# 40. Automated Verification

Every automated mutation must use the operation's existing verifier.

No verifier:

```text
no automation
```

unless the operation is truly self-evident and its risk contract permits it.

Do not infer success from HTTP 200.

---

# 41. Recovery

For every auto-eligible policy define:

```text
What does success look like?

What restores the prior state?

Is rerun safe?

When must a human intervene?

What system health should be watched afterwards?

How long is the monitoring window?
```

---

# 42. Post-Action Monitoring

A successful automated operation should not instantly close the incident.

Enter a recovery/monitoring state.

Example:

```text
operation verified
      ↓
incident recovering
      ↓
observe target + dependencies
      ↓
healthy for required window
      ↓
incident resolved
```

This prevents:

```text
restart worked for six seconds
→ incident closed
→ failure returns
```

---

# 43. Incident Closure

Incident resolution and closure should be separate where useful.

Possible distinction:

```text
RESOLVED
The failure condition no longer exists.


CLOSED
The operational record has been reviewed/finalized.
```

Do not require human bureaucracy for trivial auto-resolved incidents if that creates useless queues.

But serious incidents should retain explicit closure/postmortem state.

---

# 44. Incident Summary

When an incident resolves, create a durable summary containing:

```text
what happened

affected systems

duration

deterministic evidence

AI hypotheses used

recommendations

human actions

automation actions

verification

recovery

remaining uncertainty
```

AI may draft the narrative.

The factual timeline comes from durable evidence.

---

# 45. Postmortem Intelligence

For significant incidents, Reasoning/Critical intelligence may synthesize a postmortem.

It must distinguish:

```text
FACT

DERIVED RELATIONSHIP

HYPOTHESIS

UNKNOWN
```

Never allow the model to rewrite the incident timeline.

---

# 46. Emergency Control Integration

Existing global emergency operations remain human-controlled.

Do not automate:

```text
full lockdown

writes disabled

session mass revoke

user erase
```

unless current risk policy explicitly permits it.

It currently should not.

Keep those human-only.

---

# 47. Subsystem Emergency Controls

Phase 5 should inventory existing operations that can function as containment.

Examples may include:

```text
scheduler pause

support-service disable

existing feature/runtime switches

provider disable if safely implemented
```

Do not create decorative emergency controls.

Every emergency control must affect the runtime it claims to affect.

---

# 48. Verse Platform-Envelope Containment

Phase 4 deliberately did not invent Verse-wide quarantine because:

```text
verses.visibility
verses.status
```

are owner-controlled and there was no proper platform-side state.

Phase 5 is the appropriate place to design this if it can be done safely.

This is a required architecture investigation.

---

# 49. Verse Containment Principle

A platform containment action must affect:

```text
Rora's relationship to the Verse
```

not:

```text
the owner's internal Verse state
```

Do not mutate owner-owned:

```text
visibility
config
content
membership
resources
service bindings
```

to implement containment.

---

# 50. Platform-Side Verse Containment State

Investigate a dedicated platform-owned state such as conceptually:

```text
normal

restricted

quarantined
```

Exact vocabulary must be derived from actual needs.

The state should be owned by Rora's platform envelope.

Not the Verse owner.

---

# 51. Containment Enforcement

Before claiming Verse containment exists, map every relevant platform read/entry path.

A containment state is only legitimate if Rora can prove it affects the surfaces it claims to affect.

Potential paths include:

```text
Verse discovery

direct Verse entry

runtime rendering

external routing

recommendation/discovery

service exposure

resource exposure where platform-owned

Realtime entry where applicable
```

Do not implement a quarantine row that half the platform ignores.

That would recreate Phase 1 false authority at a larger blast radius.

---

# 52. Containment Must Not Open the Moat

Platform containment may:

```text
hide
disconnect
restrict
route away
suspend platform exposure
```

It may not:

```text
read owner configuration

change owner configuration

read private content

edit resources

take ownership
```

No owner grant is required to contain the platform envelope.

No containment state creates a Verse-internal grant.

---

# 53. Containment Authority

Containment should be human-controlled unless a narrowly safe automated case is proven.

Evaluate required tier and risk carefully.

Whole-Verse quarantine likely deserves stronger human authority than ordinary moderation.

Do not make it automatically executable merely because an anomaly exists.

---

# 54. Containment Recovery

Every containment action must have an explicit restoration operation.

Do not create:

```text
quarantine
```

without:

```text
restore
```

Both must be audited and verified.

---

# 55. Security Incident Integration

Use existing security evidence where available:

```text
privileged login failures

rate-limit events

authorization denials

session events

moderation/security events

unexpected service behavior
```

Do not invent a pretend intrusion-detection system.

Phase 5 should make existing security evidence incident-capable.

---

# 56. Automatic Defensive Authority

Do not auto-ban users, erase accounts, revoke mass sessions, or trigger lockdown merely because intelligence calls something suspicious.

Only operations that pass the same automation eligibility system may execute automatically.

Security incidents may automatically:

```text
raise incident severity

request Critical analysis

notify/route to Root

increase observation frequency where safe
```

without automatically performing destructive controls.

---

# 57. Dynamic Observation During Incidents

An active incident may justify temporarily tighter observation cadence.

Implement carefully.

Example:

```text
normal:
Postgres every 5 minutes


incident:
Postgres every 30 seconds
for 15 minutes
```

Bound:

```text
duration

minimum interval

collector cost

provider limits
```

Do not let AI invent arbitrary polling rates.

---

# 58. Dynamic Intelligence During Incidents

Likewise, active incidents may justify stronger or more frequent analysis.

Preserve:

```text
call caps

evidence dedupe

cooldowns

maximum escalation depth
```

A critical incident does not authorize unlimited expensive model loops.

---

# 59. Intelligence Spend Visibility

Admin should be able to inspect:

```text
analysis tier

provider/model provenance

calls

usage where available

incident association

why escalation occurred
```

Do not invent dollar values unless provider pricing can be calculated reliably.

---

# 60. Incident Assignment

Allow incidents to identify responsible human authority where useful.

Examples:

```text
unassigned

moderator attention

admin attention

root attention
```

Do not force a named individual if Rora's operator model does not require it.

Tier-level routing may be sufficient.

---

# 61. Human Override of Automation

Authorized humans must be able to:

```text
disable an automation policy

suspend automatic execution

dismiss an automation recommendation

take manual control of an incident
```

Disabling automation must not delete its history.

---

# 62. Global Automation Pause

Provide an explicit Control-Plane mechanism to stop autonomous mutations globally.

This is different from stopping observation.

Desired separation:

```text
Observer        continues
Analysis        continues
Recommendations continue

Automation      PAUSED
```

This is important during unexpected behavior.

---

# 63. Automation Pause Must Be Durable

Do not use process-local state.

A restart must not silently re-arm automation.

The pause state must survive deploy/restart until legitimately changed.

---

# 64. Automation Defaults After Restart

A process restart must restore automation posture from durable policy/state.

Do not default to:

```text
automation enabled
```

when state cannot be loaded.

Failure to establish policy state must fail closed:

```text
NO AUTOMATED MUTATION
```

---

# 65. Policy Expiry

Policies may optionally support bounded activation windows.

For example:

```text
enable auto recovery for 24 hours
```

Expiry should be clock-derived where appropriate rather than depending on a sweeper.

Do not create stale `active=true` truth.

---

# 66. Policy Scope

Policies must be explicit about scope.

Examples:

```text
system:worker.embed

worker:specific-worker

job:bounded-class

platform
```

Avoid broad:

```text
all
```

unless absolutely necessary.

A policy for one worker must not authorize another worker.

---

# 67. Policy Conditions Must Use Fresh Evidence

Automation must not act on stale observations.

Define evidence freshness requirements.

If required evidence is:

```text
stale
unknown
never_observed
```

then default:

```text
NO AUTO ACTION
```

unless the specific policy explicitly defines a safe stale-state response.

---

# 68. Dependency Safety

Before executing automatically, evaluate operation dependencies.

Example:

```text
retry embed jobs
```

should not run merely because jobs are failed if:

```text
Postgres unavailable
worker unavailable
required provider unavailable
```

where those dependencies make retry pointless or harmful.

Use the registered dependency graph.

---

# 69. Concurrency Safety

Do not allow duplicate automatic operations against the same scope simultaneously.

Use durable locking/idempotency appropriate to the operation.

Automation service restarts must not double-execute an already-started action.

---

# 70. Automation Fingerprinting

Each autonomous decision should have a stable fingerprint derived from:

```text
policy
operation
scope
incident/evidence
condition state
```

Use it to prevent repeated execution for unchanged evidence.

Do not use AI prose.

---

# 71. Cooldown

After an auto action, prevent immediate repeated execution.

Cooldown should be:

```text
policy-specific
durable
visible
```

A service restart must not erase cooldown state.

---

# 72. Preview Still Applies

Automation should still generate the operation's normal preview where supported.

The preview becomes part of durable automation evidence.

Do not skip preview simply because no human is looking at it.

---

# 73. Automation Audit

Automated operations require durable evidence equivalent in seriousness to human operations.

The evidence should identify:

```text
automation identity

policy id

policy version

incident

evidence

operation

scope

preview

condition evaluation

run

verification

result
```

Do not attribute an automated action to Root.

---

# 74. Human and Automation Attribution

An incident may contain:

```text
Observer recommended

Root approved another action

Automation executed a safe retry

Admin reconciled an uncertain run
```

These must remain distinct actors.

Do not flatten them into:

```text
Admin did things.
```

---

# 75. Admin Incident Surface

Add a first-class Incident area to Admin.

At minimum support:

```text
active incidents

severity

affected systems

current state

timeline

evidence

analyses

recommendations

operations performed

automation decisions

recovery state

assignment/routing
```

---

# 76. Incident Detail

An operator should be able to answer from one screen:

```text
What is broken?

When did it begin?

Who/what detected it?

What evidence exists?

What does Rora think happened?

What is uncertain?

What has been recommended?

What has already been attempted?

Did Automation act?

Did a human act?

What was verified?

What still requires attention?
```

---

# 77. Automation Policies Surface

Provide a dedicated policy surface.

Show:

```text
operation

scope

mode

enabled

conditions

cooldown

attempt limit

last evaluation

last action

recent failures

required evidence

recovery

who enabled it
```

Do not hide automation inside ordinary settings.

---

# 78. Policy Simulation / Preview

Before enabling an `AUTO_EXECUTE` policy, support a simulation/preview against current evidence.

Show:

```text
Would this policy fire now?

Why?

Which conditions pass?

Which fail?

What operation would be attempted?

What risk/recovery applies?
```

Simulation must not execute.

---

# 79. Policy Activation UX

Enabling automatic mutation should make blast radius unmistakable.

Use risk-consistent confirmation.

Do not use a casual toggle that looks like:

```text
Dark mode: on
Auto-restart production: on
```

Civilization can aim slightly higher.

---

# 80. Global Automation Status

Admin should show clearly:

```text
AUTOMATION

disabled
enabled
paused
degraded
policy-store unavailable
```

Unknown must not render as enabled.

---

# 81. Observer vs Automation Status

Show separately:

```text
Observer:
online

Intelligence:
fast/reasoning configured...

Automation:
paused
```

A healthy observer does not imply active automation.

---

# 82. Emergency Surface Evolution

The Emergency surface should eventually show:

```text
global emergency state

subsystem containment states

active incidents

automation posture

critical recommendations

recovery actions
```

Do not mix owner support access into Emergency.

---

# 83. Operations During Incident

The existing Operations surface should understand incident context.

Opening an operation from an incident should carry:

```text
incident id

anomaly ids

recommendation id

analysis id

evidence refs
```

into evidence correlation.

Still no authorization comes from those values.

---

# 84. Human Reconciliation Integration

Phase 4's reconciliation system should integrate into incidents.

An incident cannot be considered operationally resolved if a relevant operation remains:

```text
effect_possible
reconciliation_required
verification_failed
```

unless an authorized human explicitly accepts the remaining uncertainty under a defined closure rule.

Do not silently ignore open runs.

---

# 85. Historical Open Runs

The four historical April runs remain evidence debt.

Phase 5 may associate them with a historical operational-debt view.

Do not invent outcomes.

They may remain open after Admin evolution is complete.

That is better than fabricated certainty.

---

# 86. Remaining Phase 4 Operations

Two operations remain outside the engine:

```text
platform.users.restrict

platform.fulfillment.confirmation_blast
```

Revalidate them.

Do not make their migration a prerequisite for Phase 5 unless needed.

If their blockers can now be safely resolved, migrate them.

If not:

retain explicit blockers.

---

# 87. Support Access Remains Human-Only

Do not modify:

```text
verse support grant creation

verse support approval

verse support reads
```

to support Automation.

Phase 5 automation must not touch Verse-internal support architecture.

---

# 88. Support Event Retention

Phase 4 identified unbounded support-access events.

Evaluate retention during final control-plane closure.

Because these represent owner-visible access history, deleting them casually may violate trust/audit expectations.

Choose and document an intentional posture:

```text
retain indefinitely

long fixed retention

archive
```

Do not add a short generic observer-style TTL without reasoning.

---

# 89. Verse Platform Containment Testing

If Verse containment is implemented, test exhaustively.

At minimum:

```text
normal Verse
    → ordinary behavior


contained Verse
    → every claimed platform surface refuses/hides appropriately


owner
    → cannot bypass containment merely by owning Verse


Root
    → can restore through proper operation


contained Verse internals
    → unchanged


support grant
    → does not bypass containment unless explicitly designed


observer
    → may observe containment


automation
    → no containment authority unless explicitly policy-eligible
```

---

# 90. False Authority Is Still Forbidden

This remains the oldest and most important rule.

Do not render:

```text
Pause
Quarantine
Restart
Recover
Disable
```

unless the action actually affects runtime in the claimed way.

Phase 5's sophistication makes false authority **more dangerous**, not less.

---

# 91. No Generic Infrastructure Shell

Even now, do not add:

```text
shell terminal

arbitrary SQL

arbitrary HTTP

arbitrary Docker command

generic process killer
```

to Admin.

The platform control plane remains capability-driven.

---

# 92. Database / Schema Work

Phase 5 will likely need durable concepts such as:

```text
platform_incidents

platform_incident_events

automation_policies

automation_policy_conditions

automation_policy_decisions

automation_runtime_state

automation_attempts / linkage
```

Exact schema is not predetermined.

Inspect existing observer/anomaly/run structures first.

Avoid duplicating evidence.

---

# 93. Database Constraints

Encode critical invariants in the database where reasonable.

Examples:

```text
automation actor run shape

valid incident states

valid policy modes

policy operation must be bounded through service validation

policy status shape

append-only incident events

actor attribution
```

Do not rely only on UI behavior.

---

# 94. Least Privilege

New incident/automation relations must receive explicit:

```text
RLS

grants

write ownership

read ownership
```

Do not expose control-plane incident or automation internals directly to anon/authenticated product clients unless a narrow user-facing requirement exists.

---

# 95. Admin Browser Is Not Authority

Continue:

```text
browser UX
    ↓
backend
    ↓
actor
capability
scope
policy
operation
```

Never make policy evaluation client-side.

---

# 96. Deployment Separation

Do not derail this phase into unrelated infrastructure/networking work.

Known launch/deployment YELLOW items remain a separate closure track:

```text
observer service activation

model mappings

Redis/network reachability

shared-session probing

IPv6 allowlist

deploy SHA

self-hosted Supabase/network cutover
```

Phase 5 may represent their status.

Do not solve the whole networking stack unless required for the Admin architecture itself.

---

# 97. Intelligence Unavailable Must Not Break Automation Safety

If intelligence is unavailable:

```text
observation continues

incident detection continues

deterministic policy continues
```

But policies that explicitly require analysis evidence must:

```text
NOT FIRE
```

Do not silently remove the condition.

---

# 98. Automation Service Unavailable

If the automation executor is unavailable:

```text
Observer continues

Incidents continue

Recommendations continue

Human operations continue
```

The failure should itself become observable.

---

# 99. Automation Policy Store Unavailable

Fail closed:

```text
NO AUTOMATED MUTATIONS
```

Human operations remain available through their own authority.

---

# 100. Incident Store Unavailable

Do not permit an automated mutation whose required incident/evidence record cannot be durably established.

For auto actions, evidence must precede effect similarly to prior critical evidence rules.

---

# 101. Autonomous Action Safety Invariant

Before an automatic operation begins, all must be true:

```text
automation globally enabled

policy enabled

policy not expired

operation registered

operation engine-backed

automationEligibleEver

automation actor allowed

scope allowed

owner grant NOT required

fresh required evidence

all deterministic conditions satisfied

cooldown elapsed

attempt limit not reached

no conflicting active run

required dependencies sufficiently healthy

preview produced

durable policy decision recorded

durable run actor shape valid
```

One false:

```text
NO ACTION
```

---

# 102. Autonomous Action Outcome Invariant

After action:

```text
operation executed
    ↓
verification
    │
    ├── verified
    │       ↓
    │   monitor recovery
    │
    └── not verified / uncertain
            ↓
        stop automation
            ↓
        escalate incident
            ↓
        human review
```

---

# 103. Tests — Automation Actor

Prove:

```text
automation actor cannot carry human tier

automation actor cannot carry owner grant

observer credential cannot authenticate automation

automation credential cannot become observer/root

automation cannot issue execution intent

automation cannot perform sensitive mutation+

automation cannot perform Verse-internal operation
```

---

# 104. Tests — Policy Store

Prove:

```text
no policy → deny

disabled → deny

expired → deny

wrong operation → deny

wrong scope → deny

unknown condition → deny

stale evidence → deny

attempt ceiling → deny

cooldown → deny

policy unavailable → deny

eligible policy + all conditions → allow
```

---

# 105. Tests — Intelligence Separation

Prove:

```text
critical model recommendation alone → no execution

100% model confidence → no execution

approved recommendation alone → no execution

model-selected unregistered operation → refused

model cannot create/enable policy

model cannot modify policy condition
```

---

# 106. Tests — Automated Execution

Prove complete:

```text
incident/evidence
    ↓
policy
    ↓
automation actor
    ↓
operation engine
    ↓
durable run
    ↓
verification
    ↓
incident timeline
```

Also test restart/idempotency so the same evidence cannot double-execute.

---

# 107. Tests — Circuit Breaker

Test:

```text
repeated operation failure

verification failure

reconciliation-required outcome

worsened health

attempt ceiling

policy pause
```

all stop automatic repeat.

---

# 108. Tests — Incident Lifecycle

Test:

```text
automatic declaration

manual declaration

dedupe

severity

timeline

containment

recovery

monitoring

resolution

closure
```

as supported by the chosen model.

---

# 109. Tests — Human Routing

Prove:

```text
recommendation requiring Mod
    → correct route

Admin
    → correct route

Root
    → correct route

insufficient tier
    → cannot execute
```

Incident context must not modify authority.

---

# 110. Tests — Verse Moat

Retain the entire existing authority workload.

Additionally prove:

```text
automation actor × every verse-internal capability
    → denied

automation policy × verse-internal
    → denied

incident × verse-internal
    → denied

critical severity × verse-internal
    → denied

Root + incident + no owner grant
    → denied

Verse containment
    → does not modify owner internals
```

---

# 111. Tests — Observer

Retain:

```text
observerReadOnlyProof() == []
```

over the final operation registry.

The observer never gains mutation merely because Automation now exists.

---

# 112. Tests — Emergency

Retain all Phase 1 emergency semantics.

Test coexistence with:

```text
incidents

automation global pause

subsystem containment

Root recovery
```

Automation must not obstruct Root recovery.

---

# 113. Full Prior-Phase Regression

Run:

```text
Phase 1 suite

Phase 2 suite

Phase 3 suite

Phase 4 suite

privilege contracts

control-plane contracts

Command Panel Phase 6

Verse authority parity

Admin build

main frontend build where touched
```

No prior safety guarantee may weaken silently.

---

# 114. Live Verification

Production verification should remain conservative.

Permitted:

```text
read-only incident derivation

policy simulation

policy constraint oracles in rollback transactions

actor-shape constraints

incident state transitions in rollback fixture

non-production automated operation demonstration

Admin read paths

global automation disabled-state verification
```

Do not cause a real outage or production mutation merely to prove automation exists.

---

# 115. Phase 5 Control-Plane Closure Audit

Because this is the final planned Admin evolution phase, perform a closing audit against the original vision.

For every registered Rora system answer:

```text
Observable?

Diagnosable?

Human-operable?

Automation-eligible?

Emergency-containable?

Recovery path?

Admin surface?

Remaining external/manual operation?
```

Do not pretend all systems need all seven.

But make remaining gaps explicit.

---

# 116. Final Authority Map

Produce a final map showing:

```text
Moderator

Administrator

Root

Observer

Automation

Verse Owner

Verse Owner Delegate
```

and what each may do.

This should become the clearest single statement of Rora's authority architecture.

---

# 117. Final Autonomous Authority Map

For every operation classify:

```text
NEVER AUTOMATABLE

RECOMMEND ONLY

HUMAN REQUIRED

POLICY-ELIGIBLE

AUTO POLICY ENABLED
```

No implicit state.

---

# 118. Final Emergency Map

Map:

```text
global emergency controls

subsystem controls

Verse platform containment

automation pause

incident escalation

recovery operations
```

and identify remaining missing capabilities.

---

# 119. Final Admin Vision Assessment

Assess whether Admin now fulfills the intended concept:

> An operation affecting Rora that does not reasonably belong in normal user UX should have a safe operational path in Admin, unless there is a documented architectural reason it must remain external.

Explicitly list exceptions.

---

# 120. Required Implementation Report

Write:

```text
/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/admin-panel/
phase-05-incidents-automation-emergency-control-report.md
```

The report must be completely self-contained.

Include at minimum:

```text
Executive Summary

Phase 1–4 Baseline Consumed

Phase 5 Recon

Architecture Decisions

Incident Model

Incident Lifecycle

Incident Severity

Incident Correlation

Incident Timeline

Automation Actor

Automation Authentication

Automation Policy Model

Policy Condition Vocabulary

Policy Modes

Policy Activation

Automation Eligibility

Initial Candidate Evaluation

Automated Execution Architecture

Deterministic Safety Gates

Intelligence Separation

Fast / Reasoning / Critical Roles

Human Approval Routing

Policy Decision Evidence

Automation Run Attribution

Circuit Breakers

Attempt Limits / Cooldowns

Post-Action Verification

Recovery Monitoring

Reconciliation Integration

Incident Resolution / Closure

Postmortem Architecture

Global Automation Pause

Emergency Control Integration

Verse Platform Containment Design

Verse Platform Containment Implementation
(or explicit evidence-backed reason not implemented)

Security Incident Integration

Admin Incident UX

Admin Automation UX

Admin Emergency UX

API Changes

Schema / Migrations

Security Considerations

Service-Role Boundary

Observer Boundary

Automation Boundary

Verse Moat Boundary

Support Drawbridge Regression

Phase 1 Regression

Phase 2 Regression

Phase 3 Regression

Phase 4 Regression

Live Verification

Control-Plane Closure Audit

Final Authority Map

Final Automation Eligibility Map

Final Emergency Map

Remaining Gaps

Deployment-YELLOW Items Kept Separate

Acceptance Matrix

Phase 5 Verdict

Final Admin Control-Plane Verdict

Evidence Index
```

---

# 121. Required Metrics

Report measured values for:

```text
registered systems

registered capabilities

registered operations

engine-backed operations

operations by risk

operations by automation classification

automation policies

enabled policies

auto-execute policies

automation attempts

automated successes

automated failures

circuit-breaker trips

active incidents

resolved incidents

incidents by severity

human actions linked to incidents

automation actions linked to incidents

reconciliation-required runs

Verse containment states

observer mutation violations

automation authority violations

Verse moat violations

recommendation-execution violations

AI calls by logical tier where exercised
```

Use:

```text
NOT MEASURED
N/A
```

rather than fake zeroes.

---

# 122. Acceptance Criteria

Phase 5 is GREEN only if all applicable criteria hold.

## Incident system

Incidents are durable, evidence-backed and distinct from anomalies.

## Automation actor

Automation has a separate non-human identity and cannot become human/observer/owner delegate.

## Policy first

No autonomous operation can execute without an explicit valid policy.

## Default deny

Missing/invalid/unavailable policy means no mutation.

## Closed condition vocabulary

No arbitrary code/SQL/shell policy language exists.

## Intelligence separation

No model tier can authorize an operation.

## Recommendation separation

Recommendations still grant nothing.

## Automation eligibility

Only operations explicitly eligible by risk/capability/recovery may be automated.

## Owner boundary

Owner-granted Verse operations cannot be automated.

## Sensitive operations

Sensitive mutation/high-blast/security-critical remain non-automatable.

## Operation engine

Automated actions use the same operation engine as human actions.

## Evidence

Policy decisions and automated effects are durably attributable.

## Verification

Automatic actions require meaningful verification.

## Circuit breaker

Repeated or uncertain outcomes stop automatic action.

## Recovery

Automated success enters monitored recovery before incident resolution.

## Human escalation

Unsafe or uncertain situations route to the appropriate human tier.

## Observer

Observer remains read-only.

## Verse moat

No incident, severity, Root tier or automation policy creates Verse-internal authority.

## Emergency

Existing global emergency semantics remain intact.

## Containment

Any new subsystem/Verse containment control is truthful and reversible.

## Prior phases

Phases 1–4 remain GREEN architecturally.

## No god mode

No arbitrary SQL/shell/CRUD/provider executor exists.

---

# 123. Phase Verdict

Use:

```text
GREEN
YELLOW
RED
```

Distinguish:

```text
implementation verdict

deployment/launch posture
```

as previous phases did.

Phase 5 may be implementation-GREEN even while separate deployment/networking prerequisites remain YELLOW.

Do not conflate those tracks.

---

# 124. Final Admin Control-Plane Verdict

This report should contain a separate final verdict for the full Admin evolution.

Evaluate the system against:

```text
Authority

Truth

Coverage

Observability

Human Operations

Verse Sovereignty

Support Access

Automation

Incident Management

Emergency Control

Recovery

Auditability

Infrastructure Awareness

Security

Maintainability
```

Use evidence.

Do not manufacture a perfect score.

---

# 125. Non-Goals

Do not solve unrelated infrastructure migration work.

Do not perform:

```text
Supabase self-host cutover

database dump

Storage import

WSL networking redesign

TLS/domain routing

Redis deployment repair

local model installation
```

unless a narrow part is required to prove the Admin architecture.

Those belong to the separate infrastructure/cutover track.

---

# 126. Final Stop Condition

When:

```text
/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/reports/admin-panel/
phase-05-incidents-automation-emergency-control-report.md
```

is complete and all Phase 5 verification has finished:

**STOP.**

Do not continue adding authority because more authority is technically possible.

The Admin evolution program is complete at that point.

The next work is:

```text
review final control-plane report
close accepted deployment prerequisites
perform final database migration
finish self-hosted infrastructure
verify Rora
cut over production
```

---

# 127. Target Final Architecture

```text
                              RORA

                                │
                                ▼
                       ADMIN CONTROL PLANE
                                │
         ┌──────────────────────┼───────────────────────┐
         │                      │                       │
         ▼                      ▼                       ▼
      OBSERVER              HUMAN AUTHORITY         AUTOMATION
         │                 mod / admin / root           │
         │                      │                       │
   deterministic                │                automation policy
    telemetry                   │                       │
         │                      │                deterministic gate
         ▼                      │                       │
      ANOMALIES                 │                       │
         │                      │                       │
         ▼                      │                       │
     INCIDENTS ◄────────────────┼───────────────────────┤
         │                      │                       │
         ▼                      │                       │
    INTELLIGENCE                │                       │
 fast / reasoning / critical    │                       │
         │                      │                       │
         ▼                      │                       │
   RECOMMENDATIONS              │                       │
         │                      │                       │
         └─────────────┐        │        ┌──────────────┘
                       ▼        ▼        ▼
                         OPERATION ENGINE
                                │
                       scope / capability
                                │
                              risk
                                │
                             preview
                                │
                          authorization
                                │
                          durable evidence
                                │
                           domain adapter
                                │
                              verify
                                │
                            reconcile
                                │
                             recover
                                │
                                ▼
                             RORA


VERSE AUTHORITY

Rora platform
      │
      ▼
Verse platform envelope
      │
      ├──── containment / safety
      │
     MOAT
      │
      ├──── no owner grant ─────────► DENIED
      │
      ▼
Verse owner grant
      │
      ▼
human Verse owner delegate
      │
      ▼
explicit read capability


AUTOMATION

Observer / AI
      │
      ▼
recommendation
      │
      X    no authority
      │
      ▼
Automation Policy
      │
 deterministic permission
      │
      ▼
Automation Actor
      │
      ▼
eligible bounded operation


HIGH-RISK ACTION

AI recommendation
      │
      ▼
human operator
      │
      ▼
normal authorization / intent
      │
      ▼
Operation Engine
```

The final system should feel intelligent without confusing intelligence with power.

It should be capable of acting without a human only when humans have **previously defined the exact class of action, scope, evidence, conditions, limits and recovery behavior under which acting is acceptable**.

Anything outside those boundaries goes upward to a person.

That is the line between an autonomous control plane and software freelancing with production.