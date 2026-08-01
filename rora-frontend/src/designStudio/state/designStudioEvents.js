// Variant Layer — Design Studio DS-R3 — typed local UI events.
//
// Components emit intent; the draft owner is the only thing that invokes
// authoritative operation generation and validation. Nothing here calls a
// transport, and no event payload is a raw unparsed blob: scopes, targets and
// property coordinates travel as the exact objects the DS-R1 parser accepts.

export const STUDIO_EVENTS = Object.freeze({
  CLOSE_REQUESTED: "studio.closeRequested",
  CLOSED: "studio.closed",

  SECTION_SELECTED: "section.selected",

  PREVIEW_FRAME_CHANGED: "preview.frameChanged",
  PREVIEW_STATE_CHANGED: "preview.stateChanged",
  PREVIEW_RETRY_REQUESTED: "preview.retryRequested",
  COMPARE_TOGGLED: "compare.toggled",

  TARGET_CHANGED: "target.changed",

  OPERATION_SET_REQUESTED: "operation.setRequested",
  OPERATION_DELETE_REQUESTED: "operation.deleteRequested",
  SECTION_RESET_REQUESTED: "section.resetRequested",

  PRESET_SELECTED: "preset.selected",
  PRESET_BASE_SELECTED: "preset.baseSelected",

  HISTORY_UNDO_REQUESTED: "history.undoRequested",
  HISTORY_REDO_REQUESTED: "history.redoRequested",

  DRAFT_DISCARD_REQUESTED: "draft.discardRequested",
  DRAFT_DISCARD_CONFIRMED: "draft.discardConfirmed",
  DRAFT_KEEP_EDITING: "draft.keepEditing",
});

export const STUDIO_EVENT_TYPES = Object.freeze(Object.values(STUDIO_EVENTS));

export function studioEvent(type, payload = {}) {
  if (!STUDIO_EVENT_TYPES.includes(type)) {
    throw new Error(`Unknown Design Studio event: ${String(type)}`);
  }
  return Object.freeze({ type, payload: Object.freeze({ ...payload }) });
}
