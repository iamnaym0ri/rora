// Channel Hub Profile Overlay — FIXTURE_ONLY harness.
//
// TEST-ONLY. Reached only from `profile-harness.html`, which is not a
// `vite build` input. It renders the REAL overlay against deterministic scenes
// so responsive, accessibility and state evidence measures production
// presentation rather than a mock of it.

import { useEffect, useMemo, useState } from "react";
import ChannelHubProfileOverlay from "../ChannelHubProfileOverlay.jsx";
import { PROFILE_SCENES, PROFILE_SCENE_KEYS } from "./profileScenes.js";
import { summarizeDraft } from "../profileDraft.js";

function readSceneFromLocation() {
  if (typeof window === "undefined") return PROFILE_SCENE_KEYS[0];
  const requested = new URLSearchParams(window.location.search).get("scene");
  return PROFILE_SCENE_KEYS.includes(requested) ? requested : PROFILE_SCENE_KEYS[0];
}

export default function ProfileHarnessApp() {
  const [sceneKey, setSceneKey] = useState(readSceneFromLocation);
  const [actionPending, setActionPending] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  // The harness drives edit mode with a REAL draft through the REAL draft
  // module, so the evidence measures production behaviour rather than a mock
  // of it. Only the transport is absent.
  const [draft, setDraft] = useState({});
  const [editing, setEditing] = useState(false);
  const scene = PROFILE_SCENES[sceneKey];

  useEffect(() => {
    setActionPending(null);
    setActionNotice(null);
    setDraft({});
    setEditing(!!scene?.startEditing);
  }, [sceneKey, scene]);

  const editApi = useMemo(() => ({
    enter: () => setEditing(true),
    leave: () => { setEditing(false); setDraft({}); },
    setField: (field, value) => setDraft((prior) => ({ ...prior, [field]: value })),
    resetAll: () => setDraft({}),
    save: () => {},
    retry: () => {},
    reload: () => {},
    keepEditing: () => {},
    uploadPicture: () => {},
    media: {},
  }), []);

  const snapshot = useMemo(() => {
    const base = scene.snapshot;
    if (!editing || !base.view) return { ...base, draft: {}, dirtyFields: [], dirtyGroups: [], fieldErrors: {}, isDirty: false, canSave: false, isEditing: false };
    const summary = summarizeDraft({ view: base.view, draft });
    return {
      ...base,
      state: scene.editState || (summary.isDirty ? "ready_edit_dirty" : "ready_edit_clean"),
      draft,
      dirtyFields: summary.dirtyFields,
      dirtyGroups: summary.dirtyGroups,
      fieldErrors: summary.errors,
      isDirty: summary.isDirty,
      canSave: summary.canSave,
      saveError: scene.saveError || null,
      conflictRevision: scene.conflictRevision ?? null,
      isEditing: true,
    };
  }, [scene, editing, draft]);

  return (
    <div className="ph-root">
      {/* A real page behind the overlay so background inertness and the
          backdrop are visible in evidence frames. */}
      <div className="ph-behind" data-testid="harness-background">
        <h1>Channel Hub — fixture surface</h1>
        <p>This text sits behind the modal and must be inert while it is open.</p>
        <button type="button" data-testid="behind-button">Background control</button>
      </div>

      <nav className="ph-scenes" data-testid="scene-picker">
        {PROFILE_SCENE_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            data-scene={key}
            data-active={key === sceneKey ? "true" : "false"}
            onClick={() => setSceneKey(key)}
          >
            {PROFILE_SCENES[key].label}
          </button>
        ))}
      </nav>

      <ChannelHubProfileOverlay
        key={sceneKey}
        snapshot={snapshot}
        edit={editApi}
        onClose={() => {}}
        onAction={(action) => {
          setActionPending(action.id);
          setActionNotice(null);
          window.setTimeout(() => {
            setActionPending(null);
            setActionNotice({ tone: "polite", word: "DONE", text: `${action.label} completed.` });
          }, 120);
        }}
        actionPending={actionPending}
        actionNotice={actionNotice}
        triggerElement={null}
      />
    </div>
  );
}
