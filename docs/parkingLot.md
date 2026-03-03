Rora Main **Overview** is not supposed to be a generic dashboard, metrics page, or summary panel. It is supposed to be the user’s **cross-verse subaccount command deck**: a live, spatial, at-a-glance control surface that lets the user understand, monitor, and quickly inspect all of their verse identities from one place without constantly jumping verse to verse.

At the visual level, the Overview is supposed to look like a **constellation/cockpit**. The **main account** sits at the center as the anchor. Around it are **exactly five visible subaccount slots** arranged according to the blueprint, connected visually by lines. These slots are not decorative circles. Each slot is a **renderer surface** where a subaccount payload from a specific verse is rendered into a widget. That means the slot system must understand that subaccounts are not all the same. Aesthetic Verse subaccounts, Tech Verse subaccounts, Anime Verse subaccounts, Car Verse subaccounts, and future verse subaccounts may all have different payload shapes, display priorities, and visual language. The Overview’s job is to detect which verse a subaccount belongs to and render that subaccount in a verse-aware way. If a slot is empty, its default state should be a **dashed rectangular/square empty-slot widget** labeled “Empty Slot,” not a generic circular placeholder.

The five visible slots are only the primary display layer. If the user has more than five subaccounts, the extras are not lost. They are represented by the **“+N” more control** under the main center account, exactly as in the blueprint. Clicking that more control should render the additional subaccounts on the **right-side renderer/viewer block** as widget rows. Those rows may share a common row dimension for space reasons, but the data inside each row should still reflect the verse the subaccount belongs to. The Overview is therefore responsible for handling both: (1) large visible orbit slots and (2) compressed overflow rows, while still respecting verse-native styling and payload differences.

The **right-side renderer block** is one of the most important parts of the entire Overview. It is not just a “details card.” It is supposed to be the **quick-view and quick-action surface** for the selected subaccount. Clicking any visible slot or any overflow row should cause that subaccount to render into the right-side block. The selected subaccount should appear there as closely as possible to how it appears in its own verse, adjusted to fit the renderer dimensions. This is where the user should be able to inspect their own subaccount data from Main without always entering the verse. The renderer block should therefore be able to show different views/panels for the selected subaccount, driven by the per-verse panel system.

The purpose of the Overview is specifically to reduce unnecessary verse-hopping when the user needs a fast picture of what is happening across their subaccounts. In product terms, the Overview is meant to support three major things:

1. **See subaccount changes quickly** from Main, such as activity/notification indicators, unread counts, and state changes.
2. **Browse the user’s own subaccount data** from Main, such as their own posts, tweets, boards, media, and similar verse-native content depending on the verse.
3. **Inspect panel-specific subaccount views** inside the renderer block, such as profile and activity, without entering the verse unless a deeper action is required.

The Overview is also supposed to feel **live or near-live**. If something changes in one of the user’s subaccounts, the Overview should update quickly enough that it feels current. The user should be able to tell at a glance if a given subaccount has new activity. That means each slot should be able to show a **verse-aware notification signal**. Different verses may signal change differently: some may use a red dot, some may use a numeric badge, some may later use an icon-style indicator. The Overview should support that level of verse-specific signal identity instead of forcing one universal badge style on everything.

The **panel system** inside the right-side renderer block is crucial. When a subaccount is selected, a small island-style navigation strip appears at the bottom of the renderer block. This strip is per-verse. Different verses may expose different panels. For now, because Aesthetic Verse is the only fully operational verse, the Aesthetic Verse implementation is the strongest required case. For Aesthetic Verse, the renderer should expose at least:

* **Profile**
* **Activity**

Messages are not the responsibility of the Overview renderer. Verse messaging belongs to the **Messages section / Look Into system**, not here.

For **Aesthetic Verse Profile** inside Overview, the renderer should allow the user to browse their own subaccount profile and content in a compact way. They should be able to scroll the profile and inspect their own posts from Main. When a post is clicked, it should expand into a focused post/detail view inside the renderer block, in a one-row style similar to how Instagram expands a selected post, with comments expanding downward.

For **Aesthetic Verse Activity** inside Overview, the renderer should show the user’s activity/notification feed for that subaccount in a compact but still functional way. It should support unread/read behavior, marking read, and prompting the user to enter the verse if they click an activity that needs deeper action. The renderer should not be a fake static preview; it should be a real compact activity surface.

The Overview must also support **subaccount control-plane actions**. It should let the user:

* see which subaccounts are active
* see which are default/pinned/deactivated
* reorder which subaccounts occupy the five visible slots
* open overflow for additional subaccounts
* select a subaccount into the renderer block
* deactivate a subaccount from the renderer-side controls
* see deactivated status clearly (for example with a red indicator)

Hard delete is not the standard user path here. Deactivate is the normal exposed control.

Visually, the Overview should not look like a boxed-in dashboard panel. The slot constellation should sit on an **open black field**, not inside a blue-framed card. The current “Overview Cockpit” title block is not meant to dominate the layout; the slot field and renderer block should occupy that vertical space instead. The left side should feel like a spatial orbit system, and the right side should feel like a real viewer surface. The layout is not supposed to read like “two cards in a grid.” It is supposed to read like a **control cockpit**.

The Overview should also gracefully support unfinished verses. Not every verse is fully operational yet, so the system must support:

* rich verse-native rendering where available
* metadata-driven fallback rendering where partial data exists
* safe generic fallback widgets where verse-specific rendering is not yet mature

That fallback behavior should preserve the structure of the Overview without blocking the entire feature because some verses are incomplete.

In short, Claude should audit the Overview against this product truth:

**Overview is supposed to be a live-ish, verse-aware, subaccount constellation and command deck that lets the user monitor all subaccounts, inspect their own subaccount data, switch panel views per verse, see activity signals quickly, and use the right-side renderer as a compact Main-side viewer for their verse identities. It is not supposed to be a standard dashboard, a stats card, or a generic details pane.**
