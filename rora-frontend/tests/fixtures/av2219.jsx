// Release 2.2.19 laptop fixture: the core aesthetic card per aesthetic, the shared card, and the whole phone tracker,
// rendered with mocked data only (no network). Serve with `npx vite --config tests/fixtures/av2219.vite.mjs`.
import { createRoot } from "react-dom/client";
import { Toaster } from "react-hot-toast";
import { VerseContext } from "../../src/verseContext.js";
import AestheticPhoneTracker from "../../src/verses/aestheticPhone/AestheticPhoneTracker.jsx";
import TrackerCoreCard from "../../src/verses/aestheticPhone/TrackerCoreCard.jsx";
import { buildTrackerDisplay } from "../../src/verses/aestheticTrackerDisplay.js";
import { AESTHETIC_THEMES } from "../../src/verses/aestheticThemeMap.js";
import { nativeSessionBoundary } from "../../src/platform/sessionBoundary.js";
import axios from "../../src/axios.jsx";
import "../../src/index.css";
import "../../src/theme/theme.css";
import "../../src/verses/aestheticPhone/verse-aesthetic-phone.css";

if (!import.meta.env.DEV || location.hostname !== "127.0.0.1") throw Error("Local fixture only");
const q = new URLSearchParams(location.search);
const surface = q.get("surface") || "cards";

const PFP = "data:image/svg+xml;utf8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><rect width='40' height='40' fill='#6b4fa0'/><circle cx='20' cy='15' r='8' fill='#f2e6d8'/><path d='M6 40c2-9 8-13 14-13s12 4 14 13z' fill='#f2e6d8'/></svg>");
const THUMB = (hue) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 40'><rect width='30' height='40' fill='hsl(${hue} 60% 35%)'/><circle cx='15' cy='14' r='6' fill='hsl(${hue} 70% 70%)'/></svg>`);

function snapshotFor(key, { state = "formed", evolution = "stable", interactions = 600 } = {}) {
  const theme = AESTHETIC_THEMES[key] || {};
  const ready = state === "formed";
  return {
    revision: 7,
    status: ready ? "ready" : "forming",
    widget: { mayDisplayIdentity: ready },
    metrics: { core: { displayed: ready ? 82 : 40 }, lately: { displayed: 64 } },
    stats: { interactionCount: interactions },
    theme: { accent: theme.accent },
    layers: {
      core: {
        status: ready ? "ready" : "forming",
        identity: { primaryAestheticId: key, label: theme.title || key, confidence: ready ? 0.62 : 0.2 },
        signals: { evolutionStatus: evolution },
        readiness: ready ? null : {
          reason: "not_enough_interactions",
          interactions: { have: Math.min(interactions, 149), need: 150 },
          tasteKeys: { have: 2, need: 2 }, confidence: { have: 0.4, need: 0.34 },
          activeHours: { have: 8, need: 8 }, activeDays: { have: 3, need: 3 },
        },
        stats: { interactionCount: interactions, nonZeroTasteKeys: 3 },
      },
      lately: { status: "ready", identity: { primaryAestheticId: key, label: theme.title || key, confidence: 0.5 }, stats: { interactionCount: 40 } },
      relationship: { alignment: 0.82, state: "aligned" },
    },
  };
}

const people = Array.from({ length: 7 }, (_, i) => ({
  subAccId: 500 + i, username: ["moonlit", "kandi.kid", "velvetbat", "chromeheart", "rawrxd", "softpixel", "neonstar"][i],
  displayName: `Person ${i + 1}`, pfp: PFP, similarity: 0.94 - i * 0.07, bucket: i % 2 ? "nearby" : "core_match",
}));
const posts = Array.from({ length: 5 }, (_, i) => ({ id: 900 + i, image: THUMB(300 + i * 25), topAestheticId: "scene", topAestheticLabel: "Scene Queen", score: 0.9 - i * 0.1 }));

const coreKey = q.get("aesthetic") || "scene";
const trackerState = q.get("state") || "formed";
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async (config) => {
  if (String(config.url).includes("/aesthetic/tracker")) {
    const snapshot = snapshotFor(coreKey, { state: trackerState, interactions: trackerState === "formed" ? 640 : 61 });
    const details = {
      sections: {
        yourAesthetic: { core: { confidence: 0.6, distinctiveness: 0.44, representativeImages: [], insightCards: ["Your core mix is anchored by " + (AESTHETIC_THEMES[coreKey]?.title || coreKey) + "."] },
          lately: { recentPosts: posts, insight: "Lately you are deep in scene." } },
        evolution: { coreTimeline: [], latelyTimeline: [] },
        people: { core: { matches: people }, lately: { matches: people.slice(2) } },
        recommendations: { core: { posts, boards: [], creators: people.slice(0, 5) }, lately: { posts, boards: [], creators: people.slice(1, 6) } },
      },
      sectionAvailability: trackerState === "formed" ? undefined : { evolution: { available: false }, people: { available: false }, recommendations: { available: false } },
    };
    return { data: { ok: true, source: "snapshot", stale: false, tracker: { status: snapshot.status, snapshot, summary: {}, details } }, status: 200, config, headers: {} };
  }
  throw Error(`Fixture forbids ${config.url}`);
};

function Cards() {
  const keys = (q.get("keys") || "goth,scene,y2k,emo,dark_academia,cottagecore,vaporwave,softgirl,coquette,old_money,grunge,minimalist,witchcore,kidcore,cybercore,fairycore").split(",");
  return (
    <div style={{ display: "grid", gap: 14, padding: 16, maxWidth: 420, margin: "0 auto" }}>
      {keys.map((key) => {
        const display = buildTrackerDisplay(snapshotFor(key, { state: q.get("cardState") || "formed", interactions: 61 }));
        return <div key={key} data-card={key}><TrackerCoreCard display={display} variant={q.get("variant") || "tracker"} owner={q.get("variant") === "shared" ? { name: "Alex", pfp: PFP } : null} /></div>;
      })}
    </div>
  );
}

function Tracker() {
  const context = {
    emitIntent: (x) => console.log("intent", x?.type), verseId: null, verseName: "aesthetics",
    userSubAccount: { id: 9001, versetype: "aesthetics", acc_settings: {} }, currentUserRole: "owner", ownerUserId: 1,
    verseActor: { role: "owner" }, verseRuntime: { userId: 1, subaccountId: 9001, verseId: null, verseType: "aesthetics" },
    routeState: {}, verseRooms: [], rawPayload: {}, recipeState: {}, verseSettings: { tracker: { autoRefresh: false } },
    refreshVerseRooms: async () => [], patchUserSubAccount: () => {},
  };
  return (
    <VerseContext.Provider value={context}>
      <div className="rora-verse-runtime is-phone" data-archetype="aesthetic" style={{ minHeight: "100dvh" }}>
        <AestheticPhoneTracker onClose={() => console.log("close")} />
      </div>
    </VerseContext.Provider>
  );
}

createRoot(document.getElementById("root")).render(<>{surface === "tracker" ? <Tracker /> : <Cards />}<Toaster /></>);
