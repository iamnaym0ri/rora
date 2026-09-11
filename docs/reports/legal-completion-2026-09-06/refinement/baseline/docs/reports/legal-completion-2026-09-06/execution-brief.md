Rora MVP: final legal and implementation completion brief

Prepared 6 September 2026 for the same Codex agent that produced the recon and legal review package.

1. Execute the completion pass

Finish the existing Terms/Privacy update and the supporting implementation needed to make its promises accurate. The owner wants an MVP that one person can operate: readable documents, a monitored contact route, workable manual procedures, and targeted engineering. Use the completed research, drafts and evidence maps; do not restart the project or expand it into an enterprise compliance platform.

This brief supplies the owner decisions missing from the previous package. They supersede conflicting proposals in those drafts. They are implementation targets, not evidence that existing code or production already behaves that way. Preserve applicable legal requirements and independently verify technical facts. This is an execution and drafting brief, not certification of worldwide compliance or legal enforceability.

Work through the authorized repository changes, migration preparation, synthetic tests and local preview. Finish concrete work before requesting any remaining indispensable owner input. Deployment, destructive production cleanup and external registrations require their own applicable authorization; preparing them must not block local completion.

Read the current AGENTS.md, repository status and these existing materials:

docs/reports/legal-update-2026-09-06/, including drafts/privacy.md, drafts/terms.md, the decision/remediation registers, operating plan, contextual notices, assent plan and verification results.

Its build-drafts.py, build-reader-assets.py, build-maps.py and verify-package.py, which own generated text, reader assets, maps and patch evidence.

docs/reports/privacy-tos-recon-2026-09-06/ and its complete processing inventory.

The research and execution briefs referenced by the review package as ../../parking.md and ../../parking2.md; locate their actual current paths.

The task-start revision previously reported was 4fc7df4341654c78a2b336ce7a2770b28d92acd3, with substantial working-tree changes. Establish a fresh baseline. Existing legal-reader and signup UI improvements are already applied. Do not reapply implementation.patch to that edited tree. Preserve Fable’s landing design, unrelated changes and existing legal-history provenance.

2. Confirmed owner decisions

Topic

Confirmed direction

Operator

An individual operating personally from Texas, United States. No incorporated operator was supplied.

Public identity

Preferred handle: naym0ri. Name supplied for legal identification: Joshua; completeness and legally sufficient publication details have not been verified.

Contact

rora-contact@rorasocial.com. Use this confirmed email consistently. No postal or street address was supplied.

Availability

Worldwide availability is intended, subject to applicable age, access and legal requirements.

Accounts

Keep the 16+ minimum. Do not describe this as independent age verification or a universal exemption from consent/child-protection rules.

Adult expression

Preserve broad lawful subject matter and the eventual ability to operate clearly defined, appropriately restricted adult Verses.

Explicit-content rollout

Sexually explicit content may be introduced incrementally later. For this MVP, keep it outside the enabled/permitted feature scope until appropriate access and applicable age-assurance controls are ready. This is a rollout restriction, not a permanent ideological ban.

Support

The owner personally handles requests through the contact email. AI assistance and a support crew are future developments, not implemented service promises.

Account deletion

Hide the account’s content from feeds and Verses during a 30-day recovery period. Permanently delete it after that period if the user does not return.

Verse handover

A Verse already handed over continues under its new owner.

No handover

Archive the owner’s Verse and notify members. A user-created Verse is strongly tied to its owner; it must not simply continue as an ownerless community.

Future succession

Automatic promotion of a successor is future work. Do not implement it in this pass.

Commercial position

Rora is free today. The owner confirms that no commercial/permanent-benefit promises have been made as of this decision.

Do not send the owner the old 38-field questionnaire again. Fill technical fields from verified evidence; apply the decisions above; use clearly identified recommendations for smaller drafting choices. Keep only concrete unresolved release dependencies.

3. Implement the account and Verse lifecycle

Use one server-owned deadline based on the accepted deletion request. Reuse and harden the existing lifecycle rather than building a parallel deletion system. The recovery period is 30 days, not 30 days plus an undisclosed extra retention period.

Event/state

Account and the departing user’s content

User-owned Verses

Deletion request accepted

Mark pending deletion and hide published content immediately. Restrict normal account activity while preserving recovery, legal reading and help. Persist the deadline and durable cleanup identity.

A previously transferred Verse continues. Archive each still-owned Verse, stop ordinary participation and send a deduplicated member notice.

During the 30 days

Keep recoverable records protected. Remove content from feeds, search/discovery, Verse pages and delivery paths that would expose it. Exclude it from new recommendation/AI inputs.

