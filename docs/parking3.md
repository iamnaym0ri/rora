Reader — Final Fleet Binding, Sealing & Future Default Activation

Executor: Codex 5.6 SolRecipe: editorial_journal.reader v1Certified contract: sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25Canary: Reader Verse 183 (MyArchive) has passed live Design Studio certification.Purpose: close Reader permanently as an MVP recipe by propagating its certified Design Studio contract to the eligible Reader fleet and ensuring future Reader instances automatically receive the same certified Design Studio eligibility.

Authorization

This execution is explicitly authorized to inspect production Reader instances and perform the bounded Reader-only binding/sealing mutations required by this brief. It may also implement/verify the canonical future-instance default-binding rule if one is not already configured for Reader.

It is not authorized to modify the frozen Reader Shape Contract, presets, UI, Reader product logic, other recipes, predefined Verses, pinned legacy Verses, production migrations, or unrelated production data. Do not rotate/suspend unrelated bindings. Do not commit, push or deploy unless separately authorized.

Mandatory recon

Before mutation:

Read AGENTS.md, current Variant Layer decisions, the Reader Design Studio CANARY_READY report, the binding operator implementation, and the completed Channel Hub fleet/default-binding implementation as the architectural precedent.

Recompute/verify the certified Reader digest through the canonical registry authority.

Confirm Verse 183's live binding/certification state. If it remains TESTING after its successful live certification, seal it first through the canonical binding authority using the real deployed release/certification references available to the operator. Do not fake those references.

Query current production truth for all active supported editorial_journal.reader v1 recipe instances. Do not rely on historical Verse-ID lists.

Classify every discovered Reader as:

already sealed on the exact certified hash — no-op;

bound/testing on the exact hash — verify before seal;

eligible and unbound — fleet candidate;

compatible dormant overrides — preserve and explicitly acknowledge only through the operator's supported path;

conflicting/wrong binding — stop that instance and report it rather than overwrite;

inactive/suspended/legacy/predefined/ineligible — exclude and report why.

Existing Reader fleet

For every eligible unbound Reader:

run the canonical bind dry-run against the exact certified hash;

require clean exact identity/version/hash/override compatibility;

bind through the existing server/operator binding authority — never direct JSONB writes;

inspect the resulting binding and prove registry recognition + owner Studio eligibility;

perform the repository's bounded fleet smoke/invariant checks;

seal the exact binding using the already-approved Reader canary/release certification only where the lifecycle architecture explicitly permits fleet certification inheritance.

The final fleet audit must prove there is no eligible active Reader left accidentally unbound or bound to a conflicting contract.

All presentation overrides must survive binding unchanged.

Future Reader instances

Make future editorial_journal.reader v1 instances automatically receive the exact certified Design Studio contract through the same canonical creation/default-binding mechanism already proven for Channel Hub.

Required behavior:

the default is server-owned, never browser-owned;

exact recipe/archetype/version match;

exact frozen certified hash only;

idempotent creation/retry behavior;

no effect on any other recipe;

no effect on predefined or pinned-legacy Verses;

no fallback/nearest-contract selection;

a newly created eligible Reader becomes Design-Studio-eligible without a later manual binding operation.

Do not invent a new lifecycle meaning for SEALED. Inspect the existing Channel Hub/default-binding architecture. If certified future instances are canonically created directly in a sealed/certified binding state, use that established path. If the architecture instead distinguishes recipe-level certification from per-instance sealing, preserve that distinction while still ensuring every future Reader is automatically bound and owner-eligible for Studio. Report the exact resulting lifecycle semantics.

Use disposable/fixture creation proof for the future-instance path; do not create a fake production Reader solely as a test.

Final certification

Run the relevant binding, registry, creation, Config Core, Design Studio Command and Reader regression floors after the final edit/mutation.

Prove:

Verse 183 remains healthy on the certified hash;

every eligible existing Reader is correctly bound/sealed according to lifecycle policy;

future eligible Reader creation automatically receives the certified binding;

owner gets Studio authority; member/non-owner does not;

wrong hash/version/recipe never inherits Reader's contract;

presentation overrides are preserved;

Channel Hub default binding still works unchanged;

no other recipe or legacy/predefined Verse changed.

Stop condition

Return GREEN / READER_FLEET_COMPLETE only when:

the certified Reader contract is fleet-propagated to every eligible existing Reader, Verse 183 remains the certified canary, existing eligible Reader bindings are sealed where the canonical lifecycle permits, future Reader instances automatically receive the exact certified Design Studio binding through the established server-owned creation path, and no unrelated recipe/Verse/data was changed.

The final report must list the exact production Reader inventory before/after, each action/no-op/exclusion, lifecycle state, exact hash, future-default implementation/proof, tests, and all production mutations actually performed.

After GREEN, Reader is closed. Do not start another Reader polish or contract phase. Hand control back to the owner to proceed to the next Variant Layer recipe/phase.