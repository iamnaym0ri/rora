// Channel Hub setup checklist — FIXTURE-ONLY harness.
//
// TEST-ONLY. Mounted only by `channel-hub-setup-harness.html`, a dev-server
// page that is NOT a `vite build` input. It performs no network call and writes
// no persistence: every fixture below is a literal, and the one thing it mounts
// is the real component through the real `VerseContext`.
//
// It exists because the parts of this component that are worth checking are the
// parts a unit test cannot see: whether the puck lands clear of the global
// Command launcher, whether the rail is readable over a dark surface, whether a
// step that the server observed as done renders differently from one the owner
// clicked, and whether `rora:owner-setup:reveal` actually brings a dismissed
// checklist back.

import { useMemo, useState } from "react";

import { VerseContext } from "../../../../../verseContext.js";
import ChannelHubSetupChecklist from "../ChannelHubSetupChecklist.jsx";
import "./setupHarness.css";

const TASKS = [
  { key: "create-first-channel", label: "Add a channel of your own", hint: "The starter rooms are a shape, not a plan — add the first channel that is yours.", intent: "OPEN_COMMAND_PANEL", commandId: "owner:create-channel", done: false },
  { key: "post-first", label: "Post the first message", hint: "An empty room reads as abandoned. Say the first thing.", intent: "FOCUS_COMPOSER", commandId: "comms:focus-composer", done: false },
  { key: "set-channel-topic", label: "Give a channel a topic", hint: "One line under the channel name tells members what belongs there.", intent: "OPEN_COMMAND_PANEL", commandId: "owner:edit-channel", done: false },
  { key: "pin-welcome", label: "Pin a welcome", hint: "Pin the message you want every new member to land on.", intent: "OPEN_PINNED_PANEL", commandId: "nav:open-rules", done: false },
  { key: "copy-invite", label: "Create an invite link", hint: "Nobody arrives on their own. Make the link and send it.", intent: "OPEN_COMMAND_PANEL", commandId: "comms:invite", done: false },
];

const SCENES = {
  fresh: {
    label: "Fresh Verse — nothing done",
    setup_progress: TASKS.filter((t) => t.key !== "copy-invite").map((t) => ({ key: t.key, done: false })),
    setup_tasks: [],
  },
  observed: {
    label: "Two steps OBSERVED by the server",
    setup_progress: [
      { key: "create-first-channel", done: true },
      { key: "post-first", done: true },
      { key: "set-channel-topic", done: false },
      { key: "pin-welcome", done: false },
    ],
    setup_tasks: [],
  },
  mixed: {
    label: "Observed + one RECORDED click",
    setup_progress: [
      { key: "create-first-channel", done: true },
      { key: "post-first", done: true },
      { key: "set-channel-topic", done: false },
      { key: "pin-welcome", done: true },
    ],
    setup_tasks: [{ task_key: "copy-invite", completed_at: "2026-08-24T10:00:00.000Z" }],
  },
  finished: {
    label: "All five done — the checklist must disappear",
    setup_progress: TASKS.filter((t) => t.key !== "copy-invite").map((t) => ({ key: t.key, done: true })),
    setup_tasks: [{ task_key: "copy-invite", completed_at: "2026-08-24T10:00:00.000Z" }],
  },
};

export default function ChannelHubSetupHarnessApp() {
  const [sceneKey, setSceneKey] = useState("fresh");
  const [role, setRole] = useState("owner");
  const [log, setLog] = useState([]);
  const scene = SCENES[sceneKey];

  const ctx = useMemo(() => ({
    verseId: 236,
    currentUserRole: role,
    rawPayload: { verse: { name: "My Spot", firstRunTasks: TASKS } },
    verseManifest: { recipe: { key: "channel_hub", firstRunTasks: TASKS } },
    recipeState: { setup_progress: scene.setup_progress, setup_tasks: scene.setup_tasks },
    emitIntent: (intent) => {
      setLog((current) => [
        `${intent.type}  ${JSON.stringify(intent.payload || {})}`,
        ...current,
      ].slice(0, 8));
      return null;
    },
  }), [role, scene]);

  return (
    <VerseContext.Provider value={ctx}>
      <div className="chsh-stage" data-role="setup-harness">
        {/* A stand-in for the global Command launcher, at its real anchor, so
            the puck's clearance can actually be judged. */}
        <div className="chsh-launcher" aria-hidden="true">⌘</div>
        <div className="chsh-fauxchrome">
          <div className="chsh-rail" />
          <div className="chsh-channels" />
          <div className="chsh-stage-body">
            <p>#general</p>
            <p>A stand-in for the Channel Hub stage, so the checklist is judged over the surface it actually covers rather than over an empty page.</p>
          </div>
        </div>

        <aside className="chsh-controls">
          <h1>Setup checklist — FIXTURE_ONLY</h1>
          <label>
            <span>Scene</span>
            <select value={sceneKey} onChange={(event) => setSceneKey(event.target.value)}>
              {Object.entries(SCENES).map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Viewer role</span>
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="owner">owner</option>
              <option value="member">member</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("rora:owner-setup:reveal", { detail: {} }))}
          >
            Fire rora:owner-setup:reveal
          </button>
          <div className="chsh-log">
            <strong>Emitted intents</strong>
            {log.length === 0 ? <em>none yet</em> : log.map((line, index) => <code key={`${line}-${index}`}>{line}</code>)}
          </div>
        </aside>

        <ChannelHubSetupChecklist />
      </div>
    </VerseContext.Provider>
  );
}
