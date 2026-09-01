import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import { HeartI, StarI, EyeOffI, XI } from "../../../assets/svg.jsx";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import "../../../verse.css";

const DEFAULT_GET_ITEM_ENDPOINT = "/verses/feed/seed-item";
const DEFAULT_EVENT_ENDPOINT = "/verses/feed/seed-event";
const SEED_ASSET_SUPPRESSED_EVENT = "rora:seed-asset-suppressed";

function resolveMediaUrl(url, baseUrl = "") {
  if (!url) return "";
  const u = String(url);
  if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
  if (!baseUrl) return u;
  if (u.startsWith("/")) return `${baseUrl}${u}`;
  return `${baseUrl}/${u}`;
}

function buildAttributionLine(asset) {
  const creator = String(asset?.creatorName || "").trim();
  const license = String(asset?.licenseType || "").trim();
  if (creator && license) return `${creator} · ${license}`;
  if (creator) return creator;
  if (license) return license;
  return String(asset?.sourcePlatform || "").trim() || "Editorial seed";
}

export default function SeedAssetFocusBlock({ data, ui, behavior }) {
  const { emitIntent } = useVerse();
  const BASE_URL = import.meta.env.VITE_API_BASE_URL;

  const assetId = String(data?.assetId || data?.seedAsset?.seedAssetId || "").trim();
  const verseType = normalizeVerseAvailabilityKey(data?.verseType || behavior?.verseType) || "aesthetics";
  const getItemEndpoint = behavior?.getItem || DEFAULT_GET_ITEM_ENDPOINT;
  const eventEndpoint = behavior?.eventEndpoint || DEFAULT_EVENT_ENDPOINT;

  const [asset, setAsset] = useState(data?.seedAsset || null);
  const [loading, setLoading] = useState(!data?.seedAsset);
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState("");

  const close = useCallback(() => {
    emitIntent({ type: "CLOSE_OVERLAY", from: "SeedAssetFocusBlock" });
  }, [emitIntent]);

  const fetchAsset = useCallback(async () => {
    if (!assetId) {
      setError("Missing asset id");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await axios.get(getItemEndpoint, {
        params: { verseType, assetId },
      });
      const nextAsset = res.data?.asset || null;
      setAsset(nextAsset);
      if (!nextAsset) setError("This curated item is no longer available.");
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to load curated item");
    } finally {
      setLoading(false);
    }
  }, [assetId, getItemEndpoint, verseType]);

  useEffect(() => {
    fetchAsset();
  }, [fetchAsset]);

  const mergeState = useCallback((state) => {
    if (!state || typeof state !== "object") return;
    setAsset((prev) => (prev ? { ...prev, ...state } : prev));
  }, []);

  const dispatchSuppressed = useCallback((suppressedAssetId) => {
    if (!suppressedAssetId || typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent(SEED_ASSET_SUPPRESSED_EVENT, {
      detail: { assetId: suppressedAssetId },
    }));
  }, []);

  const logSeedEvent = useCallback(async (eventType, metadata = {}) => {
    const response = await axios.post(eventEndpoint, {
      verseType,
      assetId,
      eventType,
      metadata,
    });
    mergeState(response?.data?.state || null);
    return response?.data || null;
  }, [assetId, eventEndpoint, mergeState, verseType]);

  const runOneWayAction = useCallback(async (eventType) => {
    if (!assetId || busyAction) return;
    setBusyAction(eventType);
    try {
      await logSeedEvent(eventType, { surface: "seed_asset_focus" });
      if (eventType === "hide" || eventType === "dismiss") {
        dispatchSuppressed(assetId);
        close();
      }
    } catch (err) {
      setError(err?.response?.data?.error || "Failed to save action");
    } finally {
      setBusyAction("");
    }
  }, [assetId, busyAction, close, dispatchSuppressed, logSeedEvent]);

  const sourceHref = useMemo(
    () => asset?.sourcePageUrl || asset?.sourceUrl || asset?.imageUrl || null,
    [asset]
  );

  const imageSrc = useMemo(
    () => resolveMediaUrl(asset?.imageUrl || asset?.thumbUrl || "", BASE_URL),
    [BASE_URL, asset?.imageUrl, asset?.thumbUrl]
  );

  const attributionLine = useMemo(() => buildAttributionLine(asset), [asset]);

  return (
    <div className="v-seedAssetFocus">
      <div className="v-seedAssetFocus-head">
        <div className="v-seedAssetFocus-titleWrap">
          <div className="v-seedAssetFocus-kicker">{asset?.curatedLabel || ui?.title || "Curated by Rora"}</div>
          <div className="v-seedAssetFocus-title">Editorial Seed</div>
        </div>
        <button type="button" className="v-seedAssetFocus-close action" onClick={close} title="Close">
          <XI size={15} />
        </button>
      </div>

      <div className="v-seedAssetFocus-scroll">
        {loading ? <div className="v-seedAssetFocus-state">Loading curated item...</div> : null}
        {error ? (
          <div className="v-seedAssetFocus-state is-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => void fetchAsset()}>Try again</button>
          </div>
        ) : null}
        {!loading && !error && !asset ? <div className="v-seedAssetFocus-state">Curated item not found.</div> : null}

        {asset ? (
          <div className="v-seedAssetFocus-body">
            <div className="v-seedAssetFocus-mediaWrap">
              {imageSrc ? (
                <img
                  className="v-seedAssetFocus-image"
                  src={imageSrc}
                  alt={asset?.text || asset?.attributionText || "Curated seed asset"}
                />
              ) : (
                <div className="v-seedAssetFocus-imageFallback">No preview available</div>
              )}
            </div>

            <div className="v-seedAssetFocus-meta">
              <div className="v-seedAssetFocus-attribution">{attributionLine}</div>
              {asset?.attributionText ? (
                <div className="v-seedAssetFocus-credit">{asset.attributionText}</div>
              ) : null}
              {asset?.text ? (
                <p className="v-seedAssetFocus-caption">{asset.text}</p>
              ) : null}

              <div className="v-seedAssetFocus-actions" aria-label="Curated item actions">
                <button
                  type="button"
                  className={`v-seedAssetFocus-action${asset?.likedByMe ? " is-on" : ""}`}
                  onClick={() => runOneWayAction("like")}
                  disabled={busyAction === "like" || asset?.likedByMe}
                >
                  <HeartI filled={!!asset?.likedByMe} size={18} />
                  <span>{asset?.likedByMe ? "Liked" : "Like"}</span>
                </button>

                <button
                  type="button"
                  className={`v-seedAssetFocus-action${asset?.savedByMe ? " is-on" : ""}`}
                  onClick={() => runOneWayAction("save")}
                  disabled={busyAction === "save" || asset?.savedByMe}
                >
                  <StarI filled={!!asset?.savedByMe} size={18} />
                  <span>{asset?.savedByMe ? "Saved" : "Save"}</span>
                </button>

                <button
                  type="button"
                  className="v-seedAssetFocus-action"
                  onClick={() => runOneWayAction("hide")}
                  disabled={busyAction === "hide"}
                >
                  <EyeOffI size={18} />
                  <span>Hide</span>
                </button>

                <button
                  type="button"
                  className="v-seedAssetFocus-action"
                  onClick={() => runOneWayAction("dismiss")}
                  disabled={busyAction === "dismiss"}
                >
                  <XI size={16} />
                  <span>Not now</span>
                </button>

                {sourceHref ? (
                  <a
                    className="v-seedAssetFocus-action v-seedAssetFocus-source"
                    href={sourceHref}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      logSeedEvent("open", { surface: "seed_asset_focus_source_cta" }).catch(() => {});
                    }}
                  >
                    <span>View Source</span>
                  </a>
                ) : null}
              </div>

              <details className="v-seedAssetFocus-credits">
                <summary>Credits and usage</summary>
                <div className="v-seedAssetFocus-grid">
                  <div className="v-seedAssetFocus-card">
                    <div className="v-seedAssetFocus-cardLabel">Source</div>
                    <div className="v-seedAssetFocus-cardValue">{asset?.sourcePlatform || "Editorial seed"}</div>
                  </div>
                  <div className="v-seedAssetFocus-card">
                    <div className="v-seedAssetFocus-cardLabel">License</div>
                    <div className="v-seedAssetFocus-cardValue">{asset?.licenseType || "Not provided"}</div>
                  </div>
                  <div className="v-seedAssetFocus-card">
                    <div className="v-seedAssetFocus-cardLabel">Creator</div>
                    <div className="v-seedAssetFocus-cardValue">{asset?.creatorName || "Unknown creator"}</div>
                  </div>
                </div>
              </details>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
