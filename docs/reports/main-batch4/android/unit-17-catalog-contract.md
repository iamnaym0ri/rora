# MAIN-B4 U17 / S11 — authoritative catalog contract

**New shared-client candidate for independent review.** Implementation `f0c4d037e8c6b667d9aa32dbc93fb67ef9549af7`, following clean candidate `fe5ec06fe921ed37ed5d6d399c4b9d7ade1ab5d0`. This is the bounded section11 follow-up requested by the coordinator; other sections are unchanged.

## Source consumed

Fetched server #204 / `f88d1bf5-a625-4438-82b2-af9edd62d5c7`, exact `48705c36ed3d028cd1c97bf1c1ac75b37771cca3`, and read C-11.1, the owner-policy report and its catalog/preview implementation. [Raw Git hashes and lineage](server-11-consumption.json). No peer artifact pins were exposed in the inbox message; those three hashes are computed source evidence. The stale trigger #202 source was also fetched, its four supplied artifact pins verified, and its ancestry under the current candidate confirmed. No rollback to that checkpoint occurred.

## Implemented

- Public/Invite-only shelves use **catalog_section**. Recipe and explicit first-generation shelves keep their existing metadata rules. Stored visibility is not rewritten or used to infer shelf placement. Missing/invalid new fields produce the existing safe-read error and Try again behavior instead of silently dropping rows.
- **join_mode** controls catalog admission presentation: only explicit public mode offers direct Join; link, invite-only and rows without admission metadata use the existing authorized preview. This also routes older Hub recommendations through preview until that response supplies authority. Link entries remain on the Public shelf with a **Link access** label, and the action menu avoids duplicate Preview controls.
- Removed the temporary client first-generation override in VersePreviewPage. The published server handles first-generation admission before its data migration and supplies the viewer CTA. Existing owners/members/legacy personas retain Enter; invite-required viewers retain Request access and token-based Accept invite. The client neither manufactures membership nor sends an automatic join.

## Verification

[Five focused Node tests](unit-17-tests.txt) pass: cursor/identity validation, malformed fields, uncapped overlapping shelves, all six unlisted fixture identities with139 in first generation, unknown/private treatment and direct-Join authority. [Three runtime files lint clean](unit-17-lint.json). An initial lint invocation used the repository root rather than frontend cwd and could not resolve ESLint; rerunning in the correct cwd passed.

The existing real-component fixture passes **12 cases in each engine**: [Chromium CLI](unit-17-catalog.chromium.txt), [desktop WebKit fallback](unit-17-catalog.webkit.json). It retains collection ordering, paged failure/retry/deduplication, search/filter continuation and duplicate identity evidence, then checks link labels, first-generation invite-only cards, server Request access, existing-member Enter and token Accept invite. All API writes were intercepted fixtures; no join, invite acceptance or report was submitted. No external/production request or page error occurred. These are browser observations, not physical-phone proof. The existing Windows WebKit CLI fallback was reused; no new harness was built.

[Repository legal integrity check](unit-17-legal.json):309 bindings match; only the affected VersesSection binding changed; activation=false and other manifest fields preserved.112 stable ledger IDs retained. Backend/native/infra and attachment release gate unchanged. Owned browser/Vite diagnostics stopped and CLI artifacts removed.

## Remaining boundaries

The new candidate needs exact-source iMac review and combined assembly with the server's latest backend lineage. The server's sensitive first-generation data/media transaction is an **owner-applied release dependency**, after matching backend preservation code; no SQL was copied or applied here. Server review findings, containment-read failure limitation, schema/capacity receipts, closed50MB activation, combined-R phone evidence and prior Profile continuation/create-receipt limits carry unchanged. Latest consumed iOS remains `d98701fe06de43f4d56baabf79e9126cd99de809`. No build/install/deploy, production write, phone action, independent acceptance or owner acceptance is claimed.

Publish client-candidate for this exact source. A later dispatch consuming server48705c36 needs **no change** unless it includes a new finding.
