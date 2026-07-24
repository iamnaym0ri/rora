// Channel Hub Switchboard — FIXTURE-ONLY composer preview harness (R4B §23).
//
// TEST-ONLY. Not a production route; not imported by src/main.jsx; loaded only
// by switchboard-composer-harness.html (a dev-server page, NOT a `vite build`
// input). Renders the real R4B composer / stage / message-list components
// against the deterministic §15 composer scenes. Makes NO network/API/auth
// call — all actions are recorded no-ops. Deterministic scene/viewport
// selection via URL params (?scene=<id>&vp=<viewport>&chrome=0) for screenshots.

import { useCallback, useMemo, useState } from "react";
import SwitchboardComposerFrame from "../SwitchboardComposerFrame.jsx";
import SwitchboardMessageList from "../SwitchboardMessageList.jsx";
import { composerScenes } from "../../contracts/fixtures/composerScenes.js";
import "../switchboard.tokens.css";
import "../switchboard.shell.css";
import "../switchboard.stage.css";
import "../switchboard.states.css";
import "./harness.css";

const VIEWPORTS = {
  1440: { w: 1440, h: 900, label: "1440 · desktop" },
  1280: { w: 1280, h: 860, label: "1280 · compact desktop" },
  1024: { w: 1024, h: 800, label: "1024 · compact/overlay" },
  768: { w: 768, h: 900, label: "768 · live ribbon" },
  390: { w: 390, h: 780, label: "390 · phone" },
  320: { w: 320, h: 720, label: "320 · small phone" },
  zoom_200: { w: 640, h: 820, label: "200% zoom (phone-equivalent)" },
};

const NOOP_ACTIONS = Object.freeze({
  changeDraft: () => {}, setReply: () => {}, send: () => {}, retry: () => {},
  cancel: () => {}, abandon: () => {}, selectFiles: () => {}, removeAttachment: () => {}, retryAttachment: () => {},
});

function readParams() {
  const p = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  return { scene: p.get("scene"), vp: p.get("vp"), chrome: p.get("chrome") !== "0" };
}

function StageWithAttachment({ scene, accessState }) {
  return (
    <div className="sbw sbw-stage sbw-stage-channel" aria-label="Fixture stage">
      <div className="sbw-stage-scroll">
        <SwitchboardMessageList
          messages={scene.stage.messages}
          nowMs={0}
          onOpenAttachment={() => {}}
          accessState={accessState || scene.accessState || {}}
        />
      </div>
    </div>
  );
}

function SceneBody({ scene, noopOpen }) {
  if (scene.kind === "stage" && scene.stage) return <StageWithAttachment scene={scene} />;
  if (scene.id === "24_attachment_access_states") {
    return (
      <div className="sbwh-pair">
        <div><p className="sbwh-pair-tag">loading</p><StageWithAttachment scene={scene} accessState={scene.accessState} /></div>
        <div><p className="sbwh-pair-tag">error</p><StageWithAttachment scene={scene} accessState={scene.altAccessState} /></div>
      </div>
    );
  }
  if (scene.kind === "flow" && (scene.composerA || scene.before)) {
    const a = scene.composerA || scene.before;
    const b = scene.composerB || scene.after;
    return (
      <div className="sbwh-pair">
        <div><p className="sbwh-pair-tag">{scene.composerA ? "channel A" : "before switch"}</p>
          <div className="sbw sbw-stage-foot"><SwitchboardComposerFrame composer={a} actions={NOOP_ACTIONS} channelName="general" /></div></div>
        <div><p className="sbwh-pair-tag">{scene.composerB ? "channel B" : "after switch"}</p>
          <div className="sbw sbw-stage-foot"><SwitchboardComposerFrame composer={b} actions={NOOP_ACTIONS} channelName="ideas" /></div></div>
      </div>
    );
  }
  if (scene.composer) {
    return (
      <div className="sbw sbw-stage-foot">
        <SwitchboardComposerFrame composer={scene.composer} actions={{ ...NOOP_ACTIONS, send: noopOpen }} channelName="general" />
      </div>
    );
  }
  return <p className="sbwh-reference-note">{scene.note || "Flow scene — exercised in the browser suite."}</p>;
}

export default function ComposerHarnessApp() {
  const scenes = composerScenes;
  const init = useMemo(readParams, []);
  const [sceneId, setSceneId] = useState(init.scene && scenes.some((s) => s.id === init.scene) ? init.scene : scenes[0].id);
  const [vp, setVp] = useState(VIEWPORTS[init.vp] ? init.vp : "1440");
  const [chrome] = useState(init.chrome);
  const [log, setLog] = useState(0);

  const row = scenes.find((s) => s.id === sceneId) || scenes[0];
  const view = VIEWPORTS[vp];
  const noopOpen = useCallback(() => setLog((n) => n + 1), []);

  return (
    <div className="sbwh">
      <div className="sbwh-watermark" aria-hidden="true">FIXTURE_ONLY — NOT PRODUCTION UI</div>
      {chrome && (
        <header className="sbwh-bar">
          <div className="sbwh-bar-left">
            <strong className="sbwh-brand">Switchboard R4B · composer fixture viewer</strong>
            <label className="sbwh-field"><span>Scene</span>
              <select value={sceneId} onChange={(e) => { setSceneId(e.target.value); setLog(0); }}>
                {scenes.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}
              </select>
            </label>
            <label className="sbwh-field"><span>Viewport</span>
              <select value={vp} onChange={(e) => setVp(e.target.value)}>
                {Object.entries(VIEWPORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
          </div>
          <div className="sbwh-bar-right"><span className="sbwh-meta" data-scene={row.id} data-vp={vp}>{row.title}</span></div>
        </header>
      )}
      <main className="sbwh-stage">
        <div className="sbwh-frame-meta" data-scene={row.id} data-viewport={vp}><code>{row.id}</code> · <code>{view.label}</code> · sends recorded: {log}</div>
        <div id="sbw-frame" className="sbwh-frame" style={{ width: `${view.w}px`, height: `${view.h}px` }} data-scene={row.id} data-viewport={vp}>
          <SceneBody scene={row} noopOpen={noopOpen} />
        </div>
      </main>
    </div>
  );
}
