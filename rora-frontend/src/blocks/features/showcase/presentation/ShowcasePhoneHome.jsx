import { ChevronRight, Plus, ChevronDown, X } from 'lucide-react';
import { ShowcaseArtwork, showcaseAspectRatio } from './ShowcaseLayoutParts.jsx';
import { mediumYearLine } from '../showcaseWork.js';
import ShowcaseWorkTap from '../ShowcaseWorkTap.jsx';

// `--sw-ar`: the work's own shape, so a picture that is unavailable still
// holds its place on the wall at full width (owner, 25 Oct).
// Refinement list 03 (I1): a double tap stars the work; a single tap opens it.
function Work({ model, work, lead = false, record = false, titled = false }) {
  return <ShowcaseWorkTap work={work} isPublic={model.isPublic} onOpen={model.openWork}
    className={`sw-phone-piece${lead ? ' is-lead' : ''}${record ? ' is-record' : ''}`}
    style={{ '--sw-ar': showcaseAspectRatio(work) }}
    data-work-id={work.id} aria-label={`Open ${work.title}`}>
    <ShowcaseArtwork work={work} alt="" fit="contain" />
    <span className="sw-phone-plaque">
      {lead && !titled && <small>{work.featured ? 'Featured work' : 'On the wall'}</small>}
      <strong>{work.title}</strong>
      {mediumYearLine(work) && <span>{mediumYearLine(work)}</span>}
      {record && work.series && <span>{work.series}</span>}
      {work.artist?.displayName && <span>{work.artist.displayName}</span>}
    </span>
  </ShowcaseWorkTap>;
}

// Three compositions in the existing roots. Only live phone hosts opt in;
// Main's creator/draft preview and the desktop/tablet renderers are unchanged.
// `empty`: the layout's own empty board, the one its other sections show, so
// an empty wall reads like every other empty page of the Verse (owner, 24 Oct).
export default function ShowcasePhoneHome({ model, layout, empty = null }) {
  const lead = model.featured || model.sortedWorks[0];
  const rest = model.sortedWorks.filter(work => work.id !== lead?.id);
  const filtered = model.seriesKey !== 'all';
  const withheld = !filtered && !lead && model.stats.works > 0;
  // A featured work is announced by its own heading, centred above it in the
  // Verse's script; the wall's statement follows the work (owner, 24 Oct).
  const featuredLead = Boolean(model.featured) && layout !== 'cabinet' && lead?.id === model.featured.id;
  // The Cabinet's home is its catalogue: the Verse header already names the
  // Verse, so the page is headed "Catalogue" once (owner, 25 Oct).
  const cabinet = layout === 'cabinet';
  return <div className={`sw-phone-home sw-phone-${layout}`}>
    <header className={`sw-phone-intro${featuredLead ? ' is-featured' : ''}`}>
      <h1 data-showcase-destination-heading tabIndex={-1}>{featuredLead ? 'Featured Work' : cabinet ? 'Catalogue' : model.wallTitle}</h1>
      {!featuredLead && model.wallStatement && <p>{model.wallStatement}</p>}
    </header>
    {model.loading && !lead ? <p role="status">Opening the gallery…</p> : !lead ? empty || <section className="sw-phone-empty" data-role="collection-empty">
      <h2>{filtered ? 'No works in this series' : withheld ? 'No works available' : 'No works on view yet'}</h2>
      <p>{filtered ? 'Choose another series to explore the collection.' : withheld ? 'There are no works available to view here.' : 'The artist’s works will appear here.'}</p>
      {filtered && <button type="button" aria-label="Clear series filter" onClick={() => model.selectSeries(null)}><X size={20} aria-hidden="true" /></button>}
      {model.canPublish && <button type="button" aria-label="Add a work" onClick={() => model.openCompose()}><Plus size={20} aria-hidden="true" /></button>}
    </section> : <>
      {!cabinet && <Work model={model} work={lead} lead titled={featuredLead} />}
      {featuredLead && model.wallStatement && <p className="sw-phone-statement">{model.wallStatement}</p>}
      <section className="sw-phone-collection" aria-label={cabinet ? 'Catalogue' : 'Collection'}>
        {!cabinet && <header><h2>{layout === 'promenade' ? 'In this exhibition' : 'Works'}</h2>
          <button type="button" aria-label="All works" onClick={() => model.goSection('works')}><ChevronRight size={20} aria-hidden="true" /></button>
        </header>}
        <div className="sw-phone-works" data-showcase-position="home-works">
          {(cabinet ? model.sortedWorks : rest).map(work => <Work key={work.id} model={model} work={work} record={cabinet}/>)}
        </div>
      </section>
      {model.hasMore && <button type="button" className="sw-btn" aria-label="Load more works" disabled={model.loadingMore} onClick={() => void model.loadMore()}><ChevronDown size={20} aria-hidden="true" /></button>}
      {model.seriesFacets.length > 0 && <section className="sw-phone-series" aria-label="Series"><h2>Series</h2>
        {model.seriesFacets.map(facet => <button type="button" key={facet.seriesKey} onClick={() => model.openSeries(facet)}>
          <span>{facet.series}</span><small>{facet.count} works</small><ChevronRight size={18} aria-hidden="true" />
        </button>)}
      </section>}
    </>}
  </div>;
}
