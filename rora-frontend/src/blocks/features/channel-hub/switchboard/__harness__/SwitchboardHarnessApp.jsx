// Channel Hub Switchboard — FIXTURE-ONLY visual harness (Phase 4A-R3A).
//
// TEST-ONLY. Not a production route; not imported by src/main.jsx. Renders the
// real R3A components against R1B fixtures. Makes NO network/API/auth call. It
// records emitted intents without mutating fixture data or claiming success,
// carries a permanent FIXTURE_ONLY watermark outside the product frame, and
// supports deterministic scene/viewport selection via URL params for
// screenshots (?scene=<id>&vp=<viewport>&chrome=0).

import { useMemo, useState, useCallback } from "react";
import { SwitchboardShell } from "../index.js";
import { channelHubPresentationStyle } from "../../runtime/channelHubPresentationTokens.js";
import { buildHarnessScenes } from "./harnessScenes.js";
import "./harness.css";

// DS-R5 closure — the fixture-only design binding hook.
//
// The harness never resolves a preset, reads a contract, or knows a coordinate.
// The Playwright evidence run injects an ALREADY-RESOLVED presentation map —
// exactly the `recipeState.presentation.surfaces` shape the server sends — on
// `window.__DS_R5_HARNESS_PRESENTATION__`, and the harness feeds it through the
// SAME production module (`channelHubPresentationStyle`) and the SAME
// `designStyle` prop the real `SwitchboardRuntime` uses. Absent (the default)
// means UNBOUND: the style is null and the accepted presentation renders.
function harnessDesignStyle() {
  if (typeof window === "undefined") return null;
  return channelHubPresentationStyle(window.__DS_R5_HARNESS_PRESENTATION__ || null);
}

const VIEWPORTS = {
  1920: { w: 1920, h: 1080, label: "1920 · truly wide desktop" },
  1600: { w: 1600, h: 900, label: "1600 · four-surface capacity" },
  1440: { w: 1440, h: 900, label: "1440 · desktop" },
  1280: { w: 1280, h: 860, label: "1280 · compact desktop" },
  1024: { w: 1024, h: 800, label: "1024 · tablet" },
  768: { w: 768, h: 900, label: "768 · live ribbon" },
  390: { w: 390, h: 780, label: "390 · phone" },
  320: { w: 320, h: 720, label: "320 · small phone" },
  zoom_200: { w: 640, h: 820, label: "200% zoom (phone-equivalent)" },
};

function readParams() {
  const p = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  return {
    scene: p.get("scene"),
    vp: p.get("vp"),
    chrome: p.get("chrome") !== "0",
  };
}

export default function SwitchboardHarnessApp() {
  const scenes = useMemo(() => buildHarnessScenes(), []);
  const init = useMemo(readParams, []);
  const [sceneId, setSceneId] = useState(init.scene && scenes.some((s) => s.id === init.scene) ? init.scene : scenes[0].id);
  const [vp, setVp] = useState(VIEWPORTS[init.vp] ? init.vp : "1440");
  const [chrome] = useState(init.chrome);
  const [log, setLog] = useState([]);

  const row = scenes.find((s) => s.id === sceneId) || scenes[0];
  const view = VIEWPORTS[vp];
  const designStyle = useMemo(harnessDesignStyle, []);

  const record = useCallback((kind, payload) => {
    // Fixture handlers record only — no effect, no success mutation.
    setLog((prev) => [{ at: prev.length, kind, payload }, ...prev].slice(0, 40));
  }, []);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const s of scenes) {
      if (!map.has(s.group)) map.set(s.group, []);
      map.get(s.group).push(s);
    }
    return [...map.entries()];
  }, [scenes]);

  return (
    <div className="sbwh">
      {/* Watermark — permanent, OUTSIDE the product frame. */}
      <div className="sbwh-watermark" aria-hidden="true">FIXTURE_ONLY — NOT PRODUCTION UI</div>

      {chrome && (
        <header className="sbwh-bar">
          <div className="sbwh-bar-left">
            <strong className="sbwh-brand">Switchboard R3A · fixture viewer</strong>
            <label className="sbwh-field">
              <span>Scene</span>
              <select value={sceneId} onChange={(e) => { setSceneId(e.target.value); setLog([]); }}>
                {grouped.map(([group, list]) => (
                  <optgroup key={group} label={group}>
                    {list.map((s) => (
                      <option key={s.id} value={s.id}>{s.id}{s.reference ? " (reference)" : ""}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="sbwh-field">
              <span>Viewport</span>
              <select value={vp} onChange={(e) => setVp(e.target.value)}>
                {Object.entries(VIEWPORTS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="sbwh-bar-right">
            <span className="sbwh-meta" data-scene={row.id} data-vp={vp}>
              {row.group} · {row.title}
            </span>
          </div>
        </header>
      )}

      <main className="sbwh-stage">
        <div className="sbwh-frame-meta" data-scene={row.id} data-viewport={vp}>
          <code>{row.id}</code> · <code>{view.label}</code>
        </div>
        {row.reference ? (
          <div className="sbwh-reference">
            <p className="sbwh-reference-tag">REFERENCE_ONLY — not a runtime fixture</p>
            <p className="sbwh-reference-note">{row.scene.dockReference?.note}</p>
            <ul>
              {(row.scene.dockReference?.constraints || []).map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        ) : (
          <div
            id="sbw-frame"
            className="sbwh-frame"
            style={{ width: `${view.w}px`, height: `${view.h}px` }}
            data-scene={row.id}
            data-viewport={vp}
          >
            <SwitchboardShell
              {...row.props}
              designStyle={designStyle}
              onIntent={(action) => record("intent", action)}
              onOpenCommand={() => record("open_command", { note: "opens shared universal Command Panel (owned elsewhere)" })}
            />
          </div>
        )}
      </main>

      {chrome && (
        <aside className="sbwh-log" aria-label="Recorded intents">
          <p className="sbwh-log-title">Recorded intents ({log.length}) — no effect</p>
          <ol>
            {log.map((entry) => (
              <li key={entry.at}>
                <code>{entry.kind}</code>{" "}
                {entry.payload?.intent || entry.payload?.note || JSON.stringify(entry.payload?.target || {})}
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  );
}
