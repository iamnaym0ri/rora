/* eslint-disable react-refresh/only-export-components -- this module is the deliberate shared presentation primitive seam. */
import {
  FolderOpen, Frame, GalleryVerticalEnd, Image as ImageIcon, Layers,
  LayoutGrid, PencilLine, Plus, Share2, Star, User,
} from "lucide-react";
import ShowcaseAbout from "../ShowcaseAbout.jsx";
import ShowcaseComposer from "../ShowcaseComposer.jsx";
import ShowcaseMaterialsShelf from "../ShowcaseMaterialsShelf.jsx";
import ShowcaseWorkView from "../ShowcaseWorkView.jsx";
import {
  workImageOrientation, workImageSizing, workImageSrc, workImageUnavailableReason,
} from "../showcaseImage.js";
import { mediumYearLine } from "../showcaseWork.js";

export function showcaseDestinations(model) {
  const materialsPreview = model.resourcesError || model.resourcesLoading
    ? ""
    : (model.stats.materials ? `${model.stats.materials} item${model.stats.materials === 1 ? "" : "s"}` : "");
  return [
    {
      key: "wall", label: "Wall", Icon: GalleryVerticalEnd,
      preview: model.featured ? `Featured · ${model.featured.title}` : (model.stats.works ? `${model.stats.works} hung` : ""),
    },
    {
      key: "works", label: "Works", Icon: LayoutGrid,
      preview: model.stats.works ? `${model.stats.works} work${model.stats.works === 1 ? "" : "s"}` : "",
    },
    {
      key: "series", label: "Series", Icon: Layers,
      preview: model.activeSeriesFacet?.series
        || (model.stats.series ? `${model.stats.series} group${model.stats.series === 1 ? "" : "s"}` : ""),
    },
    ...(model.isPublic ? [] : [{
      key: "materials", label: model.materialsLabel, Icon: FolderOpen, preview: materialsPreview,
    }]),
    {
      key: "about", label: "Artist", Icon: User, identity: true,
      preview: model.artist?.displayName
        ? (model.stats.works
          ? `${model.artist.displayName} · ${model.stats.works} work${model.stats.works === 1 ? "" : "s"}`
          : model.artist.displayName)
        : "The artist behind this wall",
    },
  ];
}

export function ShowcaseFeaturedHero({ work, canEdit, onOpen, onEdit, onShare }) {
  const src = workImageSrc(work.image);
  const isPublic = String(work.visibility || "public") === "public";
  const unavailable = workImageUnavailableReason(work.image);
  return (
    <div className="sw-feat" data-orient={workImageOrientation(work.image) || undefined}>
      <div className="pic"><div className="sw-art">
        {src
          ? <img src={src} alt={work.title} {...workImageSizing(work.image)} />
          : <div className="ph"><ImageIcon size={34} strokeWidth={1.3} />{unavailable ? <span className="sw-art-note">{unavailable}</span> : null}</div>}
      </div></div>
      <div className="scrim" />
      <button type="button" className="sw-featopen" data-role="featured-open"
        aria-label={`Open ${work.title}`} onClick={() => onOpen(work)} />
      <div className="ctx">
        <div className="top"><span className="sw-seldot"><span className="d" />Featured work</span></div>
        <h3>{work.title}</h3>
        {work.statement ? <p className="stmt">{work.statement}</p> : null}
        <div className="meta">
          {mediumYearLine(work) ? <span>{mediumYearLine(work)}</span> : null}
          {work.series ? <><span className="sep" /><span>{work.series}</span></> : null}
          {unavailable ? <><span className="sep" /><span>Image unavailable</span></> : null}
        </div>
        {(isPublic && onShare) || (canEdit && onEdit) ? <div className="acts">
          {isPublic && onShare ? <button type="button" className="sw-ghostbtn light" onClick={() => onShare(work)}><Share2 size={13} /> Share</button> : null}
          {canEdit && onEdit ? <button type="button" className="sw-ghostbtn light" data-focus-key="featured-edit" onClick={() => onEdit(work)}><PencilLine size={13} /> Edit</button> : null}
        </div> : null}
      </div>
    </div>
  );
}

export function ShowcaseArtwork({ work, alt = "", className = "" }) {
  const src = workImageSrc(work?.image);
  const unavailable = workImageUnavailableReason(work?.image);
  return (
    <span className={`sw-alt-art ${className}`.trim()} data-orient={workImageOrientation(work?.image) || undefined}>
      {src
        ? <img src={src} alt={alt} {...workImageSizing(work.image)} />
        : <span className="ph"><ImageIcon size={28} strokeWidth={1.3} />{unavailable ? <span>{unavailable}</span> : null}</span>}
    </span>
  );
}

export function showcaseAspectRatio(work) {
  const width = Number(work?.image?.width);
  const height = Number(work?.image?.height);
  if (width > 0 && height > 0) return Math.max(0.55, Math.min(2.2, width / height));
  return 1.28;
}

