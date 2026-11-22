import ShowcasePhoneHome from "../presentation/ShowcasePhoneHome.jsx";
import ShowcaseReel from "../presentation/ShowcaseReel.jsx";
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
import { useMemo } from "react";
import { Layers, LayoutGrid, Plus, Send as Share2, Star } from "lucide-react";
import ShowcaseWorkPlate from "../ShowcaseWorkPlate.jsx";
import { artistAvatarSrc, workImageSrc } from "../showcaseImage.js";
import { mediumYearLine } from "../showcaseWork.js";
import {
  showcaseAbsence,
  showcaseDestinations,
  ShowcaseAboutDestination,
  ShowcaseCollectionEmpty,
  ShowcaseFeaturedHero,
  ShowcaseLoadMore,
  ShowcaseMaterialsDestination,
  ShowcaseStageGate,
} from "../presentation/ShowcaseLayoutParts.jsx";
// Track A / A2a — outreach draft preview mode (`model.draftPreview`, absent live).
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

function reelOrder(list) {
  const rows = Array.isArray(list) ? list : [];
  if (rows.length <= 2) return rows;
  return [[rows[0], rows[2], rows[1], rows[3]].filter(Boolean), rows.slice(4)].flat();
}

// A phone shows one slide at a time, in the wall's own order.
function WorksReel({ model, works }) {
  const single = model.phone || works.length <= 2;
  return (
    <ShowcaseReel phone={model.phone} role="works-reel" rows={single ? "1" : "2"} label="Works, scroll sideways for more">
      {(single ? works : reelOrder(works)).map((work, index) => <ShowcaseWorkPlate
        key={work.id}
        work={work}
        showVisibility={model.isOwnerView}
        onOpen={model.openWork}
        isPublic={model.isPublic}
        eager={index < 4}
      />)}
    </ShowcaseReel>
  );
}

function SeriesShelf({ model }) {
  const seriesCovers = useMemo(() => {
    const byKey = new Map();
    for (const work of model.works) {
      if (!work.seriesKey) continue;
      if (!byKey.has(work.seriesKey)) byKey.set(work.seriesKey, []);
      if (byKey.get(work.seriesKey).length < 3) byKey.get(work.seriesKey).push(work);
    }
    return byKey;
  }, [model.works]);
  if (!model.seriesFacets.length) return <div className="sw-block" data-role="series-shelf">
    <div className="sw-sec collection tight"><h2 className="sw-collh">Series</h2></div>
    <ShowcaseCollectionEmpty model={model} icon={Layers} title="No series yet"
      body={model.canPublish
        ? "Give two works the same Series name and they will collect here."
        : "The artist has not grouped works into series yet."}
      action="New work" headingLevel={3} previewKind="series" />
  </div>;
  return <div className="sw-block" data-role="series-shelf">
    <div className="sw-sec collection tight"><h2 className="sw-collh">Series</h2></div>
    <ShowcaseReel phone={model.phone} className="sw-reel series" role="series-reel" itemLabel="series"
      rows={model.phone || model.seriesFacets.length <= 2 ? "1" : "2"} label="Series, scroll sideways for more">
      {(model.phone ? model.seriesFacets : reelOrder(model.seriesFacets)).map((facet) => {
        const lead = (seriesCovers.get(facet.seriesKey) || [])[0];
        const leadSrc = lead ? workImageSrc(lead.image) : "";
        return <button key={facet.seriesKey} type="button" className="sw-playlist"
          data-series-key={facet.seriesKey} onClick={() => model.openSeries(facet)}>
          <span className="stack"><span className="sheet s2" aria-hidden="true" /><span className="sheet s1" aria-hidden="true" />
            <span className="sheet lead">
              {leadSrc ? <ProtectedImage src={leadSrc} alt="" loading="lazy" /> : <span className="ph" aria-hidden="true"><Layers size={22} /></span>}
              <span className="count"><Layers size={13} aria-hidden="true" />{facet.count}</span>
            </span>
          </span>
          <span className="tx"><span className="nm">{facet.series}</span><span className="ct">{facet.count} work{facet.count === 1 ? "" : "s"}</span></span>
        </button>;
      })}
    </ShowcaseReel>
  </div>;
}

