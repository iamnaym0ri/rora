> **Historical first-pass narrative.** The completion pass supersedes the decisions, implementation status and release actions below. See the [current completion report](../../../reports/legal-completion-2026-09-06/completion-report.md), [individual dispositions](../../../reports/legal-completion-2026-09-06/remediation-register.md) and [owner decisions](../../../reports/legal-completion-2026-09-06/owner-decisions.md). The earlier baseline/evidence and original patch remain preserved. Generated drafts and maps in this folder now contain the completion candidate.

# Rora Terms and Privacy update — review package

Prepared September 6, 2026, against task-start HEAD `4fc7df4341654c78a2b336ce7a2770b28d92acd3` plus the existing working-tree birthday, legal-reader and design work. **Full proposed Privacy and Terms text is complete for review, with an isolated local preview. The revised documents are not effective or published.** Source UI improvements are implemented; backend fixes, staffed operating practices and publication decisions remain explicitly tracked.

## Read and review

- [Proposed Privacy Policy — P1–P14](../../../reports/legal-update-2026-09-06/drafts/privacy.md)
- [Proposed Terms of Service — T1–T21](../../../reports/legal-update-2026-09-06/drafts/terms.md)
- [Owner decisions and recommended defaults](owner-decisions.md)
- [All 32 processing flows](../../../reports/legal-update-2026-09-06/flow-coverage.md) and [old-to-new changes](../../../reports/legal-update-2026-09-06/old-to-new.md)
- [All 20 findings plus L-01, individually assessed](remediation-register.md)
- [Concrete contextual notices and implementation status](contextual-notices.md)
- [Proposed safety, rights, copyright and incident procedures](operating-plan.md)
- [Actual shown-version assent patch contract and release checklist](assent-and-release-plan.md)
- [Verification and limitations](verification.md)
- [Targeted legal/provider source checks](../../../reports/legal-update-2026-09-06/legal-source-checks.md)

The primary guidance was [the execution brief](../../../parking2.md), [the new research](../../../parking.md) and [the original recon handoff](../../../reports/privacy-tos-recon-2026-09-06/rora-legal-update-handoff.md). Source hashes were checked before editing: 117 of 119 evidence files still matched; only the replaced research brief and landing refinement report differed. This task did not repeat production inspection, read private user material, send messages, make paid AI calls, execute SQL, purge data or deploy.

## Local reader

From `rora-frontend`, run `npm run dev -- --host 127.0.0.1 --port 4173` if that port is not already serving this checkout. Open:

- [Proposed Privacy](http://127.0.0.1:4173/legal-review.html?document=privacy)
- [Proposed Terms](http://127.0.0.1:4173/legal-review.html?document=terms)
- [Captured notices](http://127.0.0.1:4173/legal/history)

The proposed reader has no auth provider, API client or acceptance action. Its development-only entry is not a production build input. It uses the existing Rora legal design, stable P/T anchors, desktop sections, a mobile contents list, keyboard navigation and print layout. The default production build was checked for internal draft tokens and the review entry.

`/legal/history` is a real public source route. It distinguishes the March 12 pages observed during recon from working-tree snapshots (including Privacy dated September 5). It does not claim a complete historical deployment timeline or individual acceptance. Archived text cannot record current acceptance.

## What changed and what remains open

**Implemented locally:** complete 35-section proposed content; 151 mapped paragraphs/446 sentence records; public captured-notice history; mobile legal contents; Terms-agreement versus Privacy-acknowledgment wording at signup, gate and reader; birthday-purpose explanation within existing signup text space; public nonuser report/rights guidance; legal-gate history/help and logout with failure handling. Existing `acceptedPrivacy` fields and service/request signatures are preserved. No Fable landing source, imagery or design was edited.

**Partially fixed:** F-06 notice clarity, F-08 agreement semantics/history access, F-09 public help access and F-16 provenance/navigation. These UI changes do not close age assurance, durable assent, end-to-end rights handling or contact/deployment uncertainty.

**Deferred with concrete plans:** privacy-sensitive byte delivery and historical objects; logging; learning/reset behavior; deletion reliability and schedules; browser-draft secrets; resource audience/EXIF; provider/diagnostic retention; naming eligibility and derivative invalidation; vendor/source rights; staffed legal and safety procedures. Each F-01–F-20 and L-01 has its own copy/fix/containment/unknown disposition and verification gate. No backend finding is declared fixed by policy wording.

**Publication facts missing:** operating legal identity/address, offered markets, monitored contacts and responders, purpose/basis/retention/vendor decisions, content continuity and adult-content rule, backer commitments, liability/disputes, effective dates and actual shown-version recording. There are 38 precise internal fields grouped into Q-01–Q-09. The brief’s instruction not to publish unresolved facts is why the canonical `/privacy` and `/terms` bodies and backend version constants remain unchanged. The complete preview and exact source diff are ready to review before those decisions are requested.

## Evidence and reproducibility

`sentence-evidence-map.json` maps every segmented draft sentence to its paragraph, section, original flows/findings, decision IDs, evidence IDs and state. Its evidence catalog includes current-at-start and recon hashes, source path/line, confidence and environment. Evidence is scoped to the section’s flows; it supports factual context, not proof that a proposed contractual or operating commitment is already in place. Normative Terms and unknown operations are explicitly unresolved. No recommendation is labelled owner-confirmed.

`flow-coverage.json` preserves downstream data-element, container, recipient, control and retention IDs. `old-to-new-claims.json` preserves all 127 reconciled old claims, not just a section summary. `finding-coverage.json` includes every F-ID independently and L-01. `browser-storage-review.json`, `retention-review.json` and `recipient-review.json` preserve all 22 storage families, 13 retention rules and 25 technical recipient entries with their conditions and outstanding classification work. These counts are structural coverage, not certification of legal compliance.

Draft text is authored in `build-drafts.py`. Regenerate from the repo root with:

```sh
python3 docs/reports/legal-update-2026-09-06/build-drafts.py
python3 docs/reports/legal-update-2026-09-06/build-reader-assets.py
python3 docs/reports/legal-update-2026-09-06/build-maps.py
python3 docs/reports/legal-update-2026-09-06/verify-package.py
```

The last command requires a completed frontend build and writes the precise source `implementation.patch` relative to the task-start files, plus before/after SHA-256 evidence. It does not overwrite unrelated pre-existing work. Do not apply that patch again to this already-edited working tree. The baseline directory and manifests preserve provenance; they are not a replacement for a reviewed deployment history.
