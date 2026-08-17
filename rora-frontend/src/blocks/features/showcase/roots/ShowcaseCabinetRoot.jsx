// CATALOGUE CABINET — showcase.layout.cabinet.v1
//
// Placement only. One runtime, one Composer, one detail instance, one discussion
// and one dialog all arrive from the host above layout resolution.
//
// The approved thesis: the archive orients first. An archive front-matter
// masthead carries the identity plus a provenance line; a destination strip sits
// directly beneath it; a standing index column holds Series/medium/year facets,
// a materials index and an artist provenance card. The canvas is a catalogue of
// RECORDS — an aspect-honest plate paired with structured label/value
// provenance — led by one bounded lead band. Opening a work turns the canvas
// into an inspection desk while the index stays exactly where it was.
import { useMemo, useRef, useState } from "react";
import {
  Archive, ArrowRight, File as FileIcon, FileText, Filter, Layers,
  Link2, Lock, PencilLine, Plus, Share2, Users, X,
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
import { formatWorkDate } from "../showcaseWork.js";

const RESOURCE_ICON = { text: FileText, link: Link2, pdf: FileIcon, file: FileIcon };

function countBy(works, key) {
  const counts = new Map();
  for (const work of works) {
    const value = String(work?.[key] || "").trim();
    if (value) counts.set(value, (counts.get(value) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => (b.count - a.count) || a.value.localeCompare(b.value));
}

function yearSpan(works) {
  const years = works.map((work) => work.year).filter(Boolean).sort();
  if (!years.length) return "";
  return years[0] === years[years.length - 1] ? years[0] : `${years[0]}–${years[years.length - 1]}`;
}

/* ── the standing index (and the same body inside the compact sheet) ───────── */
function CabinetIndex({ model, close = null }) {
  const mediums = useMemo(() => countBy(model.works, "medium"), [model.works]);
  const years = useMemo(() => countBy(model.works, "year"), [model.works]);
  const artistName = model.artist?.displayName || "";
  const leave = (run) => { close?.(); run(); };

  return (
    <div className="sc-index-content">
      <section>
        <div className="grp">Series <span className="n">{model.seriesFacets.length} group{model.seriesFacets.length === 1 ? "" : "s"}</span></div>
        <div className="sc-facetlist">
          <button type="button" className="sc-facet" aria-pressed={model.seriesKey === "all"}
            onClick={() => leave(() => model.selectSeries(null))}>
            All works<span className="n">{model.stats.works}</span>
          </button>
          {model.seriesFacets.map((facet) => (
            <button key={facet.seriesKey} type="button" className="sc-facet"
              aria-pressed={model.seriesKey === facet.seriesKey}
              onClick={() => leave(() => model.selectSeries(facet))}>
              {facet.series}<span className="n">{facet.count}</span>
            </button>
          ))}
        </div>
        <p className="sc-facetnote">A series is a name repeated on works — a facet, not a folder.</p>
      </section>

      {mediums.length ? (
        <section>
          <div className="grp">Medium</div>
          <div className="sc-facetlist">
            {mediums.slice(0, 5).map((row) => (
              <div key={row.value} className="sc-index-row"><span>{row.value}</span><span className="n">{row.count}</span></div>
            ))}
          </div>
        </section>
      ) : null}

      {years.length ? (
        <section>
          <div className="grp">Year</div>
          <div className="sc-yearrow">
            {years.slice(0, 6).map((row) => (
              <span key={row.value} className="sc-yearchip">{row.value}<span className="ct">{row.count}</span></span>
            ))}
          </div>
        </section>
      ) : null}

      {!model.isPublic ? (
        <section>
          <div className="grp">{model.materialsLabel} <span className="n">{model.stats.materials}</span></div>
          {model.resourcesError ? (
            <p className="sc-facetnote warn">Could not load materials — open the destination to retry.</p>
          ) : model.resourcesLoading ? (
            <p className="sc-facetnote">Loading…</p>
          ) : !model.resources.length ? (
            <p className="sc-facetnote">Nothing on the shelf yet.</p>
          ) : (
            <>
              {model.resources.slice(0, 4).map((resource) => {
                const type = String(resource.resource_type || resource.resourceType || "file").toLowerCase();
                const Icon = RESOURCE_ICON[type] || FileIcon;
                const visibility = String(resource.visibility || "public");
                return (
                  <button key={resource.id} type="button" className="sc-idxmat" data-mat-id={resource.id}
                    onClick={() => leave(() => model.openResource(resource))}>
                    <span className="ic"><Icon size={15} /></span>
                    <span className="t">{resource.title}</span>
                    {visibility !== "public"
                      ? (visibility === "private" ? <Lock size={12} /> : <Users size={12} />)
                      : null}
                  </button>
                );
              })}
              {model.resources.length > 4 ? (
                <button type="button" className="sw-alink" onClick={() => leave(() => model.goSection("materials"))}>
                  All {model.resources.length} materials <ArrowRight size={11} />
                </button>
              ) : null}
            </>
          )}
        </section>
      ) : null}

      <div className="sc-idxcard">
        <div className="who">
          <span className="av" aria-hidden="true">
            {model.artist?.avatar
              ? <img src={model.artist.avatar} alt="" />
              : (artistName.trim().charAt(0).toUpperCase() || "·")}
          </span>
          <span className="tx">
            <span className="grp">Artist</span>
            <span className="nm">{artistName || "Artist record"}</span>
          </span>
        </div>
        {model.artist?.bio ? <p>{model.artist.bio}</p> : <p className="absent">No biography recorded yet.</p>}
        <button type="button" className="sw-alink sc-prov-artist" onClick={() => leave(() => model.goSection("about"))}>
          Provenance &amp; profile <ArrowRight size={11} />
        </button>
      </div>
    </div>
  );
}

/* ── one catalogue RECORD: aspect-honest plate + structured provenance ─────── */
function Record({ model, work }) {
  const facts = [
    ["Medium", work.medium],
    ["Year", work.year],
    ["Series", work.series || "—"],
    ["Size", work.dimensions],
    ["Materials", work.resourceIds.length || ""],
    ["Views", work.viewCount || ""],
  ].filter(([, value]) => value !== "" && value !== null && value !== undefined);
  // An <article>, not a <button>: a record carries a heading and a definition
  // list, which are not valid button content. The plate and the title are the
  // two activation targets, and the plate keeps `data-work-id` first so exact
  // focus restoration returns to the record the viewer opened.
  return (
    <article className="sc-rec" data-work-record={work.id} style={{ "--sc-ar": showcaseAspectRatio(work) }}>
      <button type="button" className="plate" data-work-id={work.id}
        aria-label={`Inspect ${work.title}`} onClick={() => model.openWork(work)}>
        <ShowcaseArtwork work={work} alt="" icon={16} />
      </button>
      <div className="body">
        <span className="tags">
          {work.featured ? <span className="sw-seldot"><span className="d" />Lead record</span> : null}
          {model.isOwnerView && work.visibility !== "public"
            ? <span className="sw-chip">{work.visibility === "private" ? "Private" : "Members"}</span> : null}
          {work.image?.kind === "unavailable" ? <span className="sw-chip warn">Image unavailable</span> : null}
        </span>
        <h3 className="t">
          <button type="button" className="sc-rec-open" onClick={() => model.openWork(work)}>{work.title}</button>
        </h3>
        {work.statement ? <p className="excerpt">{work.statement}</p> : null}
        <dl className="meta">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className={label === "Series" ? "series" : undefined}>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}

function LeadRecord({ model, work }) {
  const facts = [
    ["Medium", work.medium],
    ["Year", work.year],
    ["Series", work.series],
    ["Dimensions", work.dimensions],
    ["Credits", work.credits],
    ["Published", formatWorkDate(work.publishedAt)],
  ].filter(([, value]) => value).slice(0, 4);
  return (
    <>
      <div className="sw-sec sc-featuring">
        <h3 className="sc-featuring-title">Featuring</h3>
        <span className="ct">one lead record</span>
      </div>
      <div className="sc-lead" data-role="featured">
        <div className="art">
          <ShowcaseArtwork work={work} alt={work.title} icon={26} />
          <button type="button" className="open" data-work-id={work.id}
            aria-label={`Open ‘${work.title}’`} onClick={() => model.openWork(work)} />
        </div>
        <div className="body">
          <span className="sw-seldot"><span className="d" />Featured work</span>
          <h3 className="sc-lead-title">{work.title}</h3>
          {work.statement ? <p className="stmt">{work.statement}</p> : null}
          <dl className="sc-leadfacts">
            {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <div className="acts">
            <button type="button" className="sw-btn sm" onClick={() => model.openWork(work)}>Open the record</button>
            {model.canShare ? (
              <button type="button" className="sw-ghostbtn" onClick={() => void model.shareWork(work)}><Share2 size={13} /> Share</button>
            ) : null}
            {model.canEdit ? (
              <button type="button" className="sw-ghostbtn" data-focus-key="featured-edit"
                onClick={() => model.openCompose(work, '[data-focus-key="featured-edit"]')}><PencilLine size={13} /> Edit</button>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

function CabinetCatalogue({ model, heading, blurb, includeLead }) {
  const works = model.sortedWorks;
  const lead = includeLead ? model.featured : null;
  const records = lead ? works.filter((work) => String(work.id) !== String(lead.id)) : works;
  return (
    <div className="sc-pad">
      <header className="sc-cathd">
        <div className="tx">
          <h2 data-showcase-destination-heading tabIndex={-1} className="sc-works-title">{heading}</h2>
          <p>{blurb}</p>
        </div>
        <span className="sc-sp" />
        {model.canPublish ? (
          <button type="button" className="sw-btn sm" data-focus-key="new-work"
            onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
        ) : null}
      </header>

      {model.setup.visible ? <div className="sc-setupslot"><ShowcaseSetupRegion setup={model.setup} /></div> : null}

      {model.loading && !works.length ? <div className="sw-state">Opening the catalogue…</div>
        : !works.length && model.seriesKey !== "all" ? (
          // A filter that matches nothing is not an empty archive.
          <div className="sw-empty" data-role="collection-empty">
            <div className="ei"><Filter size={22} strokeWidth={1.6} /></div>
            <h3>Nothing under this filter</h3>
            <p>No works carry this series name yet.</p>
            <div className="acts"><button type="button" className="sw-btn sm" onClick={() => model.selectSeries(null)}>Show every work</button></div>
          </div>
        ) : !works.length ? (
          <ShowcaseCollectionEmpty model={model} icon={Archive}
            title={model.canPublish ? "No catalogue records yet" : "This archive is empty"}
            body={model.canPublish
              ? "The cabinet is ready for its first accession. An image and a title are all you need."
              : "The artist has not published any work here yet."}
            action="New work" headingLevel={3} />
        ) : (
          <>
            {lead ? <LeadRecord model={model} work={lead} /> : null}
            <div className="sc-sortline">
              <span>{works.length} record{works.length === 1 ? "" : "s"}</span>
              {model.seriesKey !== "all" ? (
                <>
                  <span className="sep" />
                  <span className="active">{model.activeSeriesFacet?.series || model.seriesLabel || "Ungrouped"}</span>
                  <button type="button" className="sw-alink" onClick={() => model.selectSeries(null)}><X size={11} /> Clear filter</button>
                </>
              ) : null}
              <span className="sc-sp" />
              <span>order: featured, then newest</span>
            </div>
            {records.length ? (
              <div className="sc-records">
                {records.map((work) => <Record key={work.id} model={model} work={work} />)}
              </div>
            ) : null}
            <ShowcaseLoadMore model={model} />
          </>
        )}
    </div>
  );
}

function CabinetSeries({ model }) {
  return (
    <div className="sc-pad">
      <header className="sc-cathd">
        <div className="tx">
          <h2 data-showcase-destination-heading tabIndex={-1} className="sc-works-title">Series groups</h2>
          <p>
            Each group is a series name repeated across works, aggregated into a count. Opening one filters the
            catalogue — nothing here is created, renamed or deleted.
          </p>
        </div>
      </header>
      {model.seriesFacets.length ? (
        <div className="sc-register">
          {model.seriesFacets.map((facet) => {
            const works = model.works.filter((work) => work.seriesKey === facet.seriesKey);
            const span = yearSpan(works);
            const mediums = countBy(works, "medium").map((row) => row.value).slice(0, 2).join(", ");
            return (
              <button key={facet.seriesKey} type="button" className="sc-grouprow" data-series-key={facet.seriesKey}
                onClick={() => model.openSeries(facet)}>
                <span className="tx">
                  <span className="nm">{facet.series}</span>
                  <span className="sub">
                    {facet.count} work{facet.count === 1 ? "" : "s"}
                    {span ? ` · ${span}` : ""} · {mediums || "medium unrecorded"}
                  </span>
                </span>
                <span className="sc-thumbs">
                  {works.slice(0, 4).map((work) => (
                    <span key={work.id}><ShowcaseArtwork work={work} alt="" icon={12} /></span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <ShowcaseCollectionEmpty model={model} icon={Layers} title="No series yet"
          body={model.canPublish
            ? "Type the same series name on two works and they group. There is no series object to create."
            : "The archive has no series records yet."}
          action="New work" headingLevel={3} />
      )}
    </div>
  );
}

export default function ShowcaseCabinetRoot({ model }) {
  const [indexOpen, setIndexOpen] = useState(false);
  const indexTriggerRef = useRef(null);
  const restoreIndexFocusRef = useRef(true);
  const { stacked } = useShowcaseBands();
  const phase = showcaseStagePhase(model);
  const nav = showcaseDestinations(model);
  const artistName = model.artist?.displayName || "";

  const openIndex = (event) => {
    indexTriggerRef.current = event.currentTarget;
    restoreIndexFocusRef.current = true;
    setIndexOpen(true);
  };
  const closeForNavigation = () => { restoreIndexFocusRef.current = false; setIndexOpen(false); };

  const stripCount = {
    wall: "", works: model.stats.works, series: model.seriesFacets.length,
    materials: model.stats.materials, about: "",
  };

  function canvasBody() {
    if (phase === "composer" || phase === "error") return <div className="sc-pad"><ShowcaseStageGate model={model} /></div>;
    if (phase === "work") {
      return (
        <div className="sc-desk">
          <div className="sc-deskbar">
            <span className="sw-lbl">Inspection desk</span>
            <span className="sw-lbl steel">record {model.workId}</span>
            <span className="sc-sp" />
            <span className="sw-lbl">{model.seriesKey !== "all" ? "within series filter" : "within the catalogue"}</span>
          </div>
          <div className="sc-deskbody"><ShowcaseStageGate model={model} workHeadingLevel={2} /></div>
        </div>
      );
    }
    if (model.section === "series") return <CabinetSeries model={model} />;
    // The masthead already owns the page's h1, so these destinations get the
    // Cabinet's own h2 front matter instead of nesting a second h1.
    if (model.section === "materials") {
      return (
        <div className="sc-pad">
          <header className="sc-cathd">
            <div className="tx">
              <h2 data-showcase-destination-heading tabIndex={-1} className="sc-works-title">{model.materialsLabel}</h2>
              <p>
                Press notes, files, links and credits that support this wall. Private materials stay limited to
                people with access; every open asks Resource Core for a fresh grant.
              </p>
            </div>
          </header>
          <ShowcaseMaterialsDestination model={model} header={false} />
        </div>
      );
    }
    if (model.section === "about") return <div className="sc-pad"><ShowcaseAboutDestination model={model} headingLevel={2} /></div>;
    return (
      <CabinetCatalogue
        model={model}
        includeLead={model.section === "wall"}
        heading={model.section === "wall" ? `${model.worksOwnerLabel}Catalogue` : `${model.worksOwnerLabel}Works`}
        blurb={model.section === "wall"
          ? "Everything on this wall, in one catalogue: the lead record first, then every work with its own provenance."
          : "The complete cursor-backed collection. Filter by series, medium or year in the index."}
      />
    );
  }

  return (
    <div className="sc-root" data-showcase-layout-root="cabinet" data-stacked={stacked ? "true" : undefined}>
      {/* ── masthead: archive front matter + provenance line ───────────────── */}
      <header className="sc-mast">
        <div className="sc-mast-id">
          <div className="sc-kick"><span>{model.verseName}</span><span className="sep" /><span>Catalogue of works</span></div>
          <h1 className="sc-title">{model.wallTitle}</h1>
          <div className="sc-prov">
            {artistName ? (
              <>
                <button type="button" className="sc-prov-artist" onClick={() => model.goSection("about")}>{artistName}</button>
                <span className="sep" />
              </>
            ) : null}
            <span>{model.stats.works} works</span>
            <span className="sep" />
            <span>{model.stats.series} series</span>
            {!model.isPublic ? <><span className="sep" /><span>{model.stats.materials} materials</span></> : null}
            {model.wallStatement ? <><span className="sep" /><span className="stmt">{model.wallStatement}</span></> : null}
          </div>
        </div>
        <div className="sc-mast-actions">
          {model.canPublish ? (
            <button type="button" className="sw-btn primary sm" data-focus-key="new-work"
              onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
          ) : null}
          {model.canShare ? (
            <button type="button" className="sw-ghostbtn" onClick={() => void model.shareWall()}><Share2 size={13} /> Share wall</button>
          ) : null}
        </div>
      </header>

      {/* ── destination strip ──────────────────────────────────────────────── */}
      <nav className="sc-strip" aria-label="Catalogue destinations">
        {nav.map(({ key, label, Icon }) => (
          <button key={key} type="button" data-nav-key={key} className="sc-tab"
            aria-current={model.section === key && !model.workId ? "page" : undefined}
            onClick={() => model.goSection(key)}>
            <span className="ic"><Icon size={16} /></span>{label}
            {stripCount[key] ? <span className="ct">{stripCount[key]}</span> : null}
          </button>
        ))}
        <span className="sc-sp" />
        {stacked ? (
          <button ref={indexTriggerRef} type="button" className="sw-ghostbtn sc-indexbtn"
            aria-expanded={indexOpen} onClick={openIndex}><Filter size={14} /> Index &amp; filters</button>
        ) : null}
      </nav>

      {/* the active facet stays visible outside the sheet at compact widths */}
      {stacked && model.seriesKey !== "all" ? (
        <div className="sc-filterbar" data-role="active-facet">
          <span className="sw-lbl">Filtered</span>
          <button type="button" className="sw-set on" onClick={() => model.selectSeries(null)}>
            {model.activeSeriesFacet?.series || model.seriesLabel || "Ungrouped"}<X size={11} />
          </button>
        </div>
      ) : null}

      <div className="sc-body">
        {!stacked ? <aside className="sc-index" aria-label="Catalogue index"><CabinetIndex model={model} /></aside> : null}
        <main className="sc-canvas" data-showcase-scroll-owner>{canvasBody()}</main>
      </div>

      {indexOpen ? (
        <ShowcaseDialog title="Index &amp; filters" sheet onClose={() => setIndexOpen(false)}
          returnFocus={indexTriggerRef.current} restoreFocusRef={restoreIndexFocusRef} className="sc-index-sheet">
          <div className="sc-sheet-body"><CabinetIndex model={model} close={closeForNavigation} /></div>
        </ShowcaseDialog>
      ) : null}
    </div>
  );
}