export function ShowcaseCollectionEmpty({ model, icon: Icon = Frame, title, body, action, headingLevel = 2 }) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <div className="sw-empty" data-role="collection-empty">
      <div className="ei"><Icon size={22} strokeWidth={1.6} aria-hidden="true" /></div>
      <Heading>{title}</Heading>
      <p>{body}</p>
      {model.canPublish && action ? <div className="acts">
        <button type="button" className="sw-btn primary" data-focus-key="empty-create"
          onClick={() => model.openCompose(null, '[data-focus-key="empty-create"]')}>
          <Plus size={15} strokeWidth={2} /> {action}
        </button>
      </div> : null}
    </div>
  );
}

export function ShowcaseLoadMore({ model }) {
  if (!model.hasMore) return null;
  return <div className="sw-block" style={{ textAlign: "center" }}>
    <button type="button" className="sw-btn" onClick={() => void model.loadMore()} disabled={model.loadingMore}>
      {model.loadingMore ? "Loading…" : "Load more works"}
    </button>
  </div>;
}

export function ShowcaseMaterialsDestination({ model }) {
  return <>
    <header className="sw-mast">
      <div className="lbl"><FolderOpen size={11} /> {model.materialsLabel}</div>
      <h1 data-showcase-destination-heading tabIndex={-1}>{model.materialsLabel}</h1>
      <p className="stmt">Press notes, files, links, and credits that support this wall. Private materials stay limited to people with access.</p>
    </header>
    {model.resourcesError ? <div className="sw-empty" data-role="materials-error">
      <div className="ei"><FolderOpen size={22} strokeWidth={1.6} /></div>
      <h2>Could not load {model.materialsLabel.toLowerCase()}</h2>
      <p>{model.resourcesError}</p>
      <div className="acts"><button type="button" className="sw-btn" onClick={() => void model.fetchResources()}>Try again</button></div>
    </div> : <ShowcaseMaterialsShelf
      resources={model.resources}
      loading={model.resourcesLoading}
      canManage={model.canManageMaterials}
      label={model.materialsLabel}
      onOpenResource={model.openResource}
      onAddMaterial={model.openAddMaterial}
    />}
  </>;
}

export function ShowcaseAboutDestination({ model }) {
  return <ShowcaseAbout
    artist={model.artist}
    wallTitle={model.wallTitle}
    wallStatement={model.wallStatement}
    stats={model.stats}
    materialsLabel={model.materialsLabel}
    showMaterials={!model.isPublic}
    canShare={model.canShare}
    onShare={() => void model.shareWall()}
  />;
}

// Composer, Work detail, and fatal load state are shared semantic surfaces.
// Each root supplies only the destination placement rendered as `children`.
export function ShowcaseStageGate({ model, children }) {
  if (model.composer) return <ShowcaseComposer
    mode={model.composer.mode}
    seedWork={model.composer.seed}
    draft={model.draftForWork(model.composer.seed)}
    resources={model.resources}
    actions={model.runtimeActions}
    newIdempotencyKey={model.newIdempotencyKey}
    onCancel={model.closeCompose}
    onSaved={model.onComposerSaved}
  />;
  if (model.workId) {
    if (model.activeWorkError) return <div className="sw-empty">
      <div className="ei"><Frame size={22} /></div><h2>Work not available</h2><p>{model.activeWorkError}</p>
      <div className="acts"><button type="button" className="sw-btn" onClick={model.backToWall}>Back to the wall</button></div>
    </div>;
    if (!model.activeWork) return <div className="sw-state">Opening work…</div>;
    return <ShowcaseWorkView
      work={model.activeWork}
      resources={model.attachedResources}
      resourcesLoading={model.resourcesLoading}
      canEdit={model.canEdit}
      canFeature={model.canFeature}
      showVisibility={model.isOwnerView}
      materialsLabel={model.materialsLabel}
      onBack={model.backToWall}
      onShare={model.canShare ? model.shareWork : null}
      onEdit={(work) => model.openCompose(work, '[data-focus-key="edit-work"]')}
      onToggleFeature={model.toggleFeature}
      onOpenResource={model.openResource}
      discussion={model.discussion}
      discussionActions={model.discussionActions}
      canComment={model.discussion?.capabilities?.canComment === true}
      canReply={model.discussion?.capabilities?.canReply === true}
      discussionNotice={model.isPublic ? "Sign in to this Verse to join the discussion." : ""}
    />;
  }
  if (model.worksError) return <div className="sw-empty">
    <div className="ei"><Frame size={22} /></div><h2>Could not load this wall</h2><p>{model.worksError}</p>
    <div className="acts"><button type="button" className="sw-btn" onClick={() => void model.refresh()}>Try again</button></div>
  </div>;
  return children;
}

export { FolderOpen, Frame, Layers, LayoutGrid, Plus, Share2, Star, User };