An archive is a closed environment, not another public way to browse hidden content. Preserve the state needed for legitimate recovery.

User intentionally returns before expiry

Offer authenticated restoration/cancellation of deletion. Recommended MVP behavior: an explicit restore action on sign-in, so background requests cannot silently cancel deletion.

Restore eligible Verses still owned by that user, respecting their former visibility and any independent safety restriction. Never reverse a completed handover.

Deadline reached

Begin irreversible purge promptly; prevent a restore/purge race. Delete the user’s account and authored content across covered stores, with narrowly justified exceptions handled separately.

Untransferred Verses remain closed/archived. Do not auto-promote a member, reopen the community or automatically reassign its address.

Cleanup partially fails

Keep content inaccessible, retain the cleanup identity, retry safely and alert the responsible operator. Do not report successful completion before the required steps succeed.

Failure does not reopen a Verse or authorize ownerless operation.

Cleanup completes

Mark completion accurately. A later signup must not recover deleted content through old IDs, queues or restored backups.

Keep only justified closed-state records; future succession must not resurrect deleted personal content.

Resolve the ownership boundaries deliberately

Apply this to user-owned Verses. Preserve the distinct ownership/lifecycle model of Rora-made or system environments; deleting a participant’s persona must not archive a platform-owned environment.

For the MVP, interpret handover as administrative continuity. The new owner keeps the valid Verse structure, address, membership and permissions. It is not an automatic assignment of the departing person’s copyright or an exemption from their account-deletion choice. Their personal posts, Reader works, Showcase uploads and message bodies still follow their deletion lifecycle. Replace removed identity/media resources with appropriate fallbacks instead of retaining them silently or breaking the continuing Verse.

If an existing transfer feature explicitly and validly authorizes continued use of a particular work, document that narrow scope. Do not invent a blanket transfer license or build a new rights marketplace. Surface any concrete conflict between an existing transfer and the owner’s deletion instruction in the final diff.

Other members’ contributions and accounts must not be accidentally erased by another person’s deletion manifest. Their access/rights and retention need their own treatment. Archiving is not a new indefinite-retention exception. Where keeping shared conversation structure is justified, use a content-free tombstone for the departing user’s removed contribution rather than retaining its body under a new label.

Keep archive notices minimal: identify the Verse’s closure and available help/rights route. Do not expose the owner’s private contact details or unnecessary account information. Use existing in-app notification infrastructure; promise email only if actual delivery is verified. A return within the recovery window may produce an appropriate reopening notice, without undoing independent moderation decisions.

Make “hidden” and “deleted” real

Audit the source predicates and underlying bytes, including stale sessions, direct URLs, cached feed/search results, signed links, objects, previews and derivatives. Hiding a UI row while its attachment remains publicly retrievable is insufficient. Do not delete independent third-party assets or other users’ files merely because a departing user referenced the same image or storage hash.

Cover originals, object derivatives, database rows, search and taste data, queued jobs, internal copies, provider requests, migration copies and backups. Use resumable/idempotent steps; preserve the stable cleanup key until all relevant operations finish. Prevent delayed jobs and backup restoration from recreating removed content. Extend the existing manifest coverage checks, including the unclassified foreign-key references, rather than assuming every reference is a proven leak.

The owner’s 30-day instruction is the normal recovery and deletion target. Do not publish “every copy everywhere vanishes at exactly 30 days” without evidence. Explain independently held copies, verified backup expiry and narrow legally required evidence retention accurately. A legal erasure request may need separate handling rather than an automatic compulsory recovery delay. EDPB guidance recognizes both erasure rights and specific exceptions, including certain legal obligations and claims. EDPB: individuals’ rights.

4. Close the implementation gaps that affect this release

Use the existing remediation register. Give each F-01–F-20 and L-01 an individual disposition with evidence: fixed, contained, inapplicable under verified conditions, or deferred with a bounded reason. A grouping below does not merge findings or imply they have been resolved.

Findings

Required completion work

F-01, F-11, F-12 — Media and audience boundaries

Enforce intended audiences at object delivery as well as API/UI level. Distinguish intentionally public resources from messages or uploads meant to be restricted. Address historical objects and stale links. Implement or accurately disclose metadata treatment; do not promise universal EXIF removal without evidence.

F-02, F-10 — Logs and browser drafts

Remove credentials, tokens and unnecessary message/input bodies from logging and persistent browser drafts. Check existing retained copies and operational access. Preserve useful diagnostics with minimization rather than retaining secrets for convenience.

F-03 — Learning and reset controls