function SeriesStrip({ model }) {
  if (!model.seriesFacets.length) return null;
  return <div className="sw-block" data-role="series-strip">
    <div className="sw-sec"><h2>Series</h2></div>
    <div className="sw-sets">
      <button type="button" className={`sw-set${model.seriesKey === "all" ? " on" : ""}`} onClick={() => model.selectSeries(null)}>
        All <span className="ct">{model.stats.works}</span>
      </button>
      {model.seriesFacets.map((facet) => <button key={facet.seriesKey} type="button"
        className={`sw-set${model.seriesKey === facet.seriesKey ? " on" : ""}`} onClick={() => model.selectSeries(facet)}>
        {facet.series} <span className="ct">{facet.count}</span>
      </button>)}
    </div>
  </div>;
}

function Wall({ model }) {
  const isEmpty = showcaseAbsence(model) === "empty";
  return <>
    <header className="sw-mast wall" data-role="masthead">
      <h1 className="sw-verse-title" data-showcase-destination-heading tabIndex={-1}>{model.wallTitle}</h1>
      {model.wallStatement ? <p className="stmt">{model.wallStatement}</p> : null}
      <div className="acts sw-compact-acts" data-role="compact-actions">
        {model.canPublish && !isEmpty ? <button type="button" className="sw-btn primary sm" data-focus-key="new-work"
          onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button> : null}
        {model.canShare && !isEmpty ? <button type="button" className="sw-btn sm" onClick={() => void model.shareWall()}><Share2 size={14} /> Share wall</button> : null}
      </div>
    </header>
    <div style={{ height: 8 }} />
    {isEmpty ? <section className="sw-home-first" data-role="collection-empty" data-empty-state="empty"
      data-owner={model.canPublish ? "true" : "false"} aria-labelledby="sw-home-first-title">
      <div className="sw-home-first-copy">
        <p className="lbl">Home rail · prepared wall</p>
        <h2 id="sw-home-first-title">{model.canPublish ? "Give the rail its first work" : "The rail is prepared and quiet"}</h2>
        <p>{model.canPublish
          ? "An image and a title are enough to establish the first stop. The wall statement, materials and series can follow."
          : "This wall has its identity and destinations, but the artist has not hung a work yet."}</p>
        {model.canPublish ? <button type="button" className="sw-btn primary" data-focus-key="publish-first"
          onClick={() => model.openCompose(null, '[data-focus-key="publish-first"]')}><Plus size={15} /> Hang the first work</button> : null}
      </div>
      <div className="sw-home-first-rail" aria-label="Prepared showcase destinations">
        <span className="line" aria-hidden="true" />
        {[
          ["01", "Wall identity"],
          ["02", "Works rail"],
          ["03", "Series rooms"],
        ].map(([number, label]) => <div className="stop" key={number}>
          <span className="no">{number}</span><b>{label}</b><span>Ready when a work is published</span>
        </div>)}
      </div>
    </section> : model.loading ? <div className="sw-state">Hanging the wall…</div> : <>
      <div className="sw-block" data-role="featured">
        <div className="sw-sec collection tight"><h2 className="sw-collh sw-featuring-title">Featuring</h2></div>
        {model.featured ? <ShowcaseFeaturedHero
          work={model.featured}
          canEdit={model.canEdit}
          isPublic={model.isPublic}
          onOpen={(work) => model.openWork(work, '[data-role="featured-open"]')}
          onEdit={(work) => model.openCompose(work, '[data-focus-key="featured-edit"]')}
          onShare={model.canShare ? model.shareWork : null}
        /> : model.draftPreview ? (
          <DraftPlaceholder kind="showcase-featured">{model.draftPreview.copy.featured}</DraftPlaceholder>
        ) : <div className="sw-empty" data-role="featured-empty">
          <div className="ei"><Star size={22} /></div>
          <h3>{model.canFeature ? "Nothing is featured yet" : "No featured work"}</h3>
          <p>{model.canFeature
            ? "Open a work and choose Feature to make it the lead piece on this wall."
            : "The artist has not chosen a lead piece for this wall yet."}</p>
          {model.canFeature && model.stats.works ? <div className="acts"><button type="button" className="sw-btn" onClick={() => model.goSection("works")}><LayoutGrid size={15} /> Choose a work</button></div> : null}
        </div>}
      </div>
      <div className="sw-block" data-role="wall-grid">
        <div className="sw-sec collection"><h2 className="sw-collh sw-works-title">
          {model.seriesKey === "all" ? `${model.worksOwnerLabel}Works` : (model.activeSeriesFacet?.series || model.seriesLabel || "Series")}
        </h2>{model.seriesKey !== "all" ? <button type="button" className="more" onClick={() => model.selectSeries(null)}>Show all</button> : null}</div>
        {model.sortedWorks.length ? <WorksReel model={model} works={model.sortedWorks} /> : <ShowcaseCollectionEmpty
          model={model} icon={LayoutGrid} title="No works yet"
          body={model.canPublish ? "Hang your first piece and it will lead this wall." : "The artist has not hung anything here yet."}
          action="New work" headingLevel={3} />}
      </div>
      <ShowcaseLoadMore model={model} />
      <SeriesShelf model={model} />
    </>}
  </>;
}

