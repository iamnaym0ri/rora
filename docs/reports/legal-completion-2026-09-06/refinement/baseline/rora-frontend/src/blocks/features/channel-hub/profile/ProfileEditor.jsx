// Channel Hub Profile Overlay — integrated editing.
//
// Editing is the profile revealing its own construction, not a hand-off to
// another surface. There is no separate editor, no settings route, and no
// second overlay: the same plate widens, the left column becomes a LIVE preview
// rendered through the very components another member would see, and the right
// becomes a four-group inspector.
//
// Two composition models, one draft:
//   ≥1024  preview + inspector, tabbed
//   ≤1023  a purpose-built stacked model — compact head, Preview|Edit segment,
//          ordered accordions, one open at a time, save bar pinned above the
//          keyboard. The desktop inspector is NEVER squeezed into a narrow
//          viewport.

import { useEffect, useId, useMemo, useState } from "react";

import { EDITABLE_FIELD } from "./profileContract.js";
import { EDIT_GROUP, GROUP_LABEL, effectiveOf, previewView } from "./profileDraft.js";
import {
  AboutGroup,
  CanvasGroup,
  IdentityGroup,
  MusicGroup,
  ProfileSaveBar,
} from "./profileEditParts.jsx";
import {
  ProfileBannerBand,
  ProfileCanvasLayer,
  ProfileFacts,
  ProfileIdentityBlock,
  ProfileMusicPanel,
  ProfileVoice,
  StatusStrip,
} from "./profileParts.jsx";

const GROUP_ORDER = [EDIT_GROUP.IDENTITY, EDIT_GROUP.ABOUT, EDIT_GROUP.MUSIC, EDIT_GROUP.CANVAS];

// Which groups this actor may actually see, derived from the SERVER's field
// list. A group with no granted field simply does not exist for them.
function availableGroups(editableFields) {
  const set = new Set(editableFields);
  return GROUP_ORDER.filter((group) => {
    if (group === EDIT_GROUP.IDENTITY) {
      return set.has(EDITABLE_FIELD.DISPLAY_NAME) || set.has(EDITABLE_FIELD.AVATAR) || set.has(EDITABLE_FIELD.BANNER);
    }
    if (group === EDIT_GROUP.ABOUT) return set.has(EDITABLE_FIELD.BIO);
    if (group === EDIT_GROUP.MUSIC) return set.has(EDITABLE_FIELD.MUSIC);
    return set.has(EDITABLE_FIELD.CANVAS);
  });
}

function useIsNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(max-width: 1023px)");
    const sync = () => setNarrow(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return narrow;
}

/**
 * The live preview — the draft exactly as another member would see it.
 *
 * `scrollable` is the stacked model's instance, which is a real region a member
 * reads. It is a scroll container, so it must be reachable by keyboard or there
 * is content only a mouse can get to. The desktop instance is the opposite
 * case: it lives inside `aria-hidden`, where a tab stop would be a worse
 * violation than the one it fixes, so it takes neither.
 */
function LivePreview({ view, draft, headingId, scrollable = false }) {
  const preview = useMemo(() => previewView({ view, draft }), [view, draft]);
  if (!preview) return null;
  return (
    <div
      className="chpe-preview"
      data-testid="profile-preview"
      {...(scrollable ? { tabIndex: 0, role: "region", "aria-label": "Live preview of your profile" } : {})}
    >
      <ProfileBannerBand
        availability={preview.identity.bannerAvailability}
        descriptor={preview.identity.bannerDescriptor}
      >
        <span className="chpe-tag chpe-tag-float">BANNER</span>
      </ProfileBannerBand>
      <div className="chp-plate">
        <ProfileCanvasLayer paint={preview.appearance.profileBackgroundPaint} />
        <div className="chp-plate-body">
          <ProfileIdentityBlock view={preview} headingId={headingId} />
          <div className="chp-columns">
            <div className="chp-column-voice">
              <ProfileVoice bio={preview.content.bio} availability={preview.content.bioAvailability} />
              <ProfileFacts view={preview} />
            </div>
            <ProfileMusicPanel music={preview.content.music} availability={preview.content.musicAvailability} />
          </div>
        </div>
      </div>
    </div>
  );
}

function GroupBody({ group, view, draftValues, errors, disabled, media, onField, onMedia }) {
  switch (group) {
    case EDIT_GROUP.IDENTITY:
      return (
        <IdentityGroup
          view={view}
          draft={draftValues}
          errors={errors}
          disabled={disabled}
          media={media}
          onField={onField}
          onMedia={onMedia}
        />
      );
    case EDIT_GROUP.ABOUT:
      return <AboutGroup draft={draftValues} errors={errors} disabled={disabled} onField={onField} />;
    case EDIT_GROUP.MUSIC:
      return <MusicGroup draft={draftValues} errors={errors} disabled={disabled} onField={onField} />;
    case EDIT_GROUP.CANVAS:
      return <CanvasGroup draft={draftValues} disabled={disabled} onField={onField} />;
    default:
      return null;
  }
}

