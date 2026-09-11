Rora MVP legal refinement and launch closure brief

Prepared 7 September 2026 for the same repository agent that completed the legal research, implementation and subsequent policy review.

1. Finish the existing work

Resolve the eight findings in “Rora MVP policy review — 6 September 2026”, incorporate the signup direction below, and finish the release preparation for the actual Terms, Privacy and Contact experience. Reuse your research, candidate documents, evidence maps, implementation and operating plans. This is a focused completion pass.

The goal is readable, defensible MVP documents supported by working controls and a realistic owner-run process. “Airtight” means closing identifiable gaps and accurately reporting remaining dependencies; it cannot mean guaranteed enforceability or immunity from every claim worldwide.

Implement the authorized source changes, necessary supporting fixes, meaningful tests and local preview. Preserve unrelated landing and admin work. Complete everything independent of indispensable owner input before raising the remaining specific questions. Do not repeat the previous questionnaire.

Establish the current checkout, working-tree changes and applicable AGENTS.md. Reconcile these existing materials against current source:

docs/reports/legal-completion-2026-09-06/, including its completion report, owner decisions and release prerequisites.

docs/reports/legal-update-2026-09-06/ and docs/reports/privacy-tos-recon-2026-09-06/.

The latest policy review, earlier completion brief and any subsequent implementation reports.

shared/legal/catalog.json, rora-frontend/src/pages/legal/currentLegal.js, CurrentPolicy.jsx, Contact.jsx, signup/gates and backend version validation. Resolve shortened paths from the actual repository.

The review found a release-selection gap: the app selected Terms terms:2026-03-12:0fd2e027afe65b6a and Privacy privacy:2026-09-05:067c5d437baa43d7, while fuller replacements remained candidates. Verify whether this is still true. Editing another unselected document does not close the active-policy findings. Equally, selecting a candidate does not resolve its outstanding operational prerequisites.

Use the current authoritative content generator and catalog workflow. Preserve immutable historical records and evidence provenance. Do not reapply an already-applied patch or overwrite generated files while leaving their source stale.

2. Carry forward the owner’s decisions

Topic

Direction to preserve

Operator

Personally operated from Texas, United States. Preferred public handle naym0ri; Joshua is the name supplied. No complete legal identity, incorporated entity or publishable address has been established by this brief.

Contact

rora-contact@rorasocial.com. The owner handles requests personally now; an AI assistant and support crew are future plans.

Reach

Worldwide availability is intended. Assess relevant requirements against the actual offering; do not claim worldwide compliance from Texas residence or MVP size.

Accounts

The minimum remains 16+. The latest change removes the prominent age-requirement message from account creation; it does not remove the eligibility rule or server enforcement.

Content scope

Preserve broad lawful subject matter and the long-term restricted adult-Verse direction. Retain the recorded MVP staging of sexually explicit content until its prerequisites are met; this pass does not enable it.

Deletion

Immediately hide the departing user’s content, allow explicit recovery within 30 days, then carry out permanent deletion under the verified lifecycle and narrowly justified exceptions.

Verses

Previously transferred Verses continue under their new owner. Still-owned Verses are archived and members notified. Automatic succession is future work.

Commercial position

Free today; no commercial or permanent-benefit promises were confirmed. Do not invent subscriptions, backer guarantees or promised future benefits.

These are instructions and supplied facts, not proof of deployed behavior. Distinguish owner decisions, your implementation interpretations and matters needing external verification.

3. Refine signup without weakening eligibility

Respect the neutral presentation: do not automatically restore a prominent “16+ required” banner. Retain an accessible birthday-purpose explanation and make eligibility readily findable in the linked Terms. A neutral screen and an honest eligibility policy can coexist.

Use this recommended checkbox wording, with both documents linked before account creation:

I agree to the Terms of Service and acknowledge the Privacy Policy.

Give people a real opportunity to open and read both documents. Keep the choice unchecked initially and ensure keyboard and mobile access. Do not treat a click, a forced scroll or an “I read everything” statement as proof of comprehension. Privacy acknowledgment is notice evidence, not blanket consent to every processing purpose. Preserve any separate, purpose-specific consent that the actual processing requires.

The FTC describes neutral age screening for general-audience services and explains that subsequent actual knowledge of an under-13 user changes the COPPA analysis. That is a limited US framework, not proof that a 16+ rule eliminates all parental or child-safety obligations. The FTC advises against preselected eligible ages and designs encouraging false answers. FTC COPPA guidance.

Implement and verify:

A neutral date field without an eligible default or a year list containing only eligible ages; honest validation without suggesting a replacement birthday.

Server-side checks across signup, relevant OAuth completion, direct requests and missing-birthday paths. Exercise birthday boundaries, malformed/future dates and inconsistent client/server calculations.