function Works({ model }) {
  return <>
    <header className="sw-mast"><div className="lbl"><LayoutGrid size={11} /> Works</div>
      <h1 className="sw-works-title sw-works-destination-title" data-showcase-destination-heading tabIndex={-1}>{model.worksOwnerLabel}Works</h1>
      <p className="stmt">Every framed work on this wall.</p></header>
    {/* A phone's Works is every work; a series is opened from Series. */}
    {model.phone ? null : <SeriesStrip model={model} />}
    <div className="sw-block">{model.loading ? <div className="sw-state">Loading works…</div>
      : model.sortedWorks.length ? <WorksReel model={model} works={model.sortedWorks} />
        : <ShowcaseCollectionEmpty model={model} icon={LayoutGrid}
          title={model.seriesKey !== "all" ? "No works in this series" : "No works yet"}
          body={model.canPublish ? "Publish a work to fill the wall." : "Nothing has been hung here yet."} action="New work" />}</div>
    <ShowcaseLoadMore model={model} />
  </>;
}

function Series({ model }) {
  if (!model.seriesFacets.length) return <>
    <header className="sw-mast"><div className="lbl"><Layers size={11} /> Series</div>
      <h1 data-showcase-destination-heading tabIndex={-1}>Series</h1>
      <p className="stmt">A series groups works that belong together — a body of work, a show, a year.</p></header>
    <ShowcaseCollectionEmpty model={model} icon={Layers} title="No series yet"
      body={model.canPublish ? "Add a Series name when composing a work to group related pieces." : "The artist has not grouped works into series yet."}
      action="New work" previewKind="series" />
  </>;
  if (model.seriesKey === "all") return <>
    <header className="sw-mast"><div className="lbl"><Layers size={11} /> Series</div>
      <h1 data-showcase-destination-heading tabIndex={-1}>{model.worksOwnerLabel}Series</h1>
      <p className="stmt">A series groups works that belong together. Open one to see everything in it.</p></header>
    <SeriesShelf model={model} />
  </>;
  const name = model.activeSeriesFacet?.series || model.seriesLabel || "Series";
  return <>
    <header className="sw-mast" data-role="series-page">
      <button type="button" className="sw-wv-back" onClick={() => model.selectSeries(null)}><Layers size={14} /> All series</button>
      <h1 data-showcase-destination-heading tabIndex={-1}>{name}</h1>
      <p className="stmt">{model.activeSeriesFacet?.count
        ? `${model.activeSeriesFacet.count} work${model.activeSeriesFacet.count === 1 ? "" : "s"} in this series.`
        : "Every work in this series."}</p>
    </header>
    {/* `data-role="series-works"` is canonical contract surface (Owner Polish R3);
        it was dropped when this root was extracted from ShowcaseWallBlock. */}
    <div className="sw-block" data-role="series-works">{model.loading ? <div className="sw-state">Loading works…</div> : <WorksReel model={model} works={model.sortedWorks} />}</div>
    <ShowcaseLoadMore model={model} />
  </>;
}

// On a phone a page that leads with a reel holds still: the reel takes the
// height its heading leaves, and only the reel moves (owner, 25 Oct).
function ReelPage({ model, children }) {
  return model.phone ? <div className="sw-reelpage">{children}</div> : children;
}

