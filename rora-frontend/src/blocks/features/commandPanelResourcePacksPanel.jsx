import { useCommandPageBack } from '../../commands/pages/commandPageGuard.js';
import useCommandOperation from '../../commands/pages/useCommandOperation.js';
import { notifyResourceChanged } from '../../commands/resourceLifecycle.js';
import { CommandTaskPage } from '../../commands/pages/CommandTaskPage.jsx';
import { commandOutcome } from '../../commands/commandOutcome.js';
// CROSS-VERSE RESOURCE PACKS — XR-R1 Command Panel import surface.
//
// A focused panel rendered INSIDE the Resource Library (not a separate Pack
// Library, parking2 §15). Managers list official starter packs, preview an
// individual pack (item titles/types, visibility, resolved placement badges,
// unresolved-placement warnings, already-imported state), choose an import mode
// (default | library_only), and import. On success the host refreshes the
// library + active shelves so imported resources appear as NORMAL resources.

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  CheckCircle2,
  Download,
  File as FileIcon,
  FileText,
  FileType,
  Image as ImageIcon,
  Link2,
  Package,
  RefreshCw,
  X,
} from "lucide-react";
import { useVerse } from "../../verseContext.js";
import resourcePacksClient, {
  IMPORT_MODE_COPY,
  formatAssetSize,
  placementBadgeLabel,
  resourcePackErrorInfo,
} from "../../api/resourcePacks.js";

const TYPE_LABELS = Object.freeze({ link: "Link", text: "Text note", file: "File", image: "Image", pdf: "PDF" });
const VISIBILITY_LABELS = Object.freeze({ owner_only: "Owner only", members: "Members", public: "Public" });

function typeIcon(type) {
  switch (type) {
    case "text": return FileText;
    case "file": return FileIcon;
    case "image": return ImageIcon;
    case "pdf": return FileType;
    default: return Link2;
  }
}