A proportionate correction process and resistance to simply editing a rejected birthday and retrying. Avoid new fingerprinting or routine ID collection as an assumed solution.

Minimal pre-eligibility collection. Identify any account, telemetry or provider record created before screening and provide appropriate handling for rejected registrations.

Private birthday access, restricted logging and no unnecessary inclusion in public responses, recommendation inputs or AI prompts.

A workable response to credible underage reports. A known-underage case must not automatically enter the ordinary 30-day recovery process without considering its distinct obligations.

Rora deliberately admits 16–17-year-olds. For an in-scope UK service, self-declaration and contract wording do not establish highly effective age assurance or demonstrate that all children are excluded. Complete the relevant access/risk assessment using the actual service and content; do not automatically procure identity verification. Ofcom children’s access guidance.

Additional Verse-specific issue: assess credible evidence that a particular Verse or service area targets under-13s instead of assuming the platform-wide label settles everything. This is an application to Rora of the FTC’s explanation that a portion of a service can be child-directed; it is not a finding that any existing Rora Verse is child-directed. 2025 COPPA amendments, audience analysis.

4. Close each finding explicitly

Use these new tracking labels for the review’s eight findings; retain the original F/L identifiers separately.

ID

Required refinement

Closure evidence

LR-01 — Deletion

Align Privacy, Terms, Contact and settings with in-app deletion, recovery, hiding, purge and Verse continuity.

Trace SettingsDangerZone.jsx and backend-logic/roraArch/contracts/accountDeletion.js through actual stores and worker execution; distinguish local proof from deployment evidence.

LR-02 — Personalization

Explain active observations, inferred interests, purposes and real control effects. Disclose enabled AI separately.

Trace backend-logic/roraArch/services/recommendationService.js, relevant writers, queues, providers and serving paths.

LR-03 — Audiences

Explain public, membership-restricted and conversational audiences, platform access and Verse administration.

Permissions and underlying content delivery agree with the public explanation.

LR-04 — Retention and rights

Replace vague retention language with supported periods or concrete criteria; align actionable rights guidance with Contact.

Category schedule, cleanup evidence, request route and applicable review/complaint options.

LR-05 — Operator

Identify the actual responsible operator and adequate contact details for the offering.

Verified publication facts, or the exact unresolved identity/address requirement and permissible way to satisfy it.

LR-06 — Contact operations

Make promised receipt, references, handling, explanations and removal outcomes operationally credible.

Controlled intake-to-closure test, monitoring evidence and an honest absence-coverage arrangement.

LR-07 — Content and closure

Clarify the license’s purpose, audiences, duration, deletion, handover and enforcement review.

Narrow redline consistent with product behavior and linked reporting/help routes.

LR-08 — Contract protections

Refine liability, changes and dispute terms for fairness and applicable mandatory rights.

Concrete clause comparison, reasoned recommendation and isolated unresolved legal-review questions.

Reconcile every original F-01–F-20 and L-01 with current evidence. Preserve the existing 32-flow mapping rather than rebuilding the evidence system. A finding can be fixed, effectively contained, demonstrably inapplicable or expressly deferred with its release consequence; do not quietly count deferred active-feature contradictions as closed.

5. Make the Privacy explanation match Rora

Define a Verse as a distinct social environment within the Rora service. Explain the shared account, Main, Verse membership and administrative roles. A separate Verse is not automatically a separate company, controller or technically isolated store.

Build a short audience explanation from verified behavior:

Surface

Explain and verify

Main and public profiles

Public visibility, discovery, eligible cross-Verse material and what outsiders can access.

Public, unlisted and restricted Verses

Discoverability versus access; who may join, read and receive content. Use only supported visibility modes.

Room Network/Channel Hub conversations and messages

Actual participants, relevant moderation access, attachments and any exceptional operator access.

Reader, Showcase and shared resources

Publication choices, source links, embeds, downloads and effects of later audience changes.

Verse owners/moderators and Rora staff

Their respective powers and access. Do not suggest a Verse owner automatically sees private conversations or private account data.

Recommendations and AI processing

Which eligible material enters each active feature and which recipients receive it.

“Private” must not imply end-to-end encryption or freedom from all operator access. Check bytes and derivatives as well as interface permissions: direct object URLs, old links, caches, previews, notifications, search results and queued work. Resolve incompatible access behavior rather than hiding it behind broad policy language.

Describe observed activity and inferred preferences in ordinary language. Distinguish stopping collection, disabling personalization, resetting existing inferences and deleting the account. Verify each control’s writers and downstream effects. Do not call ordinary recommendations legally significant automated decisions without an applicable factual basis.

Separate active AI inference, external model training, internal recommendation learning and optional integrations. Repository presence alone establishes none of these as enabled. Check actual provider configuration and terms before making no-training, retention or location promises. Address external media requests, browser storage, diagnostics and existing source-rights findings proportionately.