function Destination({ model }) {
  if (model.section === "works") return <ReelPage model={model}><Works model={model} /></ReelPage>;
  if (model.section === "series") return <ReelPage model={model}><Series model={model} /></ReelPage>;
  if (model.section === "materials") return <ShowcaseMaterialsDestination model={model} />;
  if (model.section === "about") return <ShowcaseAboutDestination model={model} />;
  return model.phone ? <ShowcasePhoneHome model={model} layout="home-rail" empty={<ShowcaseCollectionEmpty model={model}
    icon={model.seriesKey !== "all" ? Layers : LayoutGrid}
    title={model.seriesKey !== "all" ? "No works in this series" : Number(model.stats.works) > 0 ? "No works available" : "No works on view yet"}
    body={model.seriesKey !== "all" ? "Choose another series to explore the collection."
      : Number(model.stats.works) > 0 ? "There are no works available to view here."
        : model.canPublish ? "Hang your first piece and it will lead this wall." : "The artist’s works will appear here."}
    action="New work" />} /> : <Wall model={model} />;
}

export default function ShowcaseHomeRailRoot({ model }) {
  const nav = showcaseDestinations(model);
  const captionWork = model.activeWork || model.featured;
  const firstRun = model.section === "wall" && !model.workId && showcaseAbsence(model) === "empty";
  return <>
    <div className="sw-body" data-showcase-layout-root="home-rail">
      <aside className="sw-spine">
        <div className="brand"><span className="rail-h">Home Rail</span></div>
        <nav className="sw-snav" aria-label="Gallery sections">
          {nav.map(({ key, label, Icon, preview, identity }) => <button key={key} type="button" data-nav-key={key}
            aria-label={label} aria-current={model.section === key && !model.workId ? "page" : undefined}
            className={`sw-navcard${identity ? " idn" : ""}${model.section === key && !model.workId ? " on" : ""}`}
            onClick={() => model.goSection(key)}>
            {identity ? <span className="av" aria-hidden="true">{artistAvatarSrc(model.artist)
              ? <ProtectedImage src={artistAvatarSrc(model.artist)} alt="" />
              : String(model.artist?.displayName || "A").trim().charAt(0).toUpperCase()}</span>
              : <Icon size={24} strokeWidth={1.5} aria-hidden="true" className="ic" />}
            <span className="tx"><span className="lab">{label}</span>{preview ? <span className="pv">{preview}</span> : null}</span>
          </button>)}
        </nav>
        <div className="spacer" />
        <div className="foot">{!firstRun && (model.canPublish || model.canShare) ? <div className="sw-island" data-role="rail-island">
          <div className="ih">Wall tools</div>
          {model.canPublish ? <button type="button" className="sw-btn primary sm isl" data-focus-key="new-work" aria-label="New work"
            onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /><span className="lab">New work</span></button> : null}
          {model.canShare ? <button type="button" className="sw-btn sm isl" aria-label="Share wall" onClick={() => void model.shareWall()}><Share2 size={14} /><span className="lab">Share wall</span></button> : null}
        </div> : null}</div>
      </aside>
      <div className="sw-stagecol">
        <div className="sw-scroll" data-showcase-scroll-owner>
          <div className="sw-page"><div className="sw-wallplane"><div className="sw-pad">
            <ShowcaseStageGate model={model}><Destination model={model} /></ShowcaseStageGate>
          </div></div></div>
        </div>
        <div className="sw-caption" data-role="caption-bar">
          <span className="now">Now showing</span>
          {captionWork ? <><span className="ttl">{captionWork.title}</span>
            {mediumYearLine(captionWork) ? <><span className="sep" /><span className="mt">{mediumYearLine(captionWork)}</span></> : null}
            {captionWork.series ? <><span className="sep" /><span className="mt">{captionWork.series}</span></> : null}</>
            : <span className="mt">{model.draftPreview ? model.draftPreview.copy.caption : "A gallery wall awaiting its first work."}</span>}
          <span className="sp" />{model.draftPreview ? null : <span className="mt">{model.stats.works} works{model.isPublic ? "" : ` · ${model.stats.materials} ${model.materialsLabel.toLowerCase()}`}</span>}
        </div>
      </div>
    </div>
    <nav className="sw-tabbar" aria-label="Sections">
      {nav.map(({ key, label, Icon }) => <button key={key} type="button" data-nav-key={key} aria-label={label}
        aria-current={model.section === key && !model.workId ? "page" : undefined}
        className={model.section === key && !model.workId ? "on" : ""} onClick={() => model.goSection(key)}>
        <Icon size={model.phone ? 20 : 18} strokeWidth={1.8} aria-hidden="true" />{model.phone ? null : label}
      </button>)}
    </nav>
  </>;
}
