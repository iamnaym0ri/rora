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
  LayoutGrid, PencilLine, Plus, Share2, Star, User, X,
} from "lucide-react";
import ShowcaseDialog from "../presentation/ShowcaseDialog.jsx";
import {
  showcaseAspectRatio,
  showcaseDestinations,
  showcaseStagePhase,
  useShowcaseBands,
  ShowcaseAboutDestination,
  ShowcaseArtwork,
  ShowcaseCollectionEmpty,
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
function PromPanel({ model, work, active }) {
  return (
    <button
      type="button"
      className="sp-panel"
      data-work-id={work.id}
      aria-current={active ? "true" : undefined}
      style={{ "--sp-ar": showcaseAspectRatio(work) }}
      onClick={() => model.openWork(work)}
    >
      <ShowcaseArtwork work={work} alt={work.title} icon={18} />
      <span className="sp-cap">
        {active ? <span className="d" aria-hidden="true" /> : null}
        {work.featured && !active ? <Star size={9} strokeWidth={2.4} aria-hidden="true" /> : null}
        <span className="t">{work.title}</span>
      </span>
    </button>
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
        {model.canShare ? (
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

function NoFeatured({ model }) {
  return (
    <div className="sw-empty" data-role="no-featured">
      <div className="ei"><Star size={22} strokeWidth={1.6} /></div>
      <h2>{model.canFeature ? "Choose a work to feature" : "No featured work"}</h2>
      <p>
        {model.canFeature
          ? "One work can lead this wall. Open any work and mark it as featured."
          : "The artist has not chosen a work to lead this wall."}
      </p>
      {model.canFeature ? (
        <div className="acts"><button type="button" className="sw-btn sm" onClick={() => model.goSection("works")}>Browse the works</button></div>
      ) : null}
    </div>
  );
}

/* ── the wall: one bleeding work, its wall text, and the pinned promenade ──── */
function PromenadeWall({ model, stacked }) {
  const lead = model.featured;

  if (!model.works.length) {
    // Emptiness removes the collection, never the identity: the kicker, the
    // wall name, the statement and the collection heading all stay, and the
    // shared empty panel is a REGION inside the destination.
    return (
      <div className="sp-room-canvas" data-showcase-scroll-owner>
        <div className="sp-pad">
          <header className="sp-roomhd">
            <div className="tx">
              <div className="sp-kicker">{model.verseName}</div>
              <h1 data-showcase-destination-heading tabIndex={-1} className="sp-verse-title">{model.wallTitle}</h1>
              {model.wallStatement ? <p>{model.wallStatement}</p> : null}
            </div>
          </header>
          <h2 className="sp-collh">Works</h2>
          <ShowcaseCollectionEmpty
            model={model}
            title={model.canPublish ? "Nothing is hanging yet" : "This wall is empty"}
            body={model.canPublish
              ? "Hang your first work. An image and a title are all you need — everything else can follow."
              : "The artist has not published any work here yet."}
            action="New work"
            headingLevel={3}
          />
        </div>
      </div>
    );
  }

  const artPane = (
    <div className="sp-artpane" data-role="promenade-featured">
      {lead ? (
        <>
          <ShowcaseArtwork work={lead} alt={lead.title} icon={30} />
          <span className="wash" aria-hidden="true" />
          <button type="button" className="sp-artopen" data-work-id={lead.id}
            aria-label={`Approach ‘${lead.title}’`} onClick={() => model.openWork(lead)} />
        </>
      ) : (
        <span className="sp-artempty">
          <ImageIcon size={30} strokeWidth={1.3} aria-hidden="true" />
          <span>The lead of this wall is unset. The promenade below carries the collection.</span>
        </span>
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
  const inRoom = model.section === "series" && model.seriesKey !== "all";
  const works = model.sortedWorks;
  return (
    <div className="sp-galleryscroll" data-showcase-scroll-owner>
      <div className="sp-roomhead">
        <div className="sp-roomhd">
          <div className="tx">
            {inRoom
              ? <button type="button" className="sw-alink" onClick={() => model.selectSeries(null)}><Layers size={11} /> All rooms</button>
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
          {model.canPublish ? (
            <button type="button" className="sw-btn sm" data-focus-key="new-work"
              onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
          ) : null}
        </div>
        {!inRoom ? <FacetChips model={model} /> : null}
        <ActiveFacet model={model} />
      </div>
      {model.loading ? <div className="sp-pad"><div className="sw-state">Hanging works…</div></div>
        : !works.length ? (
          <div className="sp-pad">
            <ShowcaseCollectionEmpty model={model} icon={LayoutGrid} title="No works on view"
              body="The promenade has not been hung yet." action="New work" headingLevel={2} />
          </div>
        ) : (
          <>
            <div className="sp-bigtrack" tabIndex={0} role="group" aria-label="Works promenade">
              {works.map((work) => (
                <button key={work.id} type="button" className="sp-big" data-work-id={work.id}
                  style={{ "--sp-ar": showcaseAspectRatio(work) }} onClick={() => model.openWork(work)}>
                  <ShowcaseArtwork work={work} alt={work.title} icon={26} />
                  <span className="plaq">
                    <span className="tags">
                      {work.featured ? <span className="sw-seldot"><span className="d" />Featured</span> : null}
                      {model.isOwnerView && work.visibility !== "public"
                        ? <span className="sw-chip">{work.visibility === "private" ? "Private" : "Members"}</span> : null}
                    </span>
                    <span className="t">{work.title}</span>
                    <span className="plaqline">
                      {mediumYearLine(work)}
                      {work.series ? <><span className="sep" /><span className="series">{work.series}</span></> : null}
                      {work.viewCount > 0 ? <><span className="sep" /><span className="views"><Eye size={11} />{work.viewCount}</span></> : null}
                    </span>
                  </span>
                </button>
              ))}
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
          <button type="button" className="sw-btn sm" onClick={() => model.goSection("works")}>Walk every work</button>
        </header>
        {model.seriesFacets.length ? (
          <div className="sp-doorways">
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
        ) : (
          <ShowcaseCollectionEmpty model={model} icon={Layers} title="No series yet"
            body={model.canPublish
              ? "Type the same series name on two works and they become a room. There is nothing to create or delete."
              : "The artist has not opened a series room yet."}
            action="New work" headingLevel={2} />
        )}
      </div>
    </div>
  );
}

export default function ShowcasePromenadeRoot({ model }) {
  const [roomsOpen, setRoomsOpen] = useState(false);
  const roomsTriggerRef = useRef(null);
  const restoreRoomsFocusRef = useRef(true);
  const { stacked, phone } = useShowcaseBands();
  const phase = showcaseStagePhase(model);
  const nav = showcaseDestinations(model);

  const openRooms = (event) => {
    roomsTriggerRef.current = event.currentTarget;
    restoreRoomsFocusRef.current = true;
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
    return <PromenadeWall model={model} stacked={stacked} />;
  }

  const nowShowing = model.activeWork?.title || model.featured?.title || roomTitle(model);

  return (
    <div className="sp-root" data-showcase-layout-root="promenade" data-stacked={stacked ? "true" : undefined} data-phone={phone ? "true" : undefined}>
      {/* ── the lintel: the only standing chrome ───────────────────────────── */}
      <header className="sp-lintel">
        <button type="button" className="sp-rooms-button" aria-expanded={roomsOpen} onClick={openRooms}>
          <DoorOpen size={17} /> Rooms<span className="n">{nav.length}</span>
        </button>
        <span className="sp-trail">
          {!phone ? <><b>{model.wallTitle}</b><span className="sep" aria-hidden="true" /></> : null}
          <span className="room">{roomTitle(model)}</span>
          {model.activeWork ? <><span className="sep" aria-hidden="true" /><span className="work">{model.activeWork.title}</span></> : null}
        </span>
        <span className="sp-sp" />
        {!phone && model.canPublish ? (
          <button type="button" className="sp-tool" data-focus-key="new-work"
            onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
        ) : null}
        {model.canShare ? (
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
      {phone ? (
        <nav className="sp-phone-bar" aria-label="Showcase navigation">
          <button type="button" className="sp-phone-rooms" aria-expanded={roomsOpen} onClick={openRooms}>
            <DoorOpen size={17} /> Rooms
          </button>
          <span className="sp-now">
            <span className="l">Now showing</span>
            <span className="t">{nowShowing}</span>
          </span>
        </nav>
      ) : null}

      {roomsOpen ? (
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