Carry forward the concrete checks for credentials or unnecessary private bodies in logs and persistent browser drafts, historical retained copies, media metadata and derivative invalidation. An improved public notice must not substitute for resolving an existing exposure or a misleading control.

Use a compact purpose/recipient/retention explanation by meaningful category. Where applicable, include lawful grounds, transfer information, withdrawal and request/complaint rights. Recipient categories can be sufficiently specific without listing every internal technical endpoint. The ICO identifies these disclosure topics for in-scope processing; apply the relevant jurisdictional requirements rather than claiming that every right applies identically worldwide. ICO right-to-be-informed guidance.

Retain concrete categories for account/birthday data, published content, conversations/media, recommendations, operational/security logs, support/legal cases and backup/provider copies. Use verified periods or bounded criteria tied to actual deletion events. “While necessary” without useful explanation and indefinite “beta retention” are not adequate closure of LR-04.

Separate ordinary account recovery from statutory erasure, urgent removal and justified evidence preservation. Explain available access, correction, deletion and other applicable rights, verification, request routes and relevant appeals or regulator complaints. Do not promise that a limited product export contains every category or that moderation appeals and privacy appeals are the same process.

Preserve the deletion and handover boundaries

Use the existing server-owned 30-day deadline and explicit restore action. Test retries, races and partial failures; background activity must not silently cancel deletion. Hidden content must stay unavailable while cleanup retries. Establish how delayed jobs and backup restoration avoid recreating deleted material.

A transferred Verse can continue without preserving the departing owner’s personal content indefinitely. Administrative handover does not itself transfer copyright or override that person’s deletion choice. Respect any separately established, valid permission for a specific asset without inventing a blanket license.

For still-owned Verses, verify archival, participation restrictions and deduplicated member notices. Decide and document the treatment of other members’ contributions independently; do not erase them accidentally or retain them forever merely because the Verse is archived. Preserve system-owned environments when an ordinary participant leaves. Do not add automatic promotion.

Describe recoverable records, controlled backups, independently held copies and narrowly justified holds honestly. A programmed deadline is not evidence of an operating purge scheduler. Reuse the existing manifest, storage and retention checks and obtain environment-specific evidence.

6. Strengthen the Terms without expanding them indiscriminately

Keep the readable foundation. Refine ownership, the technical license, conduct, enforcement, closure and change provisions instead of importing a large platform’s entire contract.

Bound Rora’s content license by the actual purposes, permitted audiences, necessary technical/provider processing and duration. Explain deletion-related exceptions precisely. Broad “improve the service” language must not silently authorize unrelated promotion or model training. Keep the rights of other contributors distinct from administrative ownership of the Verse.

Retain platform rules covering harassment, threats, exploitation, nonconsensual intimate imagery, privacy abuse, fraud, unlawful material, infringement, spam and attacks. Verse rules may be stricter but cannot displace platform rules or applicable law. Preserve legitimate reporting and appropriate lawful exceptions. Explain proportionate enforcement, urgent intervention, notice/reconsideration and justified limits on disclosure; do not promise constant monitoring.

Clarify account closure, recovery and Verse continuity, and link directly to relevant Contact sections. Explain current beta/free status without converting it into a waiver of mandatory obligations. Future paid or explicit-content features should trigger a review before release, not a present promise or blanket advance consent.

For LR-08, compare the active greater-of-$100-or-prior-payments cap with the replacement candidate’s approach. Preserve an explicit redline and recommendation; neither copying the cap nor removing all contractual protection is an automatic answer. Identify nonwaivable liabilities and appropriate remedies. Resolve the dispute framework without inventing a county, compulsory arbitration, class waiver or broad indemnity.

Use proportionate advance notice and renewed agreement where necessary for material contractual changes. Do not rely solely on continued use to authorize every future change or data purpose. UK CMA guidance supports meaningful opportunity to review terms, cautions against forced declarations of having read them, and explains risks with broad exclusions and unrestricted changes. Its scope should remain explicit. CMA fair-contract guidance.

For LR-05, use the confirmed handle and email consistently, but do not assume they settle legal identification. Resolve the existing publication-details issue under the actual applicable requirements. Do not invent a surname, registration, representative or address, or default to publishing a home address. If facts remain unavailable, finish the exact proposed text and isolate the specific fact needed before activation.

7. Verify a practical owner-run reporting process

Preserve Contact’s strengths: access without an account, proportionate verification, correction/rights instructions and warnings against sending passwords, unnecessary identification or illegal imagery. Connect report controls and legal links to the right public instructions, including for suspended or deleted-account users.

Use the existing inbox and a restricted case log. Record reference, category, received time, applicable deadline, verification status, assigned responder, action and closure. Supply short response templates and failure/escalation steps. Avoid building a support platform or deploying an AI responder in this pass.