Trace every relevant writer, history source, queued job, derived profile and serving path. Make each toggle/reset do what its label promises. Distinguish stopping personalization, stopping collection and erasing existing data; they are separate actions.

F-04, F-05, F-14 — Deletion and retention

Implement section 3 across the real stores. Prove scheduler execution, failure handling and retry identity. Replace assumed TTLs with verified cleanup behavior. Record separately justified backup/security retention without turning it into indefinite general use.

F-06 — Age handling

Enforce the 16+ eligibility rule consistently, including relevant legacy/missing-birthday paths. Review what is collected before eligibility is established. Provide a workable correction route without enabling routine age-gate bypass. Do not describe self-declared dates as verified age.

F-07, F-17, F-18, F-20 — AI, optional integrations and diagnostics

Verify which paths are active, conditional or legacy. Restrict AI/naming samples to the intended, authorized audience and purpose; address queued/cached samples and derivative invalidation, not just new requests. Minimize diagnostics. Document actual recipients, provider settings and retention; inference is not the same as training a general-purpose model.

F-08 — Acceptance evidence

Record the actual Terms and Privacy versions presented, the relevant action and time, with reliable persistence. Validate submitted versions against server-owned immutable document records; handle stale pages, failed writes and repeat submissions. Preserve history rather than overwriting every record with the latest server version.

F-09, F-13 — Requests and delivery

Make help/report/rights routes usable without an active account. Verify that the selected contact and any promised transactional delivery work in the intended environment. Provide an owner-run access/correction/deletion process; do not imply that a limited export covers every processing category.

F-15, F-16, F-19 — Roles and public consistency

Describe platform versus Verse administration accurately. Align current public notices, contact links and versioning. Correct factual marketing claims that conflict with implemented recommendation systems, coordinating narrowly with Fable and preserving its design.

L-01 — External image/source permissions

Verify actual sources, import/use dates, permissions and relevant provider terms, including AI-related restrictions. Contain a specifically unsupported use if necessary. Do not declare infringement from the recon alone or remove unrelated assets speculatively.

For enabled features, fix or contain a contradiction before publishing the corresponding promise. An optional, unused integration can remain deferred if evidence supports that state and the public description is accurate. Do not build new systems merely to close hypothetical future issues. Preserve all 32 processing-flow mappings and their downstream data, storage, recipient, control and retention identifiers.

For source-image licensing, consult the actual permission chain as well as Pexels’ provider guidance. Calling an operation inference does not itself resolve contractual permission for that use.

5. Finish the two public documents

Revise the authoritative draft sources, regenerate their outputs, and prepare the exact canonical /privacy and /terms replacements. Keep the useful P1–P14 and T1–T21 organization and stable anchors. Update evidence maps for changed or added sentences; previous paragraph/sentence counts are provenance, not a requirement to keep the same count.

Write for a person considering Rora. Remove internal audit language such as “the inspected topology,” “proposed baseline,” finding IDs and unresolved fields from public text. Keep technical uncertainty and remediation details in the internal report. Explain material limitations honestly in ordinary language; hiding a defect in internal notes does not make a misleading public promise acceptable.

Preserve Rora’s actual model

Define the shared account, Verse-specific presence, Verse owners/moderators, members, audience settings and Main. Explain the distinct Room Network/Channel Hub, Reader, Showcase Wall and Rora-made Aesthetic experience using verified current names. A Verse is a distinct social environment within Rora, not automatically a separate company, legal controller or isolated database. Administrative access does not confer copyright in member contributions.

Make the boundaries understandable: who can see what, how eligible work reaches Main, how membership and discovery differ, what owners can administer, and what remains Rora’s responsibility. Do not imply that private conversations appear in Main simply because other Verse content does. Do not promise end-to-end encryption, complete isolation or a particular moderator-access restriction unless implemented and verified.

The Privacy Policy must still cover actual collection, purposes, lawful bases where applicable, recipients, optional integrations, recommendations/profiling, browser storage, AI features, security, retention, rights, transfers, age handling, changes and contact details. Preserve necessary distinctions without making readers navigate 32 separate engineering entries. Verify provider terms/settings against current official sources and the deployed configuration; a provider’s general policy is not proof that a particular retention option is enabled for Rora.

Use proportionate Terms defaults

These are drafting recommendations, not additional owner-confirmed decisions:

Content rights: users retain their rights. Rora receives a purpose-limited license for actual service delivery, authorized publication/discovery, technical adaptation and safety operations. Cover permitted provider processing without claiming ownership, unrelated promotional rights or permission to train unrelated general-purpose models. Apply the transfer/deletion rules in section 3 consistently.

