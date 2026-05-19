# Claude Design Prompt: Channel Hub Gap Review

Claude Design, the current Channel Hub recipe has been implemented structurally but failed manual product review. Your job is to compare the original Room Network blueprint against the current implementation and identify the remaining gap. Do not be polite. Do not assume automated tests equal product quality. Produce a strict revised patch blueprint that tells Codex/Claude Code exactly what must change for this recipe to feel like a polished Rora-native chat community instead of a weak Discord knockoff.

Branch:
- `phase11ux/chat-community`

Read first:
- Audit report: `docs/self-verse-design/chat-community/recipes/channel_hub/design_review/channel_hub_current_recipe_audit_for_claude_design.md`
- Original blueprint HTML: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.html`
- Original blueprint Markdown: `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_blueprint_v1.md`
- Screenshots folder: `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/`

Implementation reports:
- `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report_v2.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v3_qa_and_polish_report.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_interactive_qa_report.md`

Context:
- Rora's Channel Hub recipe is supposed to model `Verse -> chatrooms -> channels -> messages`.
- It should be Discord-inspired only in hierarchy, not in final product identity.
- The user manually tested it and said it still feels far from finished, missing/non-working, too close to a knockoff Discord, and visually wrong in the top/identity/color system.
- Prior automated tests passed but were too lenient. Treat tests as supporting evidence only.

Your task:
1. Compare the original Room Network blueprint against the current implementation.
2. Inspect the screenshots directly.
3. Identify every product gap that blocks this from feeling like a finished Rora-native chat community.
4. Produce a strict gap report.
5. Produce a revised visual/product patch blueprint for desktop, tablet, and mobile.
6. Classify every fix as UI/CSS, logic/system, or mixed.
7. State what is already good enough to preserve.
8. State what should be redesigned or replaced.
9. Define pass/fail criteria for the next implementation pass.

Focus especially on:
- Topbar/header correction.
- Verse identity treatment.
- Color scheme and dark Rora translation.
- Room rail visual language.
- Channel rail visual language.
- Active channel stage composition.
- Member rail composition.
- Composer placement and restricted states.
- Empty-state quality.
- Owner setup / first-run state.
- Owner channel management expectations.
- Suggested channels.
- Mobile drawer.
- Tablet channels/members tabs.
- Avoiding Discord clone feeling.
- Separating visual/design issues from system/logic work.

Do not implement code.
Do not mark the recipe complete.
Do not accept "tests passed" as product acceptance.
The output should be concrete enough that Codex/Claude Code can execute the next pass without guessing.

