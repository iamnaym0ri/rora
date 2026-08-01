# Switchboard channel data, media, GIF, and empty-state implementation report

Date: 2026-07-29

## Outcome

This pass completes the requested Switchboard presentation and minimum
channel-data behavior:

- the dynamic channel label beside the Verse title now baseline-aligns with the
  title;
- stage, Floor-wall, context-dock, and GIF-picker empty states center on both
  axes;
- canonical message rows and channel-card stream rows use larger avatar tiles;
- the stage is one continuous, chrome-free message field rather than a stack of
  message cards;
- `media` channels require a verified image attachment before the mounted
  Switchboard composer can send;
- canonical non-media and unknown legacy channel kinds require text before send;
- the existing Main GIF picker is available inside the Switchboard input beside
  the attachment control;
- selected GIFs enter the existing private Channel Hub attachment
  stage/inspect/commit path instead of creating a second sender;
- committed images render inline with the Main-chat media proportions, while
  documents render as compact Main-style file rows.

## Fixed

### Title baseline

`switchboard.mast.css` changes the mast identity and dynamic context row from
center alignment to baseline alignment. The slash/channel label now sits at the
base of the large Verse title.

### Centered empty states

- `switchboard.stage.css`: the scroll viewport is a filling flex column and the
  message-list empty state fills it with `place-items: center`.
- `switchboard.wall.css`: the no-readable-channels state fills the wall below
  its title and centers its message.
- `switchboard.context.css`: the context body is a filling flex column and
  People/Material/Reference empty states fill and center within it.
- Switchboard-scoped GIF-modal CSS centers loading, no-results, unavailable, and
  error states within the picker.

The full status panel and Floor home were already centered and remain so.

### Larger sender faces and continuous streams

- canonical stage messages now use a 40 px `lg` avatar tile with a matching
  42 px gutter;
- channel-card activity faces increase from 15 px to 20 px;
- the channel-card stream row token increases from 19 px to 24 px so the larger
  face does not clip;
- the stage message list uses zero inter-row gap, transparent backgrounds, and
  no per-message border, preserving one Discord-like conversation field.

No profile-media URL was introduced. Switchboard still follows its safe
deterministic-avatar contract; only the visible tile size changed.

### Channel data-shape minimum

`channelComposerRequirements.js` owns the small, pure mapping:

- `media` -> image attachment required;
- `talk`, `announcement`, `contribution`, `notes`, legacy/custom kinds -> text
  required.

The Send button and Enter-to-send path share the same requirement result.
Media-channel file input is restricted to the supported image MIME types, and a
non-image selection is rejected before staging. The server continues to verify
the selected file's actual MIME/signature through the existing attachment
inspection path.

### Existing GIF architecture in Switchboard

`SwitchboardComposerFrame.jsx` mounts Main's existing `GifPickerModal` and adds
its `ImagePlay` access button beside the plus attachment button inside the input
field.

`gifProviderClient.js` converts the selected provider result into a browser
`File`. `useReliableComposer.js` then forwards that file to the same
controller-owned `selectFiles` event used by ordinary attachments. It checks
that the channel scope did not change during the provider download before
staging.

This preserves:

- the existing GIPHY search/trending endpoints;
- the one-file, 10 MiB reliable attachment limit;
- private staging and server content inspection;
- the existing idempotent reliable-send action;
- one canonical message stream.

### Inline private images and files

The existing Channel Hub attachment read projection still exposes no signed
URL. `attachmentAccessController.js` now supports an inline-image preview
operation that:

1. obtains the existing authorized, short-lived capability;
2. consumes it immediately into image bytes;
3. creates a local `blob:` URL for rendering;
4. stores no signed URL in observable state;
5. aborts/revokes the preview when its message leaves the stream or the Verse
   attachment owner unmounts.

Documents remain deliberate-open controls. Images can be clicked to use the
existing deliberate-open behavior in a new tab.

## Partially fixed

Channel-kind data-shape enforcement is complete for every send initiated by the
mounted Switchboard composer. It is not yet an authoritative backend policy:
a custom client calling the reliable-send endpoint directly could still submit
text-only content to a media channel. This matches the requested “bare minimum”
scope while leaving deeper logical rules/permissions for the later authority
pass.

GIF conversion relies on the provider media host allowing the browser to fetch
the selected asset. Failure is bounded and visible (“That GIF couldn't be
attached”), but a future server-owned media import/proxy would remove that
provider-CORS dependency.

## Deferred

- backend-enforced per-channel content schema, including an atomic check that a
  media-channel attachment stage is server-verified as `media_class=image`;
- richer per-kind schemas beyond the current canonical image/text split;
- real profile-picture URLs in Switchboard messages/cards, which require a
  separate safe projection contract rather than presentation inference.

## Audit mismatch

No product-contract mismatch was found for the five canonical Switchboard
channel kinds. The repository currently defines semantic kinds, not an
independent configurable “data types” array, so this pass maps those canonical
kinds to the requested minimum image/text shapes.

## Verification

Passed:

- all `runtime/send/__tests__/*.mjs` contracts;
- all `switchboard/__tests__/*.mjs` contracts;
- focused ESLint on every changed JS/JSX runtime and presentation file;
- `npm --prefix rora-frontend run build`.

The production build succeeds. The malformed CSS-comment warning previously
caused by `--rora-bg-*/--rora-font-*` in `verse-reader.css` was corrected; the
remaining output is only the repository's existing large-chunk advisory.

