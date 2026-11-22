import { canShareRecipeWork } from "../../recipeShare.js";
import ShowcasePhoneHome from "../presentation/ShowcasePhoneHome.jsx";
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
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
  ArrowRight, File as FileIcon, FileText, Filter,
  Link2, Lock, PencilLine, Plus, Send as Share2, Users, X,
} from "lucide-react";
import ShowcaseDialog from "../presentation/ShowcaseDialog.jsx";
import ShowcaseWorkTap from "../ShowcaseWorkTap.jsx";
import useShowcaseSectionSwipe from "../useShowcaseSectionSwipe.js";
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
import { artistAvatarSrc } from "../showcaseImage.js";
import { formatWorkDate } from "../showcaseWork.js";
// Track A / A2a — outreach draft preview mode (`model.draftPreview`, absent live).
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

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

/* ══ THE UNFILLED CATALOGUE SHEET ════════════════════════════════════════════
 * An empty Cabinet is a catalogue opened before its first accession, not a blank
 * database. The structure that carries it is the RECORD'S OWN SHAPE drawn
 * unfilled: the column headings a catalogue carries (its field names, never
 * data), then ruled record slots whose value cells are explicitly blank. It
 * invents no accession number, no title, no date, no thumbnail and no filter —
 * every rule is drawn from the wall's line role, and the whole sheet is hidden
 * from assistive technology because the honest words sit in the front matter
 * beside it. */
const SHEET_COLUMNS = ["Plate", "Record", "Medium", "Year"];

function CabinetSheet({ rules = 3 }) {
  return (
    <div className="sc-sheet" data-role="empty-sheet" aria-hidden="true">
      <div className="sc-sheet-hd">
        {SHEET_COLUMNS.map((column) => <span key={column}>{column}</span>)}
      </div>
      {Array.from({ length: Math.max(1, rules) }, (_, index) => (
        <div className="sc-sheet-rule" key={index}>
          <span className="plate" />
          <span className="lines"><span className="l1" /><span className="l2" /></span>
          <span className="v">—</span>
          <span className="v">—</span>
        </div>
      ))}
    </div>
  );
}

/* The Series register drawn unfilled — the same ruled rows, no fabricated group
 * names, no thumbnail strip. */
function CabinetEmptyRegister({ rules = 2 }) {
  return (
    <div className="sc-sheet register" data-role="empty-sheet" aria-hidden="true">
      <div className="sc-sheet-hd"><span>Group</span><span>Works</span><span>Years</span></div>
      {Array.from({ length: Math.max(1, rules) }, (_, index) => (
        <div className="sc-sheet-rule row" key={index}>
          <span className="lines"><span className="l1" /></span>
          <span className="v">—</span>
          <span className="v">—</span>
        </div>
      ))}
    </div>
  );
}

/* ══ THE COPY LEDGER ═════════════════════════════════════════════════════════
 * The Cabinet's own voice — a catalogue, a register, a record. One heading, one
 * sentence, action labels that name their result, and a different message for
 * every one of empty / filtered / withheld. Nothing owner-directed reaches a
 * viewer who is not the owner, and no privacy or moderation reason is named. */
function firstRecordAction(model) {
  if (!model.canPublish) return null;
  return {
    label: "Add the first record",
    focusKey: "empty-create",
    on: () => model.openCompose(null, '[data-focus-key="empty-create"]'),
  };
}

function catalogueEmptyCopy(model, absence, onClear) {
  // A draft preview describes the region; it reports no absence.
  if (absence === "preview") {
    return { label: "Catalogue", body: model.draftPreview.copy.works, placeholderKind: "showcase-works" };
  }
  if (absence === "withheld") {
    const count = Number(model.stats.works) || 0;
    return {
      label: "Catalogue",
      heading: "These records are not open to you",
      body: `The catalogue lists ${count} record${count === 1 ? "" : "s"}, and none of them are open at your level of access.`,
    };
  }
  if (absence === "filtered") {
    const name = model.activeSeriesFacet?.series || model.seriesLabel || "";
    return {
      label: "Filtered",
      heading: "No records under this filter",
      body: name
        ? `No record in this catalogue carries the series name “${name}”.`
        : "No record in this catalogue carries the series name you are filtering by.",
      action: { label: "Show every record", icon: null, focusKey: "empty-clear", on: onClear },
    };
  }
  if (model.canPublish) {
    return {
      label: "Catalogue · no records",
      heading: "The catalogue is open and empty",
      body: "Add the first record and the register begins. An image and a title are enough; medium, year and dimensions can be filled in afterwards.",
      action: firstRecordAction(model),
    };
  }
  return {
    label: "Catalogue",
    heading: "Nothing has been accessioned yet",
    body: "This catalogue is prepared and its front matter is complete, but no record has been published into it.",
  };
}

