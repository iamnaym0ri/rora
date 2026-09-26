Rora Phase 8A — admin moderation integration
Executor: Opus. Date: September 26, 2026 (America/Chicago).
Continue Phase 8A. This is a focused addition to the existing integration/deployment brief, not a replacement phase.
Owner direction
The owner has clarified the operating model: automation handles content according to the approved policy; moderators handle the required human reviews in the existing admin panel; safety reports and their internal processing must also be reachable there. Do not leave routine operations dependent on a developer running scripts.
Verify the current implementation first. Integrate missing connections and necessary panel controls using existing services, queues, role gates and case records. Routine integration fixes are authorized. Do not build a new moderation platform or a new classification engine.
Reuse-first clarification: the owner knows these pieces already exist. This assignment is to trace and complete their connection, not recreate them. For each proposed edit, identify the existing component/service and the demonstrated gap. If the complete path already works, verify it and leave it alone. Do not add a duplicate queue, case store, policy engine or admin screen because an earlier report failed to describe the existing one.
Keep RORA_PUBLICATION_GATE=enforce. The enforcement/manual-review fallback was already authorized. An environment variable being owner-controlled is not, by itself, a reason to ask the owner to decide this again.
1. Establish current state before edits
Read applicable instructions, the current Phase 8A report, Phase 7.5 report and subsequent closures, moderation policy/configuration, admin route/action definitions, child-safety runbook and relevant migrations. Inspect current source and deployed revision rather than assuming the last reported 2cc3b47b is still the tip or still awaits deployment.
The latest report says the Track A/mobile reconciliation and seven production migrations are complete; the backup was restored and migrations rehearsed before production application. Preserve that work. Do not rerun migrations blindly or disturb the seven preserved dirty files.
Trace actual producers and consumers: content submission → required checks → persisted disposition → queue query → admin screen → authorized decision → public read/media access. Trace user safety reports through their report endpoint, queue, case creation, assignment, escalation and closure.
Produce a compact implementation map listing each content/report type, exact admin route, backing API/service, relevant role and missing connection. Continue directly into small fixes. Only bring back a concrete scope decision if the work actually requires a new provider, major subsystem or policy change.
2. Make the moderation flow complete
Preserve the distinctions between these outcomes:
- Pass: all checks required by the applicable policy completed successfully; content can publish unless another restriction applies.
- Hold: a check flags uncertainty, cannot run, or requires human review; content stays unavailable to ordinary readers while the author sees an accurate status and moderators receive an actionable item.
- Reject/remove/quarantine: only an existing authorized policy or moderator action selects this outcome. Preserve its audit trail and evidence/retention rules.
Do not interpret “automation did not remove it” as proof that content passed. Conversely, do not invent mandatory manual approval for every clean text post if the approved policy allows automatic passage.
The approved Phase 7.5 text terms route to review; autoRemovePatterns was intentionally left empty. Preserve that decision. Do not silently turn keyword matches into automatic deletion to make the system appear more automated.
Confirm the approved rules are actually loaded in the production configuration. Reuse the existing image-screening worker and connect it if the required authorized credentials are available. If credentials are missing, identify the exact setup needed and retain the manual fallback. No automated video/audio scanner was previously reported: those required reviews must work in the panel rather than be described as automatically screened.
Held items must be discoverable through the real admin queue query, with content type, hold/report reason, processing status, assignee, age and relevant history. Verify the screen does not exclude pending_review or require a separate user report to show an automatically held post. Reuse existing filters and actions; add only the missing controls or states.
Connect the applicable approve/reject/quarantine/escalate actions to existing server authority. A decision must update every relevant read path and media-access state, including curated/Verse content where applicable. Record actor, reason and time. Late scan results, duplicated jobs or simultaneous reviewers must not undo a newer human decision, lift a safety hold or republish removed content.
Keep author warnings, enforced classifications, moderation dispositions and age eligibility distinct. Approval for publication must not make restricted content visible to a minor.
3. Finish child-safety handling inside the panel
The earlier report proves case storage, existing database functions, scripts/childSafetyCase.mjs and a runbook. It does not establish a complete admin-panel workflow. Inspect the current implementation; add the missing authenticated API and panel integration if it remains script-only.
Reuse the existing report and case identity. Support, where allowed by current policy and role:
- Finding a safety report and opening/creating its linked case without duplicates.
- Assignment, triage, internal escalation and resolution with a reason.
- Authorized access to the minimum necessary context and existing audit history.
- Restricted evidence-preservation actions through the existing service/function.
- Recording an actual external-report reference and timestamp when the responsible operator has made that report through the established process.
Preserve the distinction between an internal case and a report to an external authority. Clicking “escalate” or resolving a case must not imply that an external report was submitted. Do not add automatic external submissions or send messages as part of this work.
Use the current root > admin > mod hierarchy and action tiers. Ordinary moderators can perform their permitted triage and escalate to the authorized safety operator; sensitive actions remain restricted where the existing policy requires admin/root authority. Do not expose privileged database credentials to the browser or weaken role checks to make a button work.
Preserve the minimized case schema, evidence holds, retention and deletion semantics. Do not add raw sensitive material to case notes, logs, exports, screenshots or notification payloads. Prefer existing protected references and access controls.
The owner has assigned human review to moderators as a function. This does not name a particular child-safety contact. Verify existing staff access and identify any remaining contact/assignment requirement accurately; do not invent an appointment or label the entire software workflow absent merely because that owner detail remains open.
4. Prove the actual operator journey
Use designated test accounts and harmless synthetic test content. Never upload abusive child material or file a real external report for testing. Retain the existing Phase 8A production authorization and scoped test boundaries; no new staging deployment is required.
Demonstrate through the actual admin panel:
1. A text-rule hold appears without needing a separate user report; authorized review changes visibility correctly.
2. An image requiring review reaches the queue. If real screening is connected, show the worker result reaching the correct subject. If unavailable, show the truthful hold instead of calling it a pass.
3. An unsupported media review is accessible and actionable through the panel.
4. A synthetic safety report reaches the correct queue/case, can be assigned and escalated, and can be resolved under the permitted role. Exercise restricted actions with appropriate test authority; prove ordinary-user and insufficient-role denial.
5. Approval preserves adult/minor access restrictions, and duplicate/late decisions cannot reverse a newer removal or protected hold.
Exercise fault/race cases locally against the real services or narrowly scoped test records; do not disable a shared production provider or run destructive fixture/reset scripts against production. Do not treat HTTP success alone as proof that a moderator can find and operate the item.
Once source/configuration is verified, complete the already-authorized deployment when Git access permits, confirm the deployed revision, and perform the bounded live journeys. If deployment already occurred, apply this as a targeted follow-up. Keep unrelated Phase 8A work moving.
Patch defects as they arise and rerun affected checks until the workflow is sound. Refresh legal source bindings after the final source change and rebuild affected web/mobile outputs. If shared mobile assets changed, update the APK/AAB source SHA and hash receipts rather than handing over stale artifacts.
5. Completion receipt
Update the Phase 8A report and the existing deferred register with:
- Exact admin routes and role requirements for routine moderation and safety handling.
- Effective gate mode, loaded policy and per-format automation/manual coverage.
- Source/deployed SHAs, verification evidence and any updated artifact receipts.
- Provider configuration still requiring owner access, if any.
- Any named-contact/staff-access action still outstanding, separated from completed software.
Finish when moderators can actually process the required reviews in the panel and authorized safety operators can handle the case workflow there, with no hidden command-line dependency for normal operations. Be explicit about which automation is connected; do not claim an image classifier detects child abuse or covers video/audio.
Inspect, connect what is missing, verify the real panel journey, then continue closing Phase 8A.