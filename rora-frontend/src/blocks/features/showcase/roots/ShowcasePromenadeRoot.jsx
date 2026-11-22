import { canShareRecipeWork } from "../../recipeShare.js";
import ShowcasePhoneHome from "../presentation/ShowcasePhoneHome.jsx";
// EXHIBITION PROMENADE — showcase.layout.promenade.v1
//
// Placement only. Every value, capability, action and piece of transient state
// arrives from the host above layout resolution; this root calls no service,
// owns no runtime state, and derives no permission.
//
// The approved spatial thesis: a 56px lintel is the only standing chrome,
// navigation is a summoned labelled Rooms sheet, one resolved Featured work
// BLEEDS across the stage beside its wall text, and the body of work runs along
// the foot of the stage as a bounded horizontal promenade of aspect-honest
// panels hung from a picture rail. Opening a work replaces the stage in place
// and keeps the promenade as neighbouring context.
//
// Scroll ownership follows the design exactly: the wall is a BOUNDED stage (the
// wall-text column is its only vertical scroller), every room is one ordinary
// vertical canvas, and the promenade/works tracks are bounded horizontal
// scrollers. Exactly one element carries `data-showcase-scroll-owner`.
import { useRef, useState } from "react";
import {
  ArrowRight, DoorOpen, Eye, FolderOpen, Image as ImageIcon, Layers,
  PencilLine, Plus, Send as Share2, Star, User, X,
} from "lucide-react";
import ShowcaseDialog from "../presentation/ShowcaseDialog.jsx";
import ShowcaseWorkTap from "../ShowcaseWorkTap.jsx";
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
import { MobileBottomSheet } from "../../../../main/mobile/MobileOverlayPrimitives.jsx";
import { artistAvatarSrc } from "../showcaseImage.js";
import { ShowcaseReelSteps } from "../presentation/ShowcaseReel.jsx";
import {
  showcaseAbsence,
  showcaseAspectRatio,
  showcaseRefocus,
  showcaseDestinations,
  showcaseStagePhase,
  useShowcaseBands,
  ShowcaseAboutDestination,
  ShowcaseArtwork,
  ShowcaseEmptyBoard,
  ShowcaseLoadMore,
  ShowcaseMaterialsDestination,
  ShowcaseSetupRegion,
  ShowcaseStageGate,
} from "../presentation/ShowcaseLayoutParts.jsx";
import { mediumYearLine } from "../showcaseWork.js";

const ROOM_TITLES = {
  wall: "The wall",
  works: "Works",
  series: "Rooms of work",
  materials: "Studio Materials",
  about: "Artist",
};

function roomTitle(model) {
  if (model.section === "works") return `${model.worksOwnerLabel}Works`;
  if (model.section === "materials") return model.materialsLabel;
  if (model.section === "series" && model.seriesKey !== "all") {
    return model.activeSeriesFacet?.series || model.seriesLabel || "Series room";
  }
  return ROOM_TITLES[model.section] || ROOM_TITLES.wall;
}

function worksInSeries(model, seriesKey) {
  return model.works.filter((work) => work.seriesKey === seriesKey);
}

/* ── one promenade panel: aspect-honest, hung from the rail ────────────────── */
// Refinement list 03 (I1): a double tap stars the work; a single tap opens it.
function PromPanel({ model, work, active }) {
  return (
    <ShowcaseWorkTap
      work={work}
      isPublic={model.isPublic}
      onOpen={model.openWork}
      className="sp-panel"
      data-work-id={work.id}
      aria-current={active ? "true" : undefined}
      style={{ "--sp-ar": showcaseAspectRatio(work) }}
      burstSize={40}
    >
      <ShowcaseArtwork work={work} alt={work.title} icon={18} />
      <span className="sp-cap">
        {active ? <span className="d" aria-hidden="true" /> : null}
        {work.featured && !active ? <Star size={9} strokeWidth={2.4} aria-hidden="true" /> : null}
        <span className="t">{work.title}</span>
      </span>
    </ShowcaseWorkTap>
  );
}

/* ── the promenade band: pinned to the foot of the stage ───────────────────── */
function PromenadeBand({ model, label = "The promenade", link = null, activeId = null }) {
  const works = model.sortedWorks;
  if (!works.length) return null;
  return (
    <section className="sp-prom" data-role="promenade" aria-labelledby="sp-prom-title">
      <div className="sp-picture-rail" aria-hidden="true" />
      <div className="sp-promhd">
        <span id="sp-prom-title">{label}</span>
        <span>
          {works.length} work{works.length === 1 ? "" : "s"}
          {model.seriesKey !== "all" ? " · filtered" : ""}
        </span>
        <span className="sp-sp" />
        {link ? <button type="button" className="sp-lk" onClick={link.on}>{link.label} <ArrowRight size={11} /></button> : null}
      </div>
      <div className="sp-track" tabIndex={0} role="group" aria-label="Works promenade">
        {works.map((work) => (
          <PromPanel key={work.id} model={model} work={work} active={String(work.id) === String(activeId)} />
        ))}
      </div>
    </section>
  );
}

/* ── the persisting facet coordinate, always visible with a one-tap clear ──── */
function FacetChips({ model }) {
  if (!model.seriesFacets.length) return null;
  return (
    <div className="sp-chiprow" role="group" aria-label="Series filter">
      <button type="button" className={`sw-set${model.seriesKey === "all" ? " on" : ""}`} onClick={() => model.selectSeries(null)}>
        All works<span className="ct">{model.stats.works}</span>
      </button>
      {model.seriesFacets.map((facet) => (
        <button
          key={facet.seriesKey}
          type="button"
          className={`sw-set${model.seriesKey === facet.seriesKey ? " on" : ""}`}
          onClick={() => model.selectSeries(facet)}
        >
          {facet.series}<span className="ct">{facet.count}</span>
        </button>
      ))}
    </div>
  );
}

function ActiveFacet({ model }) {
  if (!model.seriesKey || model.seriesKey === "all") return null;
  return (
    <div className="sp-activefacet" data-role="active-facet">
      <span className="sw-lbl">Filtered by series</span>
      <strong>{model.activeSeriesFacet?.series || model.seriesLabel || "Ungrouped"}</strong>
      <button type="button" className="sw-alink" onClick={() => model.selectSeries(null)}><X size={11} /> Clear</button>
    </div>
  );
}

function ArtistSignature({ model }) {
  const name = model.artist?.displayName;
  if (!name) return null;
  return (
    <button type="button" className="sp-sig" onClick={() => model.goSection("about")}>
      <span className="av" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
      <span className="tx"><span className="lbl">Hung by</span><span className="nm">{name}</span></span>
    </button>
  );
}

function FeaturedBody({ model, work }) {
  const meta = [work.medium, work.year, work.series].filter(Boolean).join(" · ");
  return (
    <div className="sp-featbody">
      <span className="sw-seldot"><span className="d" />Featured work</span>
      <h2 className="sp-feat-title">{work.title}</h2>
      {work.statement ? <p className="sp-feat-stmt">{work.statement}</p> : null}
      {meta ? <div className="sp-plaqline">{meta}</div> : null}
      <div className="sp-featacts">
        <button type="button" className="sw-ghostbtn light" data-work-id={work.id} onClick={() => model.openWork(work)}>
          <ArrowRight size={13} /> Approach the work
        </button>
        {canShareRecipeWork(work) ? (
          <button type="button" className="sw-ghostbtn light" onClick={() => void model.shareWork(work)}><Share2 size={13} /> Share</button>
        ) : null}
        {model.canEdit ? (
          <button type="button" className="sw-ghostbtn light" data-focus-key="featured-edit"
            onClick={() => model.openCompose(work, '[data-focus-key="featured-edit"]')}><PencilLine size={13} /> Edit</button>
        ) : null}
      </div>
    </div>
  );
}

/* No lead work, but the collection exists. This is NOT an empty wall, so it
 * reserves no hero-sized void and carries no empty-collection semantics: the
 * stage keeps its prepared architecture and the plaque promotes the room where
 * the collection actually is. */
function NoFeatured({ model }) {
  return (
    <div className="sp-nofeat" data-role="no-featured">
      <span className="sw-lbl"><Star size={11} strokeWidth={2.2} aria-hidden="true" /> No lead work</span>
      <h2>{model.canFeature ? "This wall has no lead work" : "No lead work"}</h2>
      <p>
        {model.canFeature
          ? "One work can lead the stage. Open any work and mark it as the lead; until then the promenade carries the collection."
          : "The artist has not chosen a work to lead the stage. The promenade below carries the collection."}
      </p>
      <div className="acts">
        <button type="button" className="sw-btn sm" onClick={() => model.goSection("works")}>Walk every work</button>
      </div>
    </div>
  );
}

/* ══ THE PREPARED HALL ═══════════════════════════════════════════════════════
 * An empty Promenade is an exhibition hall between shows, not an error page. The
 * architecture that carries it is drawn in CSS from the wall's own line and ink
 * roles: a picture rail, empty frames at numbered hanging positions, and the
 * floor light beneath them. It invents no work, no thumbnail and no count, it
 * takes no pointer, and it is hidden from assistive technology — the honest
 * words sit beside it in the wall text, never inside it. */
const HALL_FRAMES = [
  { key: "portrait", ar: "0.74" },
  { key: "landscape", ar: "1.42" },
  { key: "square", ar: "1" },
  { key: "wide", ar: "1.72" },
  { key: "tall", ar: "0.68" },
];
const HANGING_POSITIONS = ["I", "II", "III", "IV", "V"];

function PromenadeHall({ positions = 3 }) {
  const frames = HALL_FRAMES.slice(0, Math.max(1, Math.min(positions, HALL_FRAMES.length)));
  return (
    <div className="sp-hall" data-role="prepared-hall" data-count={frames.length} aria-hidden="true">
      <span className="light" />
      <span className="rail" />
      <span className="hang">
        {frames.map((frame, index) => (
          <span key={frame.key} className="frame" data-shape={frame.key} style={{ "--sp-hf": frame.ar }}>
            <span className="wire" />
            <span className="matte" />
            <span className="pos">{HANGING_POSITIONS[index]}</span>
          </span>
        ))}
      </span>
      <span className="floor" />
    </div>
  );
}

/* One arched doorway, closed. The Series destination's own architecture, drawn
 * empty rather than replaced by a panel. Decorative for the same reasons. */
function PromenadeDoorway() {
  return (
    <div className="sp-hall doorway" data-role="prepared-hall" aria-hidden="true">
      <span className="light" />
      <span className="portal"><span className="inner" /></span>
      <span className="floor" />
    </div>
  );
}

/* The promenade band in its VACANT posture. The band is the layout's signature,
 * so absence keeps it: the picture rail, the labelled header and its honest
 * count survive, and the panels simply do not exist yet. */
function PromenadeVacant({ label = "The promenade", note, slots = 7 }) {
  return (
    <section className="sp-prom sp-vacant" data-role="promenade-vacant" aria-labelledby="sp-prom-title">
      <div className="sp-picture-rail" aria-hidden="true" />
      <div className="sp-promhd">
        <span id="sp-prom-title">{label}</span>
        <span>{note}</span>
      </div>
      <div className="sp-slots" aria-hidden="true">
        {HALL_FRAMES.concat(HALL_FRAMES).slice(0, slots).map((frame, index) => (
          <span key={`${frame.key}-${index}`} className="sp-slot" style={{ "--sp-ar": frame.ar }}>
            <span className="hook" />
            <span className="box" />
          </span>
        ))}
      </div>
    </section>
  );
}

/* ══ THE COPY LEDGER ═════════════════════════════════════════════════════════
 * One heading, one sentence of ordinary language, and action labels that name
 * their result. Empty, filtered and withheld never share a message; nothing
 * owner-directed is composed for a viewer who is not the owner; no privacy or
 * moderation reason is ever named; and no sentence promises content or timing.
 * The voice is the Promenade's — a hall, a hanging, a room. */
function hangFirstAction(model) {
  if (!model.canPublish) return null;
  return {
    label: "Hang the first work",
    focusKey: "empty-create",
    on: () => model.openCompose(null, '[data-focus-key="empty-create"]'),
  };
}

function withheldCopy(model, label) {
  const count = Number(model.stats.works) || 0;
  return {
    label,
    heading: "These works are not open to you",
    body: `This wall holds ${count} work${count === 1 ? "" : "s"}, and none of them are open at your level of access.`,
  };
}

function filteredCopy(model, onClear) {
  const name = model.activeSeriesFacet?.series || model.seriesLabel || "";
  return {
    label: "Filtered",
    heading: "Nothing hangs in this room",
    body: name
      ? `No work on this wall carries the series name “${name}”.`
      : "No work on this wall carries the series name you are filtering by.",
    action: { label: "Walk every work", icon: null, focusKey: "empty-clear", on: onClear },
  };
}

function wallEmptyCopy(model, absence, onClear) {
  // Track A / A2a — a draft preview describes the region; it reports no absence.
  if (absence === "preview") {
    return { label: "The wall", body: model.draftPreview.copy.wall, placeholderKind: "showcase-wall" };
  }
  if (absence === "withheld") return withheldCopy(model, "The wall");
  if (absence === "filtered") return filteredCopy(model, onClear);
  if (model.canPublish) {
    return {
      label: "The wall · nothing hung",
      heading: "The hall is ready to hang",
      body: "Your first work sets the tone of this wall. An image and a title are enough — medium, year and series can follow later.",
      note: "Each work you hang joins the promenade along the foot of the stage",
      action: hangFirstAction(model),
    };
  }
  return {
    label: "The wall",
    heading: "The exhibition has not opened",
    body: "This hall is prepared, but no work has been hung on it yet.",
    note: "Works appear along the promenade at the foot of the stage",
  };
}

function roomEmptyCopy(model, absence, inRoom, onClear) {
  if (absence === "preview") {
    return { label: inRoom ? "This room" : "Works", body: model.draftPreview.copy.works, placeholderKind: "showcase-works" };
  }
  if (absence === "withheld") return withheldCopy(model, inRoom ? "This room" : "Works");
  if (absence === "filtered") return filteredCopy(model, onClear);
  if (model.canPublish) {
    return {
      label: "Works · nothing hung",
      heading: "The walls of this room are bare",
      body: "Every work you publish walks this room end to end. Hang one and the promenade begins.",
      action: hangFirstAction(model),
    };
  }
  return {
    label: "Works",
    heading: "No works are on view",
    body: "The artist has not hung any work in this room yet.",
  };
}

function seriesEmptyCopy(model) {
  if (model.draftPreview) {
    return { label: "Rooms", body: model.draftPreview.copy.series, placeholderKind: "showcase-series" };
  }
  const canStart = model.canPublish && !model.works.length;
  return {
    label: "Rooms",
    heading: "No rooms have opened",
    body: model.canPublish
      ? "A room opens when two works carry the same series name — type the same name on both and they collect here. There is no room to create."
      : "The artist has not grouped any works into a room yet.",
    action: canStart ? hangFirstAction(model) : null,
  };
}

/* ── the wall: one bleeding work, its wall text, and the pinned promenade ──── */
function PromenadeWall({ model, stacked }) {
  const lead = model.featured;
  const absence = showcaseAbsence(model);

  if (absence !== "present") {
    // Absence removes the collection, never the identity or the architecture.
    // The stage, the wall text, the picture rail and the promenade band all
    // stay; what changes is that the art pane holds a prepared hall instead of
    // a work, and the band holds hanging positions instead of panels.
    const copy = wallEmptyCopy(model, absence, () => {
      model.selectSeries(null);
      showcaseRefocus(["[data-showcase-destination-heading]"]);
    });
    const wallText = (
      <div className="sp-walltext" data-showcase-scroll-owner={stacked ? undefined : true}>
        <div className="sp-ident">
          <span className="sp-kicker">{model.verseName}</span>
          <h1 data-showcase-destination-heading tabIndex={-1} className="sp-verse-title">{model.wallTitle}</h1>
          {model.wallStatement ? <p>{model.wallStatement}</p> : null}
        </div>
        <ArtistSignature model={model} />
        <ShowcaseEmptyBoard className="sp-eb" state={absence} headingLevel={2} {...copy} />
      </div>
    );
    return (
      <div className="sp-body">
        {stacked
          ? <div className="sp-stackscroll" data-showcase-scroll-owner>
            {wallText}
            <div className="sp-artpane" data-empty="true"><PromenadeHall positions={2} /></div>
          </div>
          : <div className="sp-stage" data-empty="true">
            {wallText}
            <div className="sp-artpane" data-empty="true"><PromenadeHall positions={2} /></div>
          </div>}
        <PromenadeVacant
          note={absence === "preview" ? "where members' work will hang" : absence === "withheld" ? "nothing on view to you" : "nothing hung yet"}
          slots={stacked ? 4 : 7}
        />
      </div>
    );
  }

  const artPane = (
    <div className="sp-artpane" data-role="promenade-featured" data-empty={lead ? undefined : "true"}>
      {lead ? (
        <>
          <ShowcaseArtwork work={lead} alt={lead.title} icon={30} />
          <span className="wash" aria-hidden="true" />
          <ShowcaseWorkTap work={lead} isPublic={model.isPublic} onOpen={model.openWork} className="sp-artopen" data-work-id={lead.id}
            aria-label={`Approach ‘${lead.title}’`} />
        </>
      ) : (
        // The unfeatured stage: prepared architecture rather than a black void.
        // The honest sentence is the plaque in the wall text beside it.
        <PromenadeHall positions={2} />
      )}
    </div>
  );

  const wallText = (
    <div className="sp-walltext" data-showcase-scroll-owner={stacked ? undefined : true}>
      <div className="sp-ident">
        <span className="sp-kicker">{model.verseName}</span>
        <h1 data-showcase-destination-heading tabIndex={-1} className="sp-verse-title">{model.wallTitle}</h1>
        {model.wallStatement ? <p>{model.wallStatement}</p> : null}
      </div>
      <ArtistSignature model={model} />
      {lead ? <FeaturedBody model={model} work={lead} /> : <NoFeatured model={model} />}
    </div>
  );

  return (
    <div className="sp-body">
      {stacked
        ? <div className="sp-stackscroll" data-showcase-scroll-owner>{artPane}{wallText}</div>
        : <div className="sp-stage">{wallText}{artPane}</div>}
      <PromenadeBand model={model} label="The promenade" link={{ label: "Every work", on: () => model.goSection("works") }} />
    </div>
  );
}

/* ── the Works room: the same panels given the whole room ──────────────────── */
function PromenadeWorks({ model }) {
  const trackRef = useRef(null);
  const inRoom = model.section === "series" && model.seriesKey !== "all";
  const works = model.sortedWorks;
  const absence = showcaseAbsence(model);
  // A filter is cleared where it was set: focus returns to the facet control the
  // viewer used, or to the room heading when the chips are not on screen.
  const clearFilter = () => {
    model.selectSeries(null);
    showcaseRefocus([".sp-chiprow .sw-set", "[data-showcase-destination-heading]"]);
  };
  return (
    <div className="sp-galleryscroll" data-showcase-scroll-owner>
      <div className="sp-roomhead">
        <div className="sp-roomhd">
          <div className="tx">
            {/* A phone's All rooms sits in the Verse header (ShowcasePhoneFrame.jsx). */}
            {inRoom
              ? model.phone ? null : <button type="button" className="sw-alink" onClick={() => model.selectSeries(null)}><Layers size={11} /> All rooms</button>
              : <div className="sp-kicker">Works</div>}
            <h1 data-showcase-destination-heading tabIndex={-1} className={inRoom ? "sp-room-title" : "sp-works-title"}>
              {inRoom ? (model.activeSeriesFacet?.series || model.seriesLabel || "Ungrouped works") : `${model.worksOwnerLabel}Works`}
            </h1>
            <p>
              {inRoom
                ? "A room of works that share this series name."
                : "Every framed work on this wall, walked end to end."}
            </p>
          </div>
          <span className="sp-sp" />
          {/* On an absent collection the empty board owns the one primary
              action, so the header does not offer a second copy of it. */}
          {model.canPublish && absence === "present" ? (
            <button type="button" className="sw-btn sm" data-focus-key="new-work"
              onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
          ) : null}
        </div>
        {/* On a phone Works is every work, one by one, and an opened series is
            its own room: neither carries a series filter (owner, 25 Oct). */}
        {!inRoom && !model.phone ? <FacetChips model={model} /> : null}
        {model.phone ? null : <ActiveFacet model={model} />}
      </div>
      {absence === "loading" ? <div className="sp-pad"><div className="sw-state">Hanging works…</div></div>
        : absence !== "present" ? (
          <div className="sp-emptyroom">
            <ShowcaseEmptyBoard className="sp-eb wide" state={absence} headingLevel={2}
              {...roomEmptyCopy(model, absence, inRoom, clearFilter)} />
            <PromenadeHall positions={4} />
          </div>
        ) : (
          <>
            <div className={model.phone ? "sw-reel-frame sp-reel-frame" : "sp-reel-frame"}>
            <div ref={trackRef} className="sp-bigtrack" tabIndex={0} role="group" aria-label="Works promenade">
              {works.map((work) => (
                <ShowcaseWorkTap key={work.id} work={work} isPublic={model.isPublic} onOpen={model.openWork} className="sp-big"
                  data-work-id={work.id} style={{ "--sp-ar": showcaseAspectRatio(work) }}>
                  <ShowcaseArtwork work={work} alt={work.title} icon={26} />
                  <span className="plaq">
                    <span className="tags">
                      {work.featured ? <span className="sw-seldot"><span className="d" />Featured</span> : null}
                      {model.isOwnerView && work.visibility !== "public"
                        ? <span className="sw-chip">{work.visibility === "private" ? "Private" : "Members"}</span> : null}
                    </span>
                    <span className="t">{work.title}</span>
                    {/* A separator only ever follows something on the line. */}
                    <span className="plaqline">
                      {mediumYearLine(work)}
                      {work.series ? <>{mediumYearLine(work) ? <span className="sep" /> : null}<span className="series">{work.series}</span></> : null}
                      {work.viewCount > 0 ? <>{mediumYearLine(work) || work.series ? <span className="sep" /> : null}<span className="views"><Eye size={11} />{work.viewCount}</span></> : null}
                    </span>
                  </span>
                </ShowcaseWorkTap>
              ))}
            </div>
            <ShowcaseReelSteps reelRef={trackRef} enabled={model.phone} anchor=".sw-alt-art" />
            </div>
            <div className="sp-rail" aria-hidden="true" />
            <div className="sp-position">
              walk with ← → · {works.length} panel{works.length === 1 ? "" : "s"} · order: featured, then newest
            </div>
            <ShowcaseLoadMore model={model} />
          </>
        )}
    </div>
  );
}

/* ── Series rooms: doorways you walk into, never entities ──────────────────── */
function PromenadeSeries({ model }) {
  const doorsRef = useRef(null);
  return (
    <div className="sp-room-canvas" data-showcase-scroll-owner>
      <div className="sp-pad">
        <header className="sp-roomhd">
          <div className="tx">
            <div className="sp-kicker">Series</div>
            <h1 data-showcase-destination-heading tabIndex={-1} className="sp-works-title">Rooms of work</h1>
            <p>
              A series is a name repeated on works — walk into one to see everything that carries it.
              There is nothing here to create or delete.
            </p>
          </div>
          <span className="sp-sp" />
          {model.phone ? null : <button type="button" className="sw-btn sm" onClick={() => model.goSection("works")}>Walk every work</button>}
        </header>
        {model.seriesFacets.length ? (
          <div className={model.phone ? "sw-reel-frame sp-reel-frame" : "sp-reel-frame"}>
          <div ref={doorsRef} className="sp-doorways">
            {model.seriesFacets.map((facet) => {
              const lead = worksInSeries(model, facet.seriesKey)[0] || null;
              return (
                <button key={facet.seriesKey} type="button" className="sp-door" data-series-key={facet.seriesKey}
                  onClick={() => model.openSeries(facet)}>
                  <span className="portal">
                    {lead ? <ShowcaseArtwork work={lead} alt="" icon={22} /> : <span className="ph"><ImageIcon size={22} strokeWidth={1.3} /></span>}
                    <span className="cnt"><Layers size={11} />{facet.count}</span>
                  </span>
                  <span className="nm">{facet.series}</span>
                  <span className="ct">{facet.count} work{facet.count === 1 ? "" : "s"}</span>
                </button>
              );
            })}
          </div>
          <ShowcaseReelSteps reelRef={doorsRef} enabled={model.phone} itemLabel="room" anchor=".portal" />
          </div>
        ) : (
          <div className="sp-emptyroom">
            <ShowcaseEmptyBoard className="sp-eb wide" state={model.draftPreview ? "preview" : "empty"} headingLevel={2} {...seriesEmptyCopy(model)} />
            <PromenadeDoorway />
          </div>
        )}
      </div>
    </div>
  );
}

export default function ShowcasePromenadeRoot({ model }) {
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [sectionsExpanded, setSectionsExpanded] = useState(false);
  const roomsTriggerRef = useRef(null);
  const restoreRoomsFocusRef = useRef(true);
  const { stacked, phone } = useShowcaseBands();
  const phase = showcaseStagePhase(model);
  const nav = showcaseDestinations(model);
  const firstRun = phase === "destination" && model.section === "wall" && showcaseAbsence(model) === "empty";

  const openRooms = (event) => {
    roomsTriggerRef.current = event.currentTarget;
    restoreRoomsFocusRef.current = true;
    setSectionsExpanded(false);
    setRoomsOpen(true);
  };
  const leaveSheet = (run) => {
    restoreRoomsFocusRef.current = false;
    setRoomsOpen(false);
    run();
  };

  function canvas() {
    if (phase !== "destination") {
      const stage = (
        <div className="sp-room-canvas" data-showcase-scroll-owner>
          <div className="sp-pad"><ShowcaseStageGate model={model} /></div>
        </div>
      );
      // The stage is replaced IN PLACE and the promenade stays as neighbouring
      // context, with the open work marked.
      if (phase === "work" && !phone) {
        return <>{stage}<PromenadeBand model={model} label="Nearby in this promenade" activeId={model.workId} /></>;
      }
      return stage;
    }
    if (model.loading && !model.works.length) {
      return <div className="sp-room-canvas" data-showcase-scroll-owner><div className="sp-pad"><div className="sw-state">Opening the exhibition…</div></div></div>;
    }
    if (model.section === "works" || (model.section === "series" && model.seriesKey !== "all")) {
      return <PromenadeWorks model={model} />;
    }
    if (model.section === "series") return <PromenadeSeries model={model} />;
    if (model.section === "materials") {
      return <div className="sp-room-canvas" data-showcase-scroll-owner><div className="sp-pad"><ShowcaseMaterialsDestination model={model} /></div></div>;
    }
    if (model.section === "about") {
      return <div className="sp-room-canvas" data-showcase-scroll-owner><div className="sp-pad"><ShowcaseAboutDestination model={model} /></div></div>;
    }
    return model.phone ? <div className="sp-room-canvas" data-showcase-scroll-owner><ShowcasePhoneHome model={model} layout="promenade" empty={
      <ShowcaseEmptyBoard className="sp-eb" state={showcaseAbsence(model)} headingLevel={2}
        {...wallEmptyCopy(model, showcaseAbsence(model), () => model.selectSeries(null))} />} /></div>
      : <PromenadeWall model={model} stacked={stacked} />;
  }

  const nowShowing = model.activeWork?.title || model.featured?.title || roomTitle(model);
  // The phone's island names the section on screen, with its own icon.
  const current = nav.find(({ key }) => key === model.section) || nav[0];
  const CurrentIcon = current?.Icon || DoorOpen;
  const avatar = artistAvatarSrc(model.artist);
  const artistName = String(model.artist?.displayName || "").trim();

  return (
    <div className="sp-root" data-showcase-layout-root="promenade" data-stacked={stacked ? "true" : undefined} data-phone={phone ? "true" : undefined}>
      {/* ── the lintel: the only standing chrome ───────────────────────────── */}
      <header className="sp-lintel">
        <button type="button" className="sp-rooms-button" aria-expanded={roomsOpen} onClick={openRooms}>
          <DoorOpen size={17} /> Rooms{model.draftPreview ? null : <span className="n">{nav.length}</span>}
        </button>
        <span className="sp-trail">
          {!phone ? <><b>{model.wallTitle}</b><span className="sep" aria-hidden="true" /></> : null}
          <span className="room">{roomTitle(model)}</span>
          {model.activeWork ? <><span className="sep" aria-hidden="true" /><span className="work">{model.activeWork.title}</span></> : null}
        </span>
        <span className="sp-sp" />
        {!firstRun && !phone && model.canPublish ? (
          <button type="button" className="sp-tool" data-focus-key="new-work"
            onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
        ) : null}
        {!firstRun && model.canShare ? (
          <button type="button" className="sp-tool icon" aria-label="Share this wall" onClick={() => void model.shareWall()}>
            <Share2 size={15} />
          </button>
        ) : null}
      </header>

      {/* owner setup: ONE layout-placed band under the lintel; compact bands
          get the bounded pill so the art promise keeps the stage. */}
      {model.setup.visible && phase === "destination" ? (
        <div className="sp-setupband"><ShowcaseSetupRegion setup={model.setup} collapsed={stacked} /></div>
      ) : null}

      <main className="sp-main">{canvas()}</main>

      {/* phone: ONE labelled summoner plus the now-showing caption */}
      {/* phone: the section island. The whole island opens the sections. */}
      {phone ? (
        <nav className="sp-phone-bar" aria-label="Showcase navigation">
          <button type="button" className="sp-phone-island" aria-label={`Sections, now showing ${current?.label || roomTitle(model)}`}
            aria-haspopup="dialog" aria-expanded={roomsOpen} onClick={openRooms}>
            <span className="ic"><CurrentIcon size={20} aria-hidden="true" /></span>
            <span className="sp-now">
              <span className="l">Now showing</span>
              <span className="t">{current?.label || nowShowing}</span>
            </span>
          </button>
        </nav>
      ) : null}

      {/* phone: the sections in Rora's own bottom sheet, as the discussion is:
          the handle lifts it, a swipe down closes it (owner, 25 Oct). */}
      {phone ? (
        <MobileBottomSheet handleLabel="sections" open={roomsOpen} onClose={() => setRoomsOpen(false)}
          returnFocus={() => (restoreRoomsFocusRef.current ? roomsTriggerRef.current : false)}
          title={<><span className="rd-discussion-sheet-verse">{model.verseName}</span> <span className="rd-discussion-sheet-suffix">sections</span></>}
          labelledBy="sp-sections-title" expandable expanded={sectionsExpanded} onExpandedChange={setSectionsExpanded}
          resizeWithHandle containViewport className="sw-disc-sheet sp-sections-sheet"
          footer={<div className="sp-sheet-tools">
            <button type="button" className="sw-btn sm sp-sheet-artist" onClick={() => leaveSheet(() => model.goSection("about"))}>
              <span className="av" aria-hidden="true">{avatar ? <ProtectedImage src={avatar} alt="" /> : (artistName.charAt(0).toUpperCase() || <User size={15} />)}</span> Artist
            </button>
            {model.canShare ? (
              <button type="button" className="sw-btn sm" onClick={() => leaveSheet(() => void model.shareWall())}>
                <Share2 size={15} /> Share wall
              </button>
            ) : null}
            {model.canPublish ? (
              <button type="button" className="sw-btn primary sm" onClick={() => leaveSheet(() => model.openCompose(null))}>
                <Plus size={15} /> New work
              </button>
            ) : null}
          </div>}>
          <nav className="sp-room-nav" aria-label="Exhibition sections">
            {nav.map(({ key, label, Icon, preview }) => (
              <button key={key} type="button" data-nav-key={key}
                aria-current={model.section === key && !model.workId ? "page" : undefined}
                onClick={() => leaveSheet(() => model.goSection(key))}>
                <span className="ic"><Icon size={19} /></span>
                <span className="tx"><strong>{label}</strong>{preview ? <small>{preview}</small> : null}</span>
              </button>
            ))}
          </nav>
        </MobileBottomSheet>
      ) : null}

      {!phone && roomsOpen ? (
        <ShowcaseDialog title="Rooms" sheet onClose={() => setRoomsOpen(false)} returnFocus={roomsTriggerRef.current}
          restoreFocusRef={restoreRoomsFocusRef} className="sp-rooms-sheet">
          <div className="sp-sheet-body">
            <nav className="sp-room-nav" aria-label="Exhibition rooms">
              {nav.map(({ key, label, Icon, preview }) => (
                <button key={key} type="button" data-nav-key={key}
                  aria-current={model.section === key && !model.workId ? "page" : undefined}
                  onClick={() => leaveSheet(() => model.goSection(key))}>
                  <span className="ic"><Icon size={19} /></span>
                  <span className="tx"><strong>{label}</strong>{preview ? <small>{preview}</small> : null}</span>
                </button>
              ))}
            </nav>
            {model.seriesFacets.length ? (
              <>
                <div className="sp-sheet-grp">Series rooms</div>
                <div className="sp-sheet-facets">
                  {model.seriesFacets.map((facet) => (
                    <button key={facet.seriesKey} type="button"
                      className={`sw-set${model.seriesKey === facet.seriesKey ? " on" : ""}`}
                      onClick={() => leaveSheet(() => model.openSeries(facet))}>
                      {facet.series}<span className="ct">{facet.count}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            <div className="sp-sheet-tools">
              {model.canPublish ? (
                <button type="button" className="sw-btn primary sm" onClick={() => leaveSheet(() => model.openCompose(null))}>
                  <Plus size={15} /> New work
                </button>
              ) : null}
              {!model.isPublic ? (
                <button type="button" className="sw-btn sm" onClick={() => leaveSheet(() => model.goSection("materials"))}>
                  <FolderOpen size={15} /> {model.materialsLabel}
                </button>
              ) : null}
              {model.canShare ? (
                <button type="button" className="sw-btn sm" onClick={() => leaveSheet(() => void model.shareWall())}>
                  <Share2 size={15} /> Share wall
                </button>
              ) : null}
              <button type="button" className="sw-btn sm" onClick={() => leaveSheet(() => model.goSection("about"))}>
                <User size={15} /> Artist
              </button>
            </div>
          </div>
        </ShowcaseDialog>
      ) : null}
    </div>
  );
}
