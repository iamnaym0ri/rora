import { useRef, useState } from "react";
import { DoorOpen, FolderOpen, Layers, LayoutGrid, Plus, Share2, User } from "lucide-react";
import ShowcaseDialog from "../presentation/ShowcaseDialog.jsx";
import {
  showcaseAspectRatio,
  showcaseDestinations,
  ShowcaseAboutDestination,
  ShowcaseArtwork,
  ShowcaseCollectionEmpty,
  ShowcaseLoadMore,
  ShowcaseMaterialsDestination,
  ShowcaseStageGate,
} from "../presentation/ShowcaseLayoutParts.jsx";
import { mediumYearLine } from "../showcaseWork.js";

function PromenadeStrip({ model, label = "The promenade" }) {
  if (!model.sortedWorks.length) return null;
  return <section className="sp-promenade" aria-labelledby="sp-promenade-title">
    <div className="sp-picture-rail" aria-hidden="true" />
    <div className="sp-promenade-head">
      <h2 id="sp-promenade-title">{label}</h2>
      <span>{model.sortedWorks.length} shown · scroll to walk the wall</span>
    </div>
    <div className="sp-track" tabIndex={0} role="group" aria-label="Works in the exhibition promenade">
      {model.sortedWorks.map((work, index) => {
        const width = Math.max(84, Math.min(360, Math.round(196 * showcaseAspectRatio(work))));
        return <button key={work.id} type="button" className="sp-panel" data-work-id={work.id}
          style={{ "--sp-panel-width": `${width}px` }} onClick={() => model.openWork(work)}>
          <span className="sp-wire" aria-hidden="true" />
          <ShowcaseArtwork work={work} alt={work.title} />
          <span className="sp-panel-label"><b>{String(index + 1).padStart(2, "0")}</b><span>{work.title}</span></span>
        </button>;
      })}
    </div>
  </section>;
}

function PromenadeWall({ model }) {
  if (!model.loading && !model.works.length) return <ShowcaseCollectionEmpty
    model={model}
    title={model.canPublish ? "Your first room is ready to be hung" : "The exhibition is still being hung"}
    body={model.canPublish ? "Publish a work to open the promenade." : "Check back when the artist opens the first room."}
    action="Publish first work"
  />;
  if (model.loading) return <div className="sw-state">Opening the exhibition…</div>;
  const lead = model.featured;
  return <>
    <section className="sp-room" data-role="promenade-featured">
      <div className="sp-wall-text">
        <span className="sp-kicker">Exhibition promenade</span>
        <h1 data-showcase-destination-heading tabIndex={-1}>{model.wallTitle}</h1>
        {model.wallStatement ? <p className="sp-statement">{model.wallStatement}</p> : null}
        {model.artist?.displayName ? <p className="sp-signature">Curated by {model.artist.displayName}</p> : null}
        {lead ? <div className="sp-plaque">
          <span>Featured work</span><strong>{lead.title}</strong>
          {mediumYearLine(lead) ? <small>{mediumYearLine(lead)}</small> : null}
          <button type="button" className="sw-alink" data-work-id={lead.id} onClick={() => model.openWork(lead)}>Inspect work</button>
        </div> : <div className="sp-plaque"><span>Featured work</span><strong>No lead piece selected</strong></div>}
        <div className="sp-room-actions">
          {model.canPublish ? <button type="button" className="sw-btn primary" data-focus-key="new-work" onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={15} /> New work</button> : null}
          {model.canShare ? <button type="button" className="sw-btn" onClick={() => void model.shareWall()}><Share2 size={15} /> Share wall</button> : null}
        </div>
      </div>
      <div className="sp-lead-art">
        {lead ? <button type="button" className="sp-lead-open" data-work-id={lead.id} onClick={() => model.openWork(lead)} aria-label={`Open ${lead.title}`}>
          <ShowcaseArtwork work={lead} alt={lead.title} />
        </button> : <div className="sp-lead-empty"><span>The wall awaits its lead piece.</span></div>}
      </div>
    </section>
    <PromenadeStrip model={model} />
    <ShowcaseLoadMore model={model} />
  </>;
}

function PromenadeWorks({ model }) {
  return <>
    <header className="sp-destination-head"><span className="sp-kicker">The full walk</span>
      <h1 data-showcase-destination-heading tabIndex={-1}>{model.worksOwnerLabel}Works</h1>
      <p>Every work stays in its own proportions. Walk sideways; open any panel to inspect it uncropped.</p>
    </header>
    {model.loading ? <div className="sw-state">Hanging works…</div>
      : model.sortedWorks.length ? <PromenadeStrip model={model} label="Works on view" />
        : <ShowcaseCollectionEmpty model={model} icon={LayoutGrid} title="No works on view" body="The promenade has not been hung yet." action="New work" />}
    <ShowcaseLoadMore model={model} />
  </>;
}