export default function CommandPanelResourcePacksPanel({ onClose, onImported }) {
  const { verseId } = useVerse();

  const [status, setStatus] = useState("loading");
  const [notice, setNotice] = useState("");
  const [packs, setPacks] = useState([]);
  const [withheld, setWithheld] = useState(0);
  const op = useCommandOperation(`verse:${verseId}:resource-pack`);
  const [selectedSlug, setSelectedSlug] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewStatus, setPreviewStatus] = useState("idle");
  const [mode, setMode] = useState("default");
  const [busy, setBusy] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const loadPacks = useCallback(async () => {
    if (verseId == null) {
      setStatus("unavailable");
      setNotice("No Verse is selected.");
      return;
    }
    setStatus((prev) => (prev === "ready" ? "refreshing" : "loading"));
    setNotice("");
    try {
      const data = await resourcePacksClient.listPacks(verseId);
      setPacks(Array.isArray(data.packs) ? data.packs : []);
      setWithheld(Number(data.withheldIncompatible) || 0);
      setStatus("ready");
    } catch (error) {
      const info = resourcePackErrorInfo(error);
      setNotice(info.message);
      setStatus(info.unavailable ? "unavailable" : "error");
    }
  }, [verseId]);

  useEffect(() => { void loadPacks(); }, [loadPacks]);

  const loadPreview = useCallback(async (slug, nextMode) => {
    if (verseId == null || !slug) return;
    setPreviewStatus("loading");
    setImportResult(null);
    try {
      const data = await resourcePacksClient.previewPack(verseId, slug, { mode: nextMode });
      setPreview(data);
      setPreviewStatus("ready");
    } catch (error) {
      setPreview(null);
      setPreviewStatus("error");
      setNotice(resourcePackErrorInfo(error).message);
    }
  }, [verseId]);

  const openPack = (slug) => {
    setSelectedSlug(slug);
    setMode("default");
    setPreview(null);
    setImportResult(null);
    void loadPreview(slug, "default");
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    if (selectedSlug) void loadPreview(selectedSlug, nextMode);
  };

  const backToList = () => {
    setSelectedSlug(null);
    setPreview(null);
    setImportResult(null);
    setPreviewStatus("idle");
  };

  const back = () => { if (!busy) { if (selectedSlug) backToList(); else onClose(); } };
  useCommandPageBack(true, back);
  const checkImport = async () => {
    const pending = op.current(); if (!pending || busy) return;
    setBusy(true);
    try {
      const current = await resourcePacksClient.previewPack(verseId, pending.slug, { mode: pending.body.mode });
      if (current?.alreadyImported === true) { await op.settle(pending.operationId); setNotice('This pack is in the library.'); await loadPacks(); await onImported?.(); notifyResourceChanged([]); }
      else setNotice('The previous import is still unconfirmed. Nothing was resent.');
    } catch { setNotice('The import could not be checked. Nothing was resent.'); }
    finally { setBusy(false); }
  };
  const onImport = async () => {
    if (!selectedSlug || busy || op.current() || !preview?.canImport) return;
    setBusy(true);
    setNotice("");
    try {
      if (!await op.begin({ slug: selectedSlug, body: { mode } })) throw new Error('unconfirmed');
      const result = await resourcePacksClient.importPack(verseId, selectedSlug, { mode });
      if (!op.live()) return;
      if (!(result?.ok || result?.alreadyImported || Array.isArray(result?.createdResources))) throw new Error('unconfirmed');
      await op.settle();
      notifyResourceChanged(result?.changedScopes || []);
      const summary = {
        alreadyImported: result?.alreadyImported === true,
        resourceCount: Array.isArray(result?.createdResources) ? result.createdResources.length : (result?.summary?.resourceCount || 0),
        linkCount: Array.isArray(result?.createdLinks) ? result.createdLinks.length : (result?.summary?.linkCount || 0),
        fileBackedCount: Number(result?.summary?.fileBackedCount) || 0,
        warnings: Array.isArray(result?.warnings) ? result.warnings : [],
      };
      // Refresh the list + preview FIRST (loadPreview resets importResult), then
      // set the success summary so it persists for the manager to read.
      await loadPacks();
      await loadPreview(selectedSlug, mode);
      setImportResult(summary);
      if (typeof onImported === "function") await onImported(result);
    } catch (error) {
      if (commandOutcome({ error }).outcomeState !== "uncertain") await op.settle();
      setNotice(resourcePackErrorInfo(error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <CommandTaskPage title="Starter packs" onBack={back} data-role="resource-packs-panel" data-cp-owned-dirty="true">
      {op.pending && <div role="status"><p>An import is unconfirmed.</p><button disabled={busy} onClick={checkImport}>Check import</button></div>}
      {notice && status === 'ready' && <p role="status">{notice}</p>}
      <div className="v-command-panel-resource-packs-head">
        <span className="v-command-panel-resource-type-icon" aria-hidden="true"><Package size={18} strokeWidth={2} /></span>
        <strong>Import starter pack</strong>
        <div className="v-command-panel-resource-packs-head-actions">
          <button type="button" className="v-command-panel-resource-iconbtn" onClick={loadPacks} disabled={status === "loading"} data-role="resource-packs-refresh">
            <RefreshCw size={14} strokeWidth={2} aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="v-command-panel-resource-iconbtn" onClick={onClose} aria-label="Close pack import" data-role="resource-packs-close">
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {status === "loading" && <div className="v-command-panel-resources-state" data-role="resource-packs-loading">Loading starter packs…</div>}
      {status === "unavailable" && (
        <div className="v-command-panel-resources-state" data-role="resource-packs-unavailable">
          <strong>Pack import unavailable.</strong>
          <span>{notice || "Resource pack import is not available for this Verse yet."}</span>
          <button type="button" onClick={loadPacks}>Retry</button>
        </div>
      )}
      {status === "error" && (
        <div className="v-command-panel-resources-state" data-role="resource-packs-error">
          <strong>Could not load packs.</strong>
          <span>{notice || "Try again in a moment."}</span>
          <button type="button" onClick={loadPacks}>Retry</button>
        </div>
      )}

      {(status === "ready" || status === "refreshing") && !selectedSlug && (
        <div className="v-command-panel-resource-packs-list" data-role="resource-packs-list">
          {packs.length === 0 && (
            <div className="v-command-panel-resources-state" data-role="resource-packs-empty">
              <strong>{withheld ? "No compatible starter packs for this Verse." : "No starter packs available."}</strong>
              <span>Official packs compatible with this Verse will appear here.</span>
            </div>
          )}
          {packs.map((pack) => (
            <button
              key={pack.slug}
              type="button"
              className="v-command-panel-resource-pack-row"
              data-role="resource-pack-row"
              data-pack-slug={pack.slug}
              data-compatible={pack.compatible ? "true" : "false"}
              data-already-imported={pack.alreadyImported ? "true" : "false"}
              onClick={() => openPack(pack.slug)}
            >
              <span className="v-command-panel-resource-type-icon" aria-hidden="true"><Package size={17} strokeWidth={2} /></span>
              <span className="v-command-panel-resource-row-main">
                <strong>{pack.title}</strong>
                <span>{pack.description}</span>
              </span>
              <span className="v-command-panel-resource-tags">
                <span>{pack.itemCount} item{pack.itemCount === 1 ? "" : "s"}</span>
                <span data-role="resource-pack-compat" data-compatible={pack.compatible ? "true" : "false"}>
                  {pack.compatible ? "compatible" : "incompatible"}
                </span>
                {pack.alreadyImported && <span data-role="resource-pack-imported-tag">imported</span>}
              </span>
            </button>
          ))}
        </div>
      )}

      {selectedSlug && (
        <div className="v-command-panel-resource-pack-preview" data-role="resource-pack-preview" data-pack-slug={selectedSlug}>
          <div className="v-command-panel-resource-pack-preview-head">
            <button type="button" className="v-command-panel-resource-iconbtn" onClick={backToList} data-role="resource-pack-back">
              <ChevronLeft size={14} strokeWidth={2} aria-hidden="true" /> All packs
            </button>
          </div>

          {previewStatus === "loading" && <div className="v-command-panel-resources-state">Loading preview…</div>}
          {previewStatus === "error" && <div className="v-command-panel-resource-error">{notice || "Could not load this pack."}</div>}

          {previewStatus === "ready" && preview && (
            <>
              <div className="v-command-panel-resource-pack-preview-title">
                <strong>{preview.pack.title}</strong>
                <span>v{preview.pack.version} · {preview.pack.itemCount} item{preview.pack.itemCount === 1 ? "" : "s"} · {preview.pack.createdByLabel}</span>
                <p>{preview.pack.description}</p>
                {preview.pack.tags.length > 0 && (
                  <div className="v-command-panel-resource-pack-tags">
                    {preview.pack.tags.map((tag) => <span key={tag}>#{tag}</span>)}
                  </div>
                )}
              </div>

              <div className="v-command-panel-resource-pack-mode" data-role="resource-pack-mode">
                <span className="v-command-panel-resource-pack-mode-label">Import mode</span>
                <div className="v-command-panel-resource-pack-mode-options">
                  {["default", "library_only"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`v-command-panel-resource-btn ${mode === m ? "primary" : ""}`}
                      data-role="resource-pack-mode-option"
                      data-mode={m}
                      data-active={mode === m ? "true" : "false"}
                      onClick={() => changeMode(m)}
                      disabled={busy}
                    >
                      {m === "default" ? "Default" : "Library only"}
                    </button>
                  ))}
                </div>
                <p className="v-command-panel-resource-pack-mode-copy">{IMPORT_MODE_COPY[mode]}</p>
              </div>

              {!preview.compatible && (
                <div className="v-command-panel-resource-warning" data-role="resource-pack-incompatible" data-tone="warning">
                  {preview.compatibilityReason || "This pack is not compatible with this Verse's recipe."}

                </div>
              )}

              {preview.alreadyImported && (
                <div className="v-command-panel-resource-warning" data-role="resource-pack-already-imported" data-tone="info">
                  This pack version is already imported into this Verse.
                </div>
              )}

              {preview.warnings.length > 0 && (
                <div className="v-command-panel-resource-warning" data-role="resource-pack-warnings" data-tone="warning">
                  <strong><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> Some placements won't apply</strong>
                  <ul>
                    {preview.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                </div>
              )}

              <div className="v-command-panel-resource-pack-items" data-role="resource-pack-items">
                {preview.items.map((item) => {
                  const Icon = typeIcon(item.resourceType);
                  return (
                    <div className="v-command-panel-resource-pack-item" key={item.key} data-role="resource-pack-item" data-item-key={item.key}>
                      <span className="v-command-panel-resource-type-icon" aria-hidden="true"><Icon size={15} strokeWidth={2} /></span>
                      <div className="v-command-panel-resource-pack-item-main">
                        <strong>{item.title}</strong>
                        <span>{TYPE_LABELS[item.resourceType] || item.resourceType} · {VISIBILITY_LABELS[item.visibility] || item.visibility}</span>
                        {item.description && <p>{item.description}</p>}
                        {item.fileBacked && item.assetPreview && (
                          <div className="v-command-panel-resource-pack-asset" data-role="resource-pack-asset" data-available={item.assetPreview.available ? "true" : "false"}>
                            <span className="v-command-panel-resource-pack-asset-meta">
                              {item.assetPreview.filename || "asset"}
                              {item.assetPreview.mimeType ? ` · ${item.assetPreview.mimeType}` : ""}
                              {formatAssetSize(item.assetPreview.sizeBytes) ? ` · ${formatAssetSize(item.assetPreview.sizeBytes)}` : ""}
                            </span>
                            {!item.assetPreview.available && (
                              <span className="v-command-panel-resource-pack-asset-missing" data-role="resource-pack-asset-missing">
                                <AlertTriangle size={12} strokeWidth={2} aria-hidden="true" /> {item.assetPreview.warning || "Source asset unavailable"}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="v-command-panel-resource-pack-badges" data-role="resource-pack-placement-badges">
                          {item.resolvedPlacements.map((p, i) => (
                            <span key={`r-${i}`} className="v-command-panel-resource-pack-badge is-resolved" data-scope={p.scopeType}>
                              {placementBadgeLabel(p.scopeType)}
                            </span>
                          ))}
                          {item.unresolvedPlacements.map((p, i) => (
                            <span key={`u-${i}`} className="v-command-panel-resource-pack-badge is-skipped" data-intent={p.intent} title={p.warning || "Skipped"}>
                              {p.intent} · skipped
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {importResult && (
                <div className="v-command-panel-resource-pack-result" data-role="resource-pack-import-result">
                  <CheckCircle2 size={15} strokeWidth={2} aria-hidden="true" />
                  {importResult.alreadyImported
                    ? "Already imported — no duplicates were created."
                    : `Imported ${importResult.resourceCount} resource${importResult.resourceCount === 1 ? "" : "s"} and ${importResult.linkCount} placement${importResult.linkCount === 1 ? "" : "s"}${importResult.fileBackedCount > 0 ? ` (${importResult.fileBackedCount} file${importResult.fileBackedCount === 1 ? "" : "s"})` : ""}.`}
                </div>
              )}

              {notice && <div className="v-command-panel-resource-error" data-role="resource-pack-error">{notice}</div>}

              <div className="v-command-panel-resource-actions">
                <button type="button" className="v-command-panel-resource-btn" onClick={backToList} disabled={busy}>Cancel</button>
                <button
                  type="button"
                  className="v-command-panel-resource-btn primary"
                  data-role="resource-pack-import"
                  onClick={onImport}
                  disabled={busy || !!op.pending || !preview.canImport}
                  title={preview.blockedReason || "Import this pack"}
                >
                  <Download size={14} strokeWidth={2} aria-hidden="true" />
                  {busy ? "Importing…" : preview.alreadyImported ? "Imported" : "Import pack"}
                </button>
              </div>
              {!preview.canImport && preview.blockedReason && !importResult && (
                <div className="v-command-panel-resource-note" data-role="resource-pack-blocked">{preview.blockedReason}</div>
              )}
            </>
          )}
        </div>
      )}
    </CommandTaskPage>
  );
}