Rules: allow broad subject matter while addressing harassment, threats, hateful abuse, exploitation of minors, nonconsensual intimate imagery, privacy violations/doxxing, impersonation/fraud, unlawful content, intellectual-property infringement, spam, malicious automation, access-control evasion and service attacks. Protect legitimate reporting, criticism, lawful quotation and applicable exceptions. Verse rules may be stricter; they cannot override platform rules or law.

Enforcement: permit proportionate content removal, access restrictions and suspension for stated reasons, including urgent safety action. Explain notice/reconsideration routes and legitimate exceptions, such as a legal prohibition or compromising an investigation. Do not promise constant monitoring or delegate all platform responsibility to Verse owners.

Service changes: explain beta limitations and the ability to maintain, change or discontinue features with appropriate notice and user options. Do not imply that “free” or “MVP” removes mandatory duties.

Money: state that Rora is currently free. Remove invented commitments to backers, permanent access or future benefits. Future paid offerings require clear terms when offered; do not add billing/refund/subscription machinery now. Existing code for an entitlement is not proof that it was promised, but investigate concrete evidence of an actual grant before changing it.

Disputes: use Texas law as the proposed starting point for the personally operated service while preserving applicable mandatory consumer protections and available forums. Do not invent a county, compulsory distant venue, mandatory arbitration, class-action waiver or broad user indemnity.

Liability: make the choice visible in the final redline. Compare the existing reported cap—greater of US$100 or the preceding 12 months’ payments—with the review draft’s proposed removal of a fixed cap. Neither is an owner-approved legal conclusion. Prepare a narrowly scoped recommendation for the offered markets, preserving nonwaivable liability and remedies. Do not silently remove existing protections or present a nominal cap as universally enforceable; isolate any remaining need for legal review to this concrete clause.

The fairness check matters particularly for global consumer terms: blanket disclaimers, unrestricted changes and forced remedies may fail even with a generic “as permitted by law” qualification. Use the CMA’s fair-contract guidance alongside the jurisdiction analysis already in the research packet.

Stage adult content without changing the long-term principle

State the actual MVP restriction on sexually explicit material clearly and distinguish it from all discussion of mature subjects. Do not describe an unrestricted NSFW upload option as available now. Keep the eventual restricted-verse model possible without promising a launch date, universal availability or a particular adult cutoff that has not been settled.

Before enabling that later feature, review access, age assurance, discovery, previews, Main redistribution, notifications, direct bytes, reporting and moderation. For covered UK services that permit pornography, Ofcom says self-declaration alone is not highly effective age assurance. An NSFW badge plus a birthday field is therefore not a complete rollout plan. Ofcom: age checks.

Keep 16+ now, with any higher applicable local requirement. Do not promise that this eliminates every parental-permission, contractual-capacity or child-safety issue. Recheck the existing market applicability analysis against actual offerings and the MVP exemptions that truly apply. Intended global availability is significant: EU guidance includes some non-EU businesses offering free services to people in the EU or monitoring their behavior. European Commission: GDPR applicability.

Identify the operator accurately

Use naym0ri as the preferred public handle and rora-contact@rorasocial.com as the confirmed email. Use Joshua only as the legal-name information actually supplied. Do not fabricate a surname, registered business, assumed-name filing, geographic address, representative or officer.

Resolve legally adequate operator identification and any required publishable physical contact details before release; the owner can provide these directly to the repo agent. Do not require incorporation as a drafting shortcut. Texas recognizes individually operated businesses and separately addresses assumed-name requirements; the privacy-notice identity obligation must also be assessed for the markets actually served. Texas Secretary of State: business structures, ICO: information to provide.

Install the text and assent coherently

Keep agreement to the Terms separate from acknowledgment of the Privacy notice. Neither is blanket consent to every processing activity. Obtain separate consent only for a purpose that actually requires it, with a functioning withdrawal mechanism.

Prepare matching immutable document text/version identifiers and the registration, existing-user gate and history behavior. Record what was presented and accepted/acknowledged, not a claim that a user read every word. Historical pages must not record acceptance of the current Terms. Failures must not silently unlock a gate or record a false version. Do not backdate effectiveness or manufacture acceptance history. Retain the existing captured-notice provenance and backward compatibility where required.

6. Establish a small, real operating process

The owner is the present responder. Use one inbox and a restricted case log with reference, category, received time, applicable deadline, verification, action and closure. Collect only what is necessary to handle the request. Provide public instructions for nonusers and people who cannot sign in, with proportionate identity verification and a route to challenge mistakes.