function PromenadeSeries({ model }) {
  if (model.seriesKey !== "all") return <>
    <header className="sp-destination-head"><button type="button" className="sw-wv-back" onClick={() => model.selectSeries(null)}><Layers size={14} /> All series</button>
      <h1 data-showcase-destination-heading tabIndex={-1}>{model.activeSeriesFacet?.series || model.seriesLabel || "Series"}</h1>
      <p>One connected room in the wider exhibition.</p></header>
    {model.loading ? <div className="sw-state">Opening the room…</div> : <PromenadeStrip model={model} label="Works in this room" />}
    <ShowcaseLoadMore model={model} />
  </>;
  return <>
    <header className="sp-destination-head"><span className="sp-kicker">Doorways</span>
      <h1 data-showcase-destination-heading tabIndex={-1}>Series rooms</h1>
      <p>Each series is a room within the exhibition.</p></header>
    {model.seriesFacets.length ? <div className="sp-doorways">
      {model.seriesFacets.map((facet, index) => <button key={facet.seriesKey} type="button" className="sp-doorway"
        data-series-key={facet.seriesKey} onClick={() => model.openSeries(facet)}>
        <span className="sp-door-no">Room {String(index + 1).padStart(2, "0")}</span>
        <DoorOpen size={28} strokeWidth={1.25} />
        <strong>{facet.series}</strong><span>{facet.count} work{facet.count === 1 ? "" : "s"}</span>
      </button>)}
    </div> : <ShowcaseCollectionEmpty model={model} icon={Layers} title="No series rooms yet"
      body={model.canPublish ? "Give related works the same Series name to open a room." : "The artist has not opened a series room yet."}
      action="New work" />}
  </>;
}

function Destination({ model }) {
  if (model.section === "works") return <PromenadeWorks model={model} />;
  if (model.section === "series") return <PromenadeSeries model={model} />;
  if (model.section === "materials") return <ShowcaseMaterialsDestination model={model} />;
  if (model.section === "about") return <ShowcaseAboutDestination model={model} />;
  return <PromenadeWall model={model} />;
}

export default function ShowcasePromenadeRoot({ model }) {
  const [roomsOpen, setRoomsOpen] = useState(false);
  const roomsTriggerRef = useRef(null);
  const restoreRoomsFocusRef = useRef(true);
  const openRooms = (event) => {
    roomsTriggerRef.current = event.currentTarget;
    restoreRoomsFocusRef.current = true;
    setRoomsOpen(true);
  };
  const nav = showcaseDestinations(model);
  return <div className="sp-root" data-showcase-layout-root="promenade">
    <header className="sp-lintel">
      <button type="button" className="sp-mark" onClick={() => model.goSection("wall")}>{model.wallTitle}</button>
      <span className="sp-lintel-meta">{model.stats.works} works · {model.stats.series} rooms</span>
      <button type="button" className="sp-rooms-button" onClick={openRooms}>
        <DoorOpen size={16} /> Rooms
      </button>
    </header>
    <div className="sp-scroll" data-showcase-scroll-owner>
      <main className="sp-canvas">
        <ShowcaseStageGate model={model}><Destination model={model} /></ShowcaseStageGate>
        {model.workId && model.sortedWorks.length ? <PromenadeStrip model={model} label="Neighbouring works" /> : null}
      </main>
    </div>
    <button type="button" className="sp-phone-rooms" onClick={openRooms}><DoorOpen size={18} /> Rooms</button>
    {roomsOpen ? <ShowcaseDialog title="Rooms" onClose={() => setRoomsOpen(false)} returnFocus={roomsTriggerRef.current}
      restoreFocusRef={restoreRoomsFocusRef} className="sp-rooms-sheet">
      <nav className="sp-room-nav" aria-label="Exhibition rooms">
        {nav.map(({ key, label, Icon, preview }) => <button key={key} type="button" data-nav-key={key}
          aria-current={model.section === key && !model.workId ? "page" : undefined}
          onClick={() => { restoreRoomsFocusRef.current = false; setRoomsOpen(false); model.goSection(key); }}>
          <Icon size={19} /><span><strong>{label}</strong>{preview ? <small>{preview}</small> : null}</span>
        </button>)}
      </nav>
      <div className="sp-sheet-tools">
        {model.canPublish ? <button type="button" className="sw-btn primary" onClick={() => { restoreRoomsFocusRef.current = false; setRoomsOpen(false); model.openCompose(null); }}><Plus size={15} /> New work</button> : null}
        {!model.isPublic ? <button type="button" className="sw-btn" onClick={() => { restoreRoomsFocusRef.current = false; setRoomsOpen(false); model.goSection("materials"); }}><FolderOpen size={15} /> Materials</button> : null}
        <button type="button" className="sw-btn" onClick={() => { restoreRoomsFocusRef.current = false; setRoomsOpen(false); model.goSection("about"); }}><User size={15} /> Artist</button>
      </div>
    </ShowcaseDialog> : null}
  </div>;
}