The FTC’s TAKE IT DOWN guidance says covered platforms need a conspicuous nonuser-accessible process; qualifying requests require removal within 48 hours and reasonable efforts concerning known identical copies. The clock is not limited to staffed business hours. Assess and record Rora’s coverage, discoverability and removal capability. Reference/status communication also follows Rora’s own Contact promises; do not mislabel every recommended support practice as a separate statutory requirement. FTC TAKE IT DOWN guidance.

Verify receipt timestamps, spam/routing failures, protected evidence access, removal from controlled delivery paths, known-copy handling and response records. An automatic acknowledgment is not completed removal. Establish an actual arrangement for absences; do not invent staff or claim that “not 24/7” suspends a deadline.

Use harmless synthetic cases and a captured mail transport for code tests. Prove intake, routing, reference generation and closure without contacting real users or submitting real harmful content. Separately identify whether actual inbox delivery and monitoring were verified; provide a precise owner verification step if access is unavailable. Do not fabricate an operational pass from a mail stub.

If relying on relevant DMCA safe-harbor protection, verify the designated-agent registration/public details and notice, counter-notice and repeat-infringer process. A general inbox alone does not establish qualification; nonqualification does not itself prove infringement. Copyright Office Section 512 guidance.

Retain the existing applicable child-safety, incident, preservation and lawful-request procedures. Recheck only concrete unresolved applicability questions, including the intended markets and any size-based exemptions actually supported by facts. An outside registration, required representative or real response arrangement cannot be created by changing the policy text.

8. Complete version selection and assent coherently

Prepare one consistent release across the canonical pages, shared catalog, backend validation, signup, existing-user gate, Contact and history. Distinguish document version, publication/effective dates, shown notice and recorded user action. Do not backdate effectiveness or manufacture acceptance history.

For each assent event, preserve the actual immutable Terms version agreed to and Privacy version acknowledged, action, timestamp and reliable persistence. Validate against server-owned document records. Do not replace an old submitted identifier with whichever version happens to be current at processing time. Collect only proportionate supporting evidence.

Handle stale tabs, changed versions, failed writes and duplicate requests deliberately. An old tab must not produce a false current-version record. Historical readers must remain readable without recording current assent. Preserve logout, help, rights and public legal access when users are gated.

Prepare the deployment order and compatibility behavior so an older frontend and newer backend cannot misrecord agreement or strand users. Include appropriate change notices, canonical text/hash checks and rollback behavior preserving history.

If prerequisites are satisfied, wire the final reviewed documents into the intended release and verify the built canonical routes. If an indispensable external fact or operational prerequisite remains unresolved, prepare the exact activation change and preview while retaining a truthful current state. Report that blocker explicitly. Do not stop at another candidate draft and describe the legal release as complete.

9. Verify the integrated result and deliver

Use safe isolated stores and synthetic accounts. Confirm that starting a backend or running a worker cannot accidentally use production credentials, purge real data, call paid AI or send user notices. Preserve concurrent work and report relevant integrated failures honestly; an isolated passing branch is not proof that the current checkout passes.

Prioritize existing tests plus focused checks for concrete changed risks:

Eligibility boundaries, alternate registration paths, birthday correction and pre-eligibility data handling.

Correct shown-version records through stale, failed and repeated submissions.

Deletion hiding, direct attachment access, explicit restoration, deadline/purge races and retries.

Transferred versus archived Verses, member notices and other contributors’ rights/data.

Audience changes and deletion across recommendations, AI sampling, caches and queued derivatives.

Public reporting/rights access and synthetic request handling through closure.

Canonical document selection and consistency with settings, Contact and notices; keyboard/mobile reading and a production build free of internal draft fields.

Distinguish source reviewed, locally tested, verified in staging, and verified in production/operations. Never promote one category into another. Recheck still-open authentication or private-context failures if they affect these contracts; do not assume that a prior test failure proves an exposure or that unrelated successful tests resolve it.

Update the existing completion package with:

Final Terms, Privacy and Contact changes, exact source diff, preview routes and intended selected version IDs.

One closure table covering LR-01–LR-08, signup/age, assent/version release and the original finding register, each with evidence and release consequence.

The verified audience/deletion/retention explanation and concise owner operating instructions.

The exact release sequence and only the remaining indispensable owner/external actions, with reason, proposed resolution and affected launch scope.

Keep the public text free of internal finding IDs, placeholders and speculative technical claims. Distinguish optional future improvements from conditions necessary to support the enabled MVP. Complete all authorized implementation and reviewable release preparation before any final request for missing facts or publication authorization.

The final report should make one conclusion easy to assess: which promises are now accurate and supported, which controls were actually verified, and whether anything concrete still prevents this legal release from going live.