// COLLECTION ATLAS — empty / loading / error states. Copy is human, never
// internal jargon ("Start the atlas with one entry." not "metadata missing").

import { Ico } from "./atlasKit.jsx";

export function EmptyAtlas({ owner, presets = [], onCompose, onImport }) {
  return (
    <div className="ca-empty" data-role="empty-atlas">
      <div className="ei"><Ico name="compass" size={24} /></div>
      {owner ? (
        <>
          <h3>Start the atlas with one entry.</h3>
          <p>Add a source, image, note, or reference. Sections help the collection become a map instead of a pile — pick a few regions to begin.</p>
          <div className="acts">
            <button type="button" className="ca-btn primary" onClick={onCompose}><Ico name="plus" size={15} />Add first entry</button>
            {onImport ? <button type="button" className="ca-ghostbtn" onClick={onImport}><Ico name="inbox" size={13} />Import starter materials</button> : null}
          </div>
          {presets.length ? (
            <div className="ca-presets">
              {presets.slice(0, 6).map((s) => <span className="ca-preset" key={s}>+ {s}</span>)}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <h3>This atlas is still being charted.</h3>
          <p>The curator hasn’t added any public entries yet. Check back soon — or explore other collections in the meantime.</p>
        </>
      )}
    </div>
  );
}

export function EmptyRegion({ label, owner, onCompose }) {
  return (
    <div className="ca-empty" style={{ padding: "34px 24px" }} data-role="empty-region">
      <div className="ei"><Ico name="mapPin" size={22} /></div>
      <h3 style={{ fontSize: 21 }}>Nothing charted in {label} yet.</h3>
      <p>Entries filed to this region will appear here.{owner ? ` Add one, or move an existing entry into ${label}.` : ""}</p>
      {owner && onCompose ? (
        <div className="acts"><button type="button" className="ca-btn sm" onClick={onCompose}><Ico name="plus" size={14} />Add entry</button></div>
      ) : null}
    </div>
  );
}

export function LoadingTable() {
  const heights = [190, 150, 220, 170, 140, 200, 160, 210, 150];
  return (
    <div className="ca-worktable" aria-busy="true" aria-label="Loading the atlas">
      {heights.map((h, i) => <div key={i} className="ca-skel" style={{ height: h }} />)}
    </div>
  );
}

export function AtlasError({ message, onRetry }) {
  return (
    <div className="ca-empty" data-role="atlas-error">
      <div className="ei"><Ico name="compass" size={22} /></div>
      <h3>Could not load this atlas</h3>
      <p>{message || "Something interrupted the field table. Try again in a moment."}</p>
      {onRetry ? (
        <div className="acts"><button type="button" className="ca-btn" onClick={onRetry}>Try again</button></div>
      ) : null}
    </div>
  );
}