export default function ProfileEditor({
  snapshot,
  headingId,
  media,
  onField,
  onMedia,
  onResetAll,
  onCancel,
  onSave,
}) {
  const { view, draft, dirtyFields, dirtyGroups, fieldErrors, canSave, saveError, state } = snapshot;
  const narrow = useIsNarrow();
  const groups = useMemo(() => availableGroups(view?.viewer?.editableFields || []), [view]);
  const [activeTab, setActiveTab] = useState(groups[0] || EDIT_GROUP.IDENTITY);
  const [openAccordion, setOpenAccordion] = useState(groups[0] || EDIT_GROUP.IDENTITY);
  const [narrowMode, setNarrowMode] = useState("edit");
  const tabsId = useId();

  const saving = state === "save_pending";
  // Every write control goes inert the moment authority is lost, while the
  // draft stays visible and copyable.
  const inert = saving || state === "authority_lost";

  // The effective value of every editable field: the draft override where one
  // exists, otherwise the committed value.
  const draftValues = useMemo(() => ({
    displayName: String(effectiveOf(view, draft, EDITABLE_FIELD.DISPLAY_NAME) ?? ""),
    bio: String(effectiveOf(view, draft, EDITABLE_FIELD.BIO) ?? ""),
    music: effectiveOf(view, draft, EDITABLE_FIELD.MUSIC),
    canvas: effectiveOf(view, draft, EDITABLE_FIELD.CANVAS),
    avatar: effectiveOf(view, draft, EDITABLE_FIELD.AVATAR),
    banner: effectiveOf(view, draft, EDITABLE_FIELD.BANNER),
  }), [view, draft]);

  // When a submit is blocked, focus moves to the first invalid field and the
  // block is announced.
  useEffect(() => {
    if (state !== "validating") return;
    const firstInvalid = document.querySelector('.chpe-field[data-invalid="true"] input, .chpe-field[data-invalid="true"] textarea');
    if (firstInvalid) firstInvalid.focus({ preventScroll: false });
  }, [state]);

  const groupProps = {
    view,
    draftValues,
    errors: fieldErrors,
    disabled: inert,
    media,
    onField,
    onMedia,
  };

  const saveBar = (
    <ProfileSaveBar
      dirtyCount={dirtyFields.length}
      canSave={canSave}
      saving={saving}
      saveError={saveError}
      onReset={onResetAll}
      onCancel={onCancel}
      onSave={onSave}
    />
  );

  if (narrow) {
    return (
      <div className="chpe-root" data-model="stacked">
        <div className="chpe-segment chpe-segment-wide" role="group" aria-label="Preview or edit">
          {["preview", "edit"].map((mode) => (
            <button
              key={mode}
              type="button"
              className="chpe-segment-btn"
              data-active={narrowMode === mode ? "true" : "false"}
              onClick={() => setNarrowMode(mode)}
            >
              {mode === "preview" ? "Preview" : "Edit"}
            </button>
          ))}
        </div>

        {narrowMode === "preview" ? (
          <LivePreview view={view} draft={draft} headingId={headingId} scrollable />
        ) : (
          <div className="chpe-accordions">
            {groups.map((group) => {
              const open = openAccordion === group;
              return (
                <section className="chpe-accordion" key={group} data-open={open ? "true" : "false"}>
                  <h3 className="chpe-accordion-head">
                    <button
                      type="button"
                      className="chpe-accordion-btn"
                      aria-expanded={open}
                      aria-controls={`${tabsId}-${group}`}
                      onClick={() => setOpenAccordion(open ? null : group)}
                    >
                      <span>{GROUP_LABEL[group]}</span>
                      {dirtyGroups.includes(group) ? <span className="chpe-dirty">EDITED</span> : null}
                      <span className="chpe-chevron" aria-hidden="true">{open ? "−" : "+"}</span>
                    </button>
                  </h3>
                  <div id={`${tabsId}-${group}`} className="chpe-accordion-body" hidden={!open}>
                    <GroupBody group={group} {...groupProps} />
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {saveBar}
      </div>
    );
  }

  return (
    <div className="chpe-root" data-model="inspector">
      <div className="chpe-split">
        {/* The preview is not a tab stop — it mirrors the inspector, and
            duplicating every control in the tab order would double the
            keyboard journey for no gain. */}
        <div className="chpe-preview-col" aria-hidden="true">
          <LivePreview view={view} draft={draft} headingId={`${headingId}-preview`} />
        </div>

        <div className="chpe-inspector">
          <div className="chpe-tabs" role="tablist" aria-label="Profile sections">
            {groups.map((group) => (
              <button
                key={group}
                type="button"
                role="tab"
                id={`${tabsId}-tab-${group}`}
                aria-selected={activeTab === group}
                aria-controls={`${tabsId}-panel-${group}`}
                className="chpe-tab"
                data-active={activeTab === group ? "true" : "false"}
                onClick={() => setActiveTab(group)}
              >
                {GROUP_LABEL[group]}
                {dirtyGroups.includes(group) ? (
                  <>
                    <span className="chpe-dot" aria-hidden="true" />
                    <span className="chp-sr">(edited)</span>
                  </>
                ) : null}
              </button>
            ))}
          </div>

          {/* The tab strip above stays fixed; only the active panel scrolls, so
              the inspector has exactly one scroll owner and the group controls
              never disappear under a region boundary.

              It carries its own tab stop because it must still be scrollable
              when nothing inside it is: the authority-lost state disables every
              control while deliberately keeping the draft readable, and without
              this the member could see the top of their own text and have no
              keyboard way to reach the rest of it. */}
          <div
            className="chpe-inspector-scroll"
            tabIndex={0}
            role="region"
            aria-label="Profile settings"
          >
            {groups.map((group) => (
              <div
                key={group}
                role="tabpanel"
                id={`${tabsId}-panel-${group}`}
                aria-labelledby={`${tabsId}-tab-${group}`}
                hidden={activeTab !== group}
                className="chpe-panel"
              >
                {activeTab === group ? <GroupBody group={group} {...groupProps} /> : null}
              </div>
            ))}
          </div>
        </div>
      </div>

      {saveBar}
    </div>
  );
}
