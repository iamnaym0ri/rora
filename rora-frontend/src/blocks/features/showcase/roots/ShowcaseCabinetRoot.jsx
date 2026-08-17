import { useMemo, useRef, useState } from "react";
import { Archive, Filter, FolderOpen, Layers, LayoutGrid, Plus, Share2, User } from "lucide-react";
import ShowcaseDialog from "../presentation/ShowcaseDialog.jsx";
import {
  showcaseDestinations,
  ShowcaseAboutDestination,
  ShowcaseArtwork,
  ShowcaseCollectionEmpty,
  ShowcaseLoadMore,
  ShowcaseMaterialsDestination,
  ShowcaseStageGate,
} from "../presentation/ShowcaseLayoutParts.jsx";
import { formatWorkDate } from "../showcaseWork.js";

function displayFacets(works, key) {
  const counts = new Map();
  for (const work of works) {
    const value = String(work?.[key] || "").trim();
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return [...counts.entries()].slice(0, 8);
}

function CabinetIndexContents({ model, close = null }) {
  const media = useMemo(() => displayFacets(model.works, "medium"), [model.works]);
  const years = useMemo(() => displayFacets(model.works, "year"), [model.works]);
  const select = (facet) => { close?.(); model.selectSeries(facet); };
  return <div className="sc-index-content">
    <section><h2>Series</h2>
      <button type="button" className={model.seriesKey === "all" ? "on" : ""} onClick={() => select(null)}><span>All records</span><b>{model.stats.works}</b></button>
      {model.seriesFacets.map((facet) => <button key={facet.seriesKey} type="button"
        className={model.seriesKey === facet.seriesKey ? "on" : ""} onClick={() => select(facet)}>
        <span>{facet.series}</span><b>{facet.count}</b>
      </button>)}
    </section>
    {media.length ? <section><h2>Medium index</h2>{media.map(([name, count]) => <div className="sc-index-row" key={name}><span>{name}</span><b>{count}</b></div>)}</section> : null}
    {years.length ? <section><h2>Year index</h2>{years.map(([name, count]) => <div className="sc-index-row" key={name}><span>{name}</span><b>{count}</b></div>)}</section> : null}
    {!model.isPublic ? <section><h2>Archive</h2>
      <button type="button" onClick={() => { close?.(); model.goSection("materials"); }}><FolderOpen size={14} /><span>{model.materialsLabel}</span><b>{model.stats.materials}</b></button>
    </section> : null}
    <section className="sc-provenance"><h2>Artist provenance</h2>
      <button type="button" onClick={() => { close?.(); model.goSection("about"); }}><User size={16} /><span>{model.artist?.displayName || "Artist record"}</span></button>
      {model.wallStatement ? <p>{model.wallStatement}</p> : null}
    </section>
  </div>;
}

function Record({ model, work, number, lead = false }) {
  return <article className={`sc-record${lead ? " lead" : ""}`} data-work-record={work.id}>
    <button type="button" className="sc-record-open" data-work-id={work.id} onClick={() => model.openWork(work)} aria-label={`Inspect ${work.title}`}>
      <ShowcaseArtwork work={work} alt={work.title} />
    </button>
    <div className="sc-record-copy">
      <span className="sc-accession">{lead ? "Featured record" : `Accession ${String(number).padStart(3, "0")}`}</span>
      <h2>{work.title}</h2>
      {work.statement ? <p>{work.statement}</p> : null}
      <dl>
        {work.medium ? <><dt>Medium</dt><dd>{work.medium}</dd></> : null}
        {work.year ? <><dt>Year</dt><dd>{work.year}</dd></> : null}
        {work.series ? <><dt>Series</dt><dd>{work.series}</dd></> : null}
        {work.dimensions ? <><dt>Dimensions</dt><dd>{work.dimensions}</dd></> : null}
        {formatWorkDate(work.publishedAt) ? <><dt>Published</dt><dd>{formatWorkDate(work.publishedAt)}</dd></> : null}
      </dl>
      <button type="button" className="sw-alink" data-work-id={work.id} onClick={() => model.openWork(work)}>Open inspection record</button>
    </div>
  </article>;
}

function CabinetCatalogue({ model, heading = "Catalogue records", includeLead = true }) {
  if (model.loading) return <div className="sw-state">Opening the catalogue…</div>;
  if (!model.sortedWorks.length) return <ShowcaseCollectionEmpty model={model} icon={Archive}
    title="No catalogue records yet" body="The cabinet is ready for its first accession." action="New work" />;
  const lead = includeLead ? model.featured : null;
  const records = lead ? model.sortedWorks.filter((work) => String(work.id) !== String(lead.id)) : model.sortedWorks;
  return <>
    {lead ? <Record model={model} work={lead} number={1} lead /> : null}
    <section className="sc-records" aria-labelledby="sc-records-title">
      <div className="sc-records-head"><h1 id="sc-records-title" data-showcase-destination-heading tabIndex={-1}>{heading}</h1><span>{model.sortedWorks.length} records</span></div>
      <div className="sc-record-grid">{records.map((work, index) => <Record key={work.id} model={model} work={work} number={index + (lead ? 2 : 1)} />)}</div>
    </section>
    <ShowcaseLoadMore model={model} />
  </>;
}

function CabinetWall({ model }) {
  return <CabinetCatalogue model={model} heading={`${model.worksOwnerLabel}Catalogue`} />;
}

function CabinetWorks({ model }) {
  return <>
    <header className="sc-canvas-head"><span>Complete inventory</span><h1 data-showcase-destination-heading tabIndex={-1}>{model.worksOwnerLabel}Works</h1>
      <p>Every accession with its image, story, and available provenance.</p></header>
    <CabinetCatalogue model={model} includeLead={false} heading="Work records" />
  </>;
}

function CabinetSeries({ model }) {
  if (model.seriesKey !== "all") return <>
    <header className="sc-canvas-head"><button type="button" className="sw-wv-back" onClick={() => model.selectSeries(null)}><Layers size={14} /> Full series index</button>
      <h1 data-showcase-destination-heading tabIndex={-1}>{model.activeSeriesFacet?.series || model.seriesLabel || "Series"}</h1>
      <p>{model.activeSeriesFacet?.count || model.sortedWorks.length} linked records in this series.</p></header>
    <CabinetCatalogue model={model} includeLead={false} heading="Series inventory" />
  </>;
  return <>
    <header className="sc-canvas-head"><span>Series register</span><h1 data-showcase-destination-heading tabIndex={-1}>Series</h1>
      <p>Bodies of work grouped as linked archival records.</p></header>
    {model.seriesFacets.length ? <div className="sc-series-table">
      <div className="sc-table-head"><span>Register</span><span>Series</span><span>Records</span><span /></div>
      {model.seriesFacets.map((facet, index) => <button key={facet.seriesKey} type="button" data-series-key={facet.seriesKey} onClick={() => model.openSeries(facet)}>
        <span>{String(index + 1).padStart(2, "0")}</span><strong>{facet.series}</strong><span>{facet.count}</span><span>Open →</span>
      </button>)}
    </div> : <ShowcaseCollectionEmpty model={model} icon={Layers} title="No series in the register"
      body={model.canPublish ? "Add a Series name to related works to create an index entry." : "The archive has no series records yet."} action="New work" />}
  </>;
}

function Destination({ model }) {
  if (model.section === "works") return <CabinetWorks model={model} />;
  if (model.section === "series") return <CabinetSeries model={model} />;
  if (model.section === "materials") return <ShowcaseMaterialsDestination model={model} />;
  if (model.section === "about") return <ShowcaseAboutDestination model={model} />;
  return <CabinetWall model={model} />;
}

export default function ShowcaseCabinetRoot({ model }) {
  const [indexOpen, setIndexOpen] = useState(false);
  const indexTriggerRef = useRef(null);
  const restoreIndexFocusRef = useRef(true);
  const openIndex = () => {
    restoreIndexFocusRef.current = true;
    setIndexOpen(true);
  };
  const closeIndexForNavigation = () => {
    restoreIndexFocusRef.current = false;
    setIndexOpen(false);
  };
  const nav = showcaseDestinations(model);
  return <div className="sc-root" data-showcase-layout-root="cabinet">
    <header className="sc-mast">
      <button type="button" className="sc-title" onClick={() => model.goSection("wall")}>
        <span>Catalogue cabinet</span><strong>{model.wallTitle}</strong>
      </button>
      <p>{model.artist?.displayName || "Artist"} · {model.stats.works} works · {model.stats.series} series · {model.stats.materials} materials{model.wallStatement ? " · wall statement" : ""}</p>
      <div className="sc-mast-actions">
        {model.canPublish ? <button type="button" className="sw-btn primary sm" data-focus-key="new-work" onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button> : null}
        {model.canShare ? <button type="button" className="sw-btn sm" onClick={() => void model.shareWall()}><Share2 size={14} /> Share</button> : null}
      </div>
    </header>
    <nav className="sc-strip" aria-label="Catalogue destinations">
      {nav.map(({ key, label }) => <button key={key} type="button" data-nav-key={key}
        aria-current={model.section === key && !model.workId ? "page" : undefined}
        className={model.section === key && !model.workId ? "on" : ""} onClick={() => model.goSection(key)}>{label}</button>)}
    </nav>
    <div className="sc-body">
      <aside className="sc-index" aria-label="Catalogue index"><CabinetIndexContents model={model} /></aside>
      <div className="sc-scroll" data-showcase-scroll-owner>
        <main className="sc-canvas"><ShowcaseStageGate model={model}><Destination model={model} /></ShowcaseStageGate></main>
      </div>
    </div>
    <button ref={indexTriggerRef} type="button" className="sc-index-trigger" onClick={openIndex}><Filter size={17} /> Index</button>
    {indexOpen ? <ShowcaseDialog title="Catalogue index" onClose={() => setIndexOpen(false)} returnFocus={indexTriggerRef.current}
      restoreFocusRef={restoreIndexFocusRef} className="sc-index-sheet">
      <CabinetIndexContents model={model} close={closeIndexForNavigation} />
    </ShowcaseDialog> : null}
  </div>;
}