function registerEmptyCopy(model) {
  if (model.draftPreview) {
    return { label: "Series register", body: model.draftPreview.copy.series, placeholderKind: "showcase-series" };
  }
  return {
    label: "Series register",
    heading: "The register has no groups",
    body: model.canPublish
      ? "A group is a series name repeated across records — write the same name on two of them and it appears here. There is no group to create."
      : "No series name is repeated across this catalogue's records yet.",
    action: model.canPublish && !model.works.length ? firstRecordAction(model) : null,
  };
}

/* ══ THE INDEX'S STATED-EMPTY REGISTER ═══════════════════════════════════════
 * Every register in the index that has nothing in it says so through this ONE
 * bounded marker. Before, an empty index spoke in three different voices — a
 * left-ruled line for Medium/Year, an unbounded footnote for Materials, a second
 * unbounded footnote under Series — which is what read as scattered: three
 * absences with no edges between them and no edges around them. One bounded box
 * per register makes each absence its own object, and the register heading above
 * it still names which register is empty. */
function IndexEmpty({ tone, children }) {
  return <p className="sc-idxempty" data-tone={tone || undefined}>{children}</p>;
}

/* ── the standing index (and the same body inside the compact sheet) ───────── */
function CabinetIndex({ model, close = null }) {
  const mediums = useMemo(() => countBy(model.works, "medium"), [model.works]);
  const years = useMemo(() => countBy(model.works, "year"), [model.works]);
  const artistName = model.artist?.displayName || "";
  const avatarSrc = artistAvatarSrc(model.artist);
  const leave = (run) => { close?.(); run(); };

  // Materials is a member-only register: a public viewer never sees it, so it
  // cannot be the one register that keeps the column looking filled.
  const materialsShown = !model.isPublic;
  const materialsEmpty = !model.resourcesError && !model.resources.length;
  // "The whole thing is empty" is decided over the registers the viewer is
  // ACTUALLY shown, never over the full set — otherwise a public wall could
  // never reach the state even when its column is visibly blank. It is also only
  // decided once BOTH loads have settled: every register starts out empty, so
  // deciding during the load draws the whole-column border and then takes it
  // away again the moment the first record lands.
  const settled = showcaseAbsence(model) !== "loading" && !model.resourcesLoading;
  const preview = model.draftPreview || null;
  const registersEmpty = !preview && settled
    && !model.seriesFacets.length && !mediums.length && !years.length
    && (!materialsShown || materialsEmpty);

  return (
    <div className="sc-index-content">
      {/* When every register is empty the whole stack is bounded once, so the
          column reads as one declared state rather than a scatter of notes. */}
      <div className="sc-idxregisters" data-empty={registersEmpty ? "true" : undefined}>
        {registersEmpty ? <p className="sc-idxvoid">Index · empty</p> : null}

        <section>
          <div className="grp">Series {preview ? null : <span className="n">{model.seriesFacets.length} group{model.seriesFacets.length === 1 ? "" : "s"}</span>}</div>
          <div className="sc-facetlist">
            <button type="button" className="sc-facet" aria-pressed={model.seriesKey === "all"}
              onClick={() => leave(() => model.selectSeries(null))}>
              All works{preview ? null : <span className="n">{model.stats.works}</span>}
            </button>
            {model.seriesFacets.map((facet) => (
              <button key={facet.seriesKey} type="button" className="sc-facet"
                aria-pressed={model.seriesKey === facet.seriesKey}
                onClick={() => leave(() => model.selectSeries(facet))}>
                {facet.series}<span className="n">{facet.count}</span>
              </button>
            ))}
          </div>
          {preview
            ? <DraftPlaceholder kind="showcase-series" compact>{preview.copy.series}</DraftPlaceholder>
            : model.seriesFacets.length
              ? <p className="sc-facetnote">A series is a name repeated on works — a facet, not a folder.</p>
              : <IndexEmpty>No series recorded yet. Repeat one name across two records and a group opens here.</IndexEmpty>}
        </section>

        {/* The Medium and Year registers stay in the index even before anything is
            recorded in them. Dropping the headings entirely was what left an empty
            catalogue's index a near-blank column; a stated empty register is front
            matter, and it fabricates no row. */}
        <section>
          <div className="grp">Medium</div>
          {mediums.length ? (
            <div className="sc-facetlist">
              {mediums.slice(0, 5).map((row) => (
                <div key={row.value} className="sc-index-row"><span>{row.value}</span><span className="n">{row.count}</span></div>
              ))}
            </div>
          ) : preview
            ? <DraftPlaceholder kind="showcase-medium" compact>{preview.copy.medium}</DraftPlaceholder>
            : <IndexEmpty>No medium recorded yet</IndexEmpty>}
        </section>

        <section>
          <div className="grp">Year</div>
          {years.length ? (
            <div className="sc-yearrow">
              {years.slice(0, 6).map((row) => (
                <span key={row.value} className="sc-yearchip">{row.value}<span className="ct">{row.count}</span></span>
              ))}
            </div>
          ) : preview
            ? <DraftPlaceholder kind="showcase-year" compact>{preview.copy.year}</DraftPlaceholder>
            : <IndexEmpty>No year recorded yet</IndexEmpty>}
        </section>

        {materialsShown ? (
          <section>
            <div className="grp">{model.materialsLabel} <span className="n">{model.stats.materials}</span></div>
            {model.resourcesError ? (
              <IndexEmpty tone="warn">Could not load materials — open the destination to retry.</IndexEmpty>
            ) : model.resourcesLoading ? (
              <IndexEmpty>Loading…</IndexEmpty>
            ) : !model.resources.length ? (
              <IndexEmpty>Nothing on the shelf yet</IndexEmpty>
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
      </div>

      {/* The provenance card is the column's FOOT, not another register: it is
          never empty (an artist always has at least a name), so standing it at
          the bottom behind a rule keeps it out of the run of absences above. */}
      <div className="sc-idxfoot">
        <div className="sc-idxcard">
          <div className="who">
            <span className="av" aria-hidden="true">
              {avatarSrc
                ? <ProtectedImage src={avatarSrc} alt="" />
                : (artistName.trim().charAt(0).toUpperCase() || "·")}
            </span>
            <span className="tx">
              <span className="grp">Artist</span>
              <span className="nm">{preview ? "Artist" : artistName || "Artist record"}</span>
            </span>
          </div>
          {preview
            ? <DraftPlaceholder kind="showcase-artist" compact>{preview.copy.artist}</DraftPlaceholder>
            : model.artist?.bio ? <p>{model.artist.bio}</p> : <p className="absent">No biography recorded yet.</p>}
          <button type="button" className="sw-alink sc-prov-artist" onClick={() => leave(() => model.goSection("about"))}>
            Provenance &amp; profile <ArrowRight size={11} />
          </button>
        </div>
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
      {/* Refinement list 03 (I1): a double tap on the plate stars the work; a single tap opens it. */}
      <ShowcaseWorkTap work={work} isPublic={model.isPublic} onOpen={model.openWork} className="plate" data-work-id={work.id}
        aria-label={`Inspect ${work.title}`} burstSize={48}>
        <ShowcaseArtwork work={work} alt="" icon={16} />
      </ShowcaseWorkTap>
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
          <ShowcaseWorkTap work={work} isPublic={model.isPublic} onOpen={model.openWork} className="open" data-work-id={work.id}
            aria-label={`Open ‘${work.title}’`} />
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
            {canShareRecipeWork(work) ? (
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

function CabinetCatalogue({ model, heading, blurb, includeLead, stacked = false, phone = false, short = false }) {
  const works = model.sortedWorks;
  const lead = includeLead ? model.featured : null;
  const records = lead ? works.filter((work) => String(work.id) !== String(lead.id)) : works;
  const absence = showcaseAbsence(model);
  // The filter is cleared where it was set: the compact filter bar's chip, the
  // standing index's All-works facet, or the catalogue heading as the fallback.
  const clearFilter = () => {
    model.selectSeries(null);
    showcaseRefocus([
      ".sc-filterbar .sw-set",
      '.sc-index .sc-facet[aria-pressed="true"]',
      ".sc-index .sc-facet",
      "[data-showcase-destination-heading]",
    ]);
  };
  return (
    <div className="sc-pad">
      <header className="sc-cathd">
        <div className="tx">
          <h2 data-showcase-destination-heading tabIndex={-1} className="sc-works-title">{heading}</h2>
          {/* When the catalogue is absent, the empty board's own explanation
              says everything this blurb says and more. Keeping both pushed the
              one authorized action below the fold at 320px. */}
          {absence === "present" ? <p>{blurb}</p> : null}
        </div>
        <span className="sc-sp" />
        {/* The masthead already carries the standing New work control. On an
            absent catalogue the empty board owns the one contextual primary, so
            this header does not offer a third copy of the same action. */}
        {model.canPublish && absence === "present" ? (
          <button type="button" className="sw-btn sm" data-focus-key="new-work"
            onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
        ) : null}
      </header>

      {/* On a SHORT frame the onboarding band collapses to its bounded pill —
          the same move the Promenade makes on compact bands — so the catalogue's
          one authorized action still lands above the fold at 200% zoom. */}
      {model.setup.visible
        ? <div className="sc-setupslot"><ShowcaseSetupRegion setup={model.setup} collapsed={short} /></div>
        : null}

      {absence === "loading" ? <div className="sw-state">Opening the catalogue…</div>
        : absence !== "present" ? (
          <>
            {/* the catalogue's own sort line survives an empty register, stating
                the count it actually has rather than reserving a void */}
            {absence === "preview" ? null : <div className="sc-sortline">
              <span>{absence === "filtered" ? "no records under this filter" : "no records"}</span>
              {/* The active facet stays NAMED here — that is the persistent
                  coordinate — but its clear does not: the board's own primary
                  sits directly below, and the compact filter bar already carries
                  a chip, so a third copy would be the duplication the brief
                  forbids. */}
              {absence === "filtered" ? (
                <>
                  <span className="sep" />
                  <span className="active">{model.activeSeriesFacet?.series || model.seriesLabel || "Ungrouped"}</span>
                </>
              ) : <><span className="sep" /><span>nothing to filter</span></>}
            </div>}
            <div className="sc-empty" data-empty={absence}>
              <ShowcaseEmptyBoard className="sc-eb" state={absence} headingLevel={3}
                {...catalogueEmptyCopy(model, absence, clearFilter)} />
              {/* the sheet is sized to the band, so a wide canvas is composed
                  rather than trailing off into blank page */}
              <CabinetSheet rules={phone ? 2 : (stacked ? 3 : 4)} />
            </div>
          </>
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
                    {/* Dates and mediums come from the loaded works; a group whose
                        works are filtered out of view keeps just its count. */}
                    {span ? ` · ${span}` : ""}{works.length ? ` · ${mediums || "medium unrecorded"}` : ""}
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
        // A register with no groups keeps the register's rules and heading rather
        // than becoming a full-page void.
        <div className="sc-empty" data-empty="empty">
          <ShowcaseEmptyBoard className="sc-eb" state={model.draftPreview ? "preview" : "empty"} headingLevel={3} {...registerEmptyCopy(model)} />
          <CabinetEmptyRegister rules={2} />
        </div>
      )}
    </div>
  );
}

export default function ShowcaseCabinetRoot({ model }) {
  const [indexOpen, setIndexOpen] = useState(false);
  const indexTriggerRef = useRef(null);
  const restoreIndexFocusRef = useRef(true);
  const { stacked, phone, short } = useShowcaseBands();
  const phase = showcaseStagePhase(model);
  const nav = showcaseDestinations(model);
  const artistName = model.artist?.displayName || "";
  const firstRun = phase === "destination" && model.section === "wall" && showcaseAbsence(model) === "empty";
  // A phone moves between the strip's sections with a sideways swipe too.
  const canvasRef = useRef(null);
  useShowcaseSectionSwipe(canvasRef, {
    enabled: model.phone && phase === "destination", keys: nav.map(({ key }) => key), current: model.section, go: model.goSection,
  });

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
    // On a phone an opened series is its own page: its works, under its name
    // (owner, 25 Oct). Back returns to the series groups.
    if (model.section === "series" && model.phone && model.seriesKey !== "all") {
      const count = model.activeSeriesFacet?.count;
      return <CabinetCatalogue model={model} stacked={stacked} phone={phone} short={short} includeLead={false}
        heading={model.activeSeriesFacet?.series || model.seriesLabel || "Series"}
        blurb={count ? `${count} work${count === 1 ? "" : "s"} in this series.` : "Every work in this series."} />;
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
    return model.phone && model.section === "wall" ? <ShowcasePhoneHome model={model} layout="cabinet" empty={
      <ShowcaseEmptyBoard className="sc-eb" state={showcaseAbsence(model)} headingLevel={2}
        {...catalogueEmptyCopy(model, showcaseAbsence(model), () => model.selectSeries(null))} />} /> : (
      <CabinetCatalogue
        model={model}
        stacked={stacked}
        phone={phone}
        short={short}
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
      {/* ── masthead: the identity, and the provenance line opposite it ─────
          The identity is the ONE thing on the left, at full size: the kicker
          that used to sit above it repeated the Verse name and the layout's own
          category back at a reader already looking at both, and pushed the title
          down a line for it. The provenance line — artist, counts, statement —
          now stands at the far right of the same band, so the masthead is read
          as two facing columns instead of one stack of three labels. */}
      <header className="sc-mast">
        <div className="sc-mast-id">
          <h1 className="sc-title">{model.wallTitle}</h1>
        </div>
        <div className="sc-mast-side">
          <div className="sc-prov">
            {artistName ? (
              <>
                <button type="button" className="sc-prov-artist" onClick={() => model.goSection("about")}>{artistName}</button>
                <span className="sep" />
              </>
            ) : null}
            {model.draftPreview ? <>
              <span>Works</span>
              <span className="sep" />
              <span>Series</span>
            </> : <>
              <span>{model.stats.works} works</span>
              <span className="sep" />
              <span>{model.stats.series} series</span>
              {!model.isPublic ? <><span className="sep" /><span>{model.stats.materials} materials</span></> : null}
            </>}
            {model.wallStatement ? <><span className="sep" /><span className="stmt">{model.wallStatement}</span></> : null}
          </div>
          <div className="sc-mast-actions">
            {!firstRun && model.canPublish ? (
              <button type="button" className="sw-btn primary sm" data-focus-key="new-work"
                onClick={() => model.openCompose(null, '[data-focus-key="new-work"]')}><Plus size={14} /> New work</button>
            ) : null}
            {!firstRun && model.canShare ? (
              <button type="button" className="sw-ghostbtn" onClick={() => void model.shareWall()}><Share2 size={13} /> Share wall</button>
            ) : null}
          </div>
        </div>
      </header>

      {/* ── destination strip ──────────────────────────────────────────────── */}
      <nav className="sc-strip" aria-label="Catalogue destinations">
        {nav.map(({ key, label, Icon }) => (
          <button key={key} type="button" data-nav-key={key} className="sc-tab" aria-label={label}
            aria-current={model.section === key && !model.workId ? "page" : undefined}
            onClick={() => model.goSection(key)}>
            <span className="ic"><Icon size={model.phone ? 20 : 16} aria-hidden="true" /></span>{model.phone ? null : label}
            {stripCount[key] ? <span className="ct">{stripCount[key]}</span> : null}
          </button>
        ))}
        <span className="sc-sp" />
        {/* Not on a phone (owner, 24 Oct): the strip there is its sections
            alone, and a series still opens from Series. */}
        {stacked && !model.phone ? (
          <button ref={indexTriggerRef} type="button" className="sw-ghostbtn sc-indexbtn"
            aria-label="Index and filters" aria-expanded={indexOpen} onClick={openIndex}><Filter size={model.phone ? 20 : 14} aria-hidden="true" />{model.phone ? null : "Index & filters"}</button>
        ) : null}
      </nav>

      {/* the active facet stays visible outside the sheet at compact widths */}
      {/* A phone's opened series is headed by its own name instead. */}
      {stacked && model.seriesKey !== "all" && !(model.phone && model.section === "series" && !model.workId) ? (
        <div className="sc-filterbar" data-role="active-facet">
          <span className="sw-lbl">Filtered</span>
          <button type="button" className="sw-set on" onClick={() => model.selectSeries(null)}>
            {model.activeSeriesFacet?.series || model.seriesLabel || "Ungrouped"}<X size={11} />
          </button>
        </div>
      ) : null}

      <div className="sc-body">
        {!stacked ? <aside className="sc-index" aria-label="Catalogue index"><CabinetIndex model={model} /></aside> : null}
        <main ref={canvasRef} className="sc-canvas" data-showcase-scroll-owner>{canvasBody()}</main>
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