Separate ordinary abuse reports, privacy rights, copyright, intimate-image removal, child-exploitation concerns and urgent legal/security matters. Prepare concise response templates and the applicable escalation/removal/preservation steps. A support chatbot and a support team remain future work. Do not promise 24/7 staffing, instant replies or routine email notifications unless the owner can actually deliver them.

For applicable legal duties, a manual process still needs to meet the deadline. In particular, assess Rora’s covered-platform status under the TAKE IT DOWN Act and implement its public request route. The FTC explains the 48-hour removal obligation after a valid request and reasonable efforts concerning known identical copies; these requirements are not deferred merely because consensual explicit content is outside the MVP. FTC: complying with the TAKE IT DOWN Act.

For copyright, distinguish the platform’s normal reporting route from the conditions for Section 512 protections, including a properly designated/registered agent where relied upon and valid notice/counter-notice procedures. A page alone does not complete an external registration. U.S. Copyright Office: Section 512.

Keep the original operating plan’s applicable child-safety reporting/preservation, incident assessment, privacy response, lawful request and market-specific duties. Verify required registrations, contacts or representatives; do not invent appointments. Identify exactly which real-world actions remain and why. Use conditional small-service exemptions accurately instead of importing every enterprise duty or assuming that MVP status exempts all duties.

7. Verify, preview and deliver the completed work

Inspect current package scripts and test conventions. Use isolated synthetic fixtures and safe test stores. Do not use production users, destructive production SQL, live deletion jobs, paid AI calls or outgoing user notices to test this work. Do not run a database test until its target is confirmed safe.

Prioritize meaningful checks of the changed high-impact behavior:

Pending-deletion content disappears through feeds, Verse routes and direct attachment access; prior sessions/links cannot bypass the chosen protection. Authorized independent assets remain available.

Recovery, the exact deadline and concurrent purge cannot race into resurrection or premature erasure. Repeated requests do not extend the deadline accidentally. Partial cleanup retries preserve the necessary identity and do not report false completion.

Transferred Verses continue under the new owner; untransferred ones close and issue one notice per intended event/recipient. Platform-owned environments and other members’ content are not erased accidentally. Restoring an account never reverses a transfer.

Deletion and learning controls cover affected queues, recommendations and derived data. Naming/AI samples cannot bypass eligibility through an older cached selection.

Acceptance records identify the actual presented version and persist reliably, including stale, failed and repeated submissions. Historical readers remain separate from current assent.

Eligibility, birthday correction and missing-birthday paths behave as specified; public help/legal pages remain accessible when signed out, gated or pending deletion.

Canonical legal pages, signup/gates, history, links, mobile contents, keyboard use and printing remain usable. The production build does not accidentally include internal review entries, unresolved fields or private evidence.

Use relevant existing checks such as the legal-page/auth/signup visual tests, birthday tests and account-deletion manifest proof where applicable. Add only focused tests for concrete failure modes; do not regenerate unrelated snapshots to make a suite pass. Report what actually ran and what could not be verified.

Regenerate the existing package in its established sequence after updating its sources:

python3 docs/reports/legal-update-2026-09-06/build-drafts.py
python3 docs/reports/legal-update-2026-09-06/build-reader-assets.py
python3 docs/reports/legal-update-2026-09-06/build-maps.py

Build the frontend using its verified current command, then run:

python3 docs/reports/legal-update-2026-09-06/verify-package.py

Check the verifier’s assumptions before relying on it: retain the original baseline evidence and clearly distinguish this completion pass’s diff. Do not misattribute concurrent work or apply generated patches back onto already edited files.

Run the frontend locally and inspect the final legal experience. The existing review entry may remain useful while indispensable publication facts are unresolved. If using the earlier development command from rora-frontend, first check whether port 4173 already serves this checkout:

npm run dev -- --host 127.0.0.1 --port 4173

Deliver one updated completion report linking to:

Final Terms and Privacy text, their precise source diff, and local preview routes.

Each confirmed owner decision and any clearly identified implementation/drafting interpretation.

All 32 flow mappings, the reconciled old claims, and separate dispositions for F-01–F-20 and L-01, with current evidence and test results.

The implemented account/Verse lifecycle, real retention schedule and any narrowly justified exceptions.

The owner’s short operating instructions, required external/manual actions and release checklist.

Any remaining indispensable publication facts or unverified dependencies, each paired with the exact action needed to close it.

Finish the authorized code, text, tests and reviewable release preparation before asking for anything else. Reuse answers already given. If legally adequate identity/contact details, an external operational fact or a specific legal clause still needs owner input, isolate that issue after completing everything independent of it. Do not publish unresolved facts, claim backend fixes from policy wording, or call a local review complete production compliance.