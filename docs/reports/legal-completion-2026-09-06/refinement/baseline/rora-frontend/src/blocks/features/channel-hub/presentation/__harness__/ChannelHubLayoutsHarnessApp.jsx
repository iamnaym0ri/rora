// Channel Hub alternative layouts — FIXTURE-ONLY harness.
//
// TEST-ONLY. Not a production route; not imported by src/main.jsx; its HTML page
// is not a `vite build` input, so nothing here can reach the production bundle.
//
// It mounts the REAL `ChannelHubPresentationHost` against the SAME R1B fixture
// scenes the canonical Switchboard harness uses, and adds one development-only
// control: a three-option layout selector.
//
// The selector is deliberately plain. It is NOT a Creator V2 control and must
// never become production authority:
//   · it lives only in this harness;
//   · it passes a semantic layout id as a PROP to the stable host;
//   · it writes nothing — no database, no Config Core, no localStorage, no
//     sessionStorage, no cookie, no URL/query parameter, no Design Studio;
//   · switching it issues ZERO Channel Hub requests (this harness makes no
//     network call at all) and does not remount the host, so the selected
//     channel, the Floor state, the open context surface and the composer draft
//     all survive the switch;
//   · it also offers an intentionally INVALID id, so the fail-closed typed
//     unavailable surface can be exercised.

import { useCallback, useMemo, useRef, useState } from "react";

import ChannelHubPresentationHost from "../ChannelHubPresentationHost.jsx";
import { CHANNEL_HUB_LAYOUT_ENTRIES, CHANNEL_HUB_CANONICAL_LAYOUT } from "../channelHubLayoutRegistry.js";
import { channelHubPresentationStyle } from "../../runtime/channelHubPresentationTokens.js";
import { buildHarnessScenes } from "../../switchboard/__harness__/harnessScenes.js";
import "./layoutsHarness.css";

const INVALID_LAYOUT_ID = "channel_hub.layout.not_registered.v1";

const VIEWPORTS = {
  1440: { w: 1440, h: 900, label: "1440 · desktop" },
  1280: { w: 1280, h: 820, label: "1280 · compact desktop" },
  1024: { w: 1024, h: 768, label: "1024 · tablet" },
  768: { w: 768, h: 1024, label: "768 · tablet portrait" },
  zoom_200: { w: 640, h: 800, label: "640 @200% zoom · TABLET band" },
  390: { w: 390, h: 844, label: "390 · phone" },
  320: { w: 320, h: 568, label: "320 · small phone" },
};

// The fixture-only design binding hook, identical in mechanism to the canonical
// harness: an evidence run injects an ALREADY-RESOLVED presentation map on
// `window.__DS_R5_HARNESS_PRESENTATION__` and it is fed through the SAME
// production projection module and the SAME `designStyle` prop the real runtime
// uses. Absent means UNBOUND.
function harnessDesignStyle() {
  if (typeof window === "undefined") return null;
  return channelHubPresentationStyle(window.__DS_R5_HARNESS_PRESENTATION__ || null);
}

function readParams() {
  const p = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  return {
    scene: p.get("scene"),
    vp: p.get("vp"),
    layout: p.get("layout"),
    chrome: p.get("chrome") !== "0",
  };
}

/**
 * FIXTURE-ONLY synthetic scenes, composed here rather than in the shared scene
 * catalogue so no canonical fixture contract changes.
 *
 * The blueprint's board 10 is "offline WITH cached rows" — the recon recorded
 * (D-3) that the shared offline fixture proves the status only and carries no
 * wall rows, which is exactly the case that cannot show whether a layout keeps
 * its cached community visible while disconnected. This composes that case from
 * two existing scenes: a populated wall + stage, with the offline network state.
 * No new envelope shape and no fabricated content is introduced.
 */
/**
 * A FIXTURE self-profile descriptor, so the layouts' "You" region can be
 * reviewed and certified. Production supplies `null` for it — a layout has no
 * authority to resolve the viewer's subaccount, so the entry is honestly ABSENT
 * there rather than dead. This is the same shape `inviteControl` already uses.
 */
function fixtureSelfProfileControl(props) {
  const subaccountId = props?.people?.members?.[0]?.subaccountId;
  if (!props?.domain?.verseId || !subaccountId) return null;
  return {
    truth: "real",
    label: "Your profile",
    action: {
      intent: "open_profile",
      target: { verseId: props.domain.verseId, subaccountId },
    },
  };
}

function withSyntheticScenes(rows) {
  const withSelf = rows.map((row) => (row.props
    ? { ...row, props: { ...row.props, selfProfileControl: fixtureSelfProfileControl(row.props) } }
    : row));
  const populated = withSelf.find((row) => row.id === "SB-CORE-OWNER-NORMAL-1440");
  const offline = withSelf.find((row) => row.id === "SB-NET-OFFLINE");
  const ownerEmpty = withSelf.find((row) => row.id === "SB-CORE-FIRST-ENTRY-OWNER-EMPTY");
  const visitorEmpty = withSelf.find((row) => row.id === "SB-CORE-FIRST-ENTRY-VISITOR-SPARSE");
  if (!populated || !offline || !ownerEmpty || !visitorEmpty) return withSelf;
  const sample = populated.props?.wall?.rooms?.[0]?.channels?.[0] || null;
  const withActivityCount = (base, count) => ({
    ...base,
    network: { ...base.network, state: "ready" },
    wall: {
      ...base.wall,
      rooms: (base.wall?.rooms || []).map((room, roomIndex) => ({
        ...room,
        channels: (room.channels || []).map((channel, channelIndex) => (
          roomIndex === 0 && channelIndex === 0 && sample
            ? {
                ...channel,
                latest: sample.latest,
                recent: count === 1
                  ? (sample.latest ? [sample.latest] : [])
                  : (sample.recent || []).slice(-count),
                activityAt: sample.activityAt || sample.latest?.createdAt || null,
              }
            : channel
        )),
      })),
    },
  });
  return [
    ...withSelf,
    {
      id: "CHX-OFFLINE-WITH-CACHED-ROWS",
      title: "Offline WITH cached rows (board 10 / D-3)",
      group: "network",
      reference: false,
      props: {
        ...populated.props,
        network: { ...offline.props.network, state: "offline" },
        composerState: offline.props.composerState || populated.props.composerState,
      },
    },
    {
      id: "CHX-FIRST-OWNER-ONE",
      title: "First-entry owner · one real activity",
      group: "activation",
      reference: false,
      props: withActivityCount(ownerEmpty.props, 1),
    },
    {
      id: "CHX-FIRST-VISITOR-ONE",
      title: "First-entry visitor · one real activity",
      group: "activation",
      reference: false,
      props: withActivityCount(visitorEmpty.props, 1),
    },
    {
      id: "CHX-FIRST-OWNER-TWO",
      title: "First-entry owner · two real activities",
      group: "activation",
      reference: false,
      props: withActivityCount(ownerEmpty.props, 2),
    },
    {
      id: "CHX-FIRST-VISITOR-TWO",
      title: "First-entry visitor · two real activities",
      group: "activation",
      reference: false,
      props: withActivityCount(visitorEmpty.props, 2),
    },
  ];
}

export default function ChannelHubLayoutsHarnessApp() {
  const scenes = useMemo(
    () => withSyntheticScenes(buildHarnessScenes().filter((row) => !row.reference)),
    [],
  );
  const init = useMemo(readParams, []);
  const [sceneId, setSceneId] = useState(
    init.scene && scenes.some((s) => s.id === init.scene) ? init.scene : scenes[0].id,
  );
  const [vp, setVp] = useState(VIEWPORTS[init.vp] ? init.vp : "1440");
  // The id is passed through VERBATIM — the harness never sanitises it. Only the
  // registry decides what is mountable, so an unknown id exercises the real
  // fail-closed decision instead of a harness-side fallback.
  const [layoutId, setLayoutId] = useState(() => init.layout || CHANNEL_HUB_CANONICAL_LAYOUT);
  const [chrome] = useState(init.chrome);
  const [log, setLog] = useState([]);
  // Counts renders of the mounted host WITHOUT remounting it, so a layout switch
  // can be shown to re-arrange rather than reconstruct.
  const mountCountRef = useRef(0);

  const row = scenes.find((s) => s.id === sceneId) || scenes[0];
  const view = VIEWPORTS[vp];
  const designStyle = useMemo(harnessDesignStyle, []);

  const record = useCallback((kind, payload) => {
    // Fixture handlers RECORD only — no effect, no success mutation, no request.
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
    <div className="chxh">
      <div className="chxh-watermark" aria-hidden="true">FIXTURE_ONLY — NOT PRODUCTION UI</div>

      {chrome && (
        <header className="chxh-bar">
          <strong className="chxh-brand">Channel Hub layouts · fixture viewer</strong>

          <label className="chxh-field">
            <span>Layout</span>
            <select
              value={layoutId}
              data-testid="chxh-layout"
              onChange={(e) => setLayoutId(e.target.value)}
            >
              {CHANNEL_HUB_LAYOUT_ENTRIES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}{entry.canonical ? " (canonical)" : ""}
                </option>
              ))}
              <option value={INVALID_LAYOUT_ID}>— unregistered id (fail-closed) —</option>
            </select>
          </label>

          <label className="chxh-field">
            <span>Scene</span>
            <select value={sceneId} data-testid="chxh-scene" onChange={(e) => { setSceneId(e.target.value); setLog([]); }}>
              {grouped.map(([group, list]) => (
                <optgroup key={group} label={group}>
                  {list.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="chxh-field">
            <span>Viewport</span>
            <select value={vp} data-testid="chxh-viewport" onChange={(e) => setVp(e.target.value)}>
              {Object.entries(VIEWPORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>

          <span className="chxh-meta" data-scene={row.id} data-vp={vp} data-layout={layoutId}>
            {row.group} · {row.title}
          </span>
        </header>
      )}

      <main className="chxh-stage">
        <div
          id="chx-frame"
          className="chxh-frame"
          style={{ width: `${view.w}px`, height: `${view.h}px` }}
          data-scene={row.id}
          data-viewport={vp}
          data-layout={layoutId}
        >
          <ChannelHubPresentationHost
            {...row.props}
            layoutId={layoutId}
            designStyle={designStyle}
            onIntent={(action) => record("intent", action)}
            onMarkChannelRead={(action, channelId) => record("mark_read", { ...action, channelId })}
            onOpenCommand={() => record("open_command", { note: "opens the shared universal Command Panel (owned elsewhere)" })}
          />
        </div>
      </main>

      {chrome && (
        <aside className="chxh-log" aria-label="Recorded intents">
          <p className="chxh-log-title">
            Recorded intents ({log.length}) — no effect · host renders: {(mountCountRef.current += 1)}
          </p>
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
