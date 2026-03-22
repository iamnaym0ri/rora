import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import { getSafeNavigationTarget } from "../../utils/safeNavigation.js";
import {
  dedupeConnectorActivityRows,
  normalizeConnectorActivityRows,
  normalizeConnectorActivityRow,
} from "../lib/activityNormalize.js";

const FALLBACK_COMING_SOON = {
  discord: { key: "discord", label: "Discord", description: "Link your Discord presence", status: "planned" },
  steam: { key: "steam", label: "Steam", description: "Coming soon", status: "planned" },
  spotify: { key: "spotify", label: "Spotify", description: "Coming soon", status: "planned" },
  xbox: { key: "xbox", label: "Xbox", description: "Coming soon", status: "planned" },
  playstation: { key: "playstation", label: "PlayStation", description: "Coming soon", status: "planned" },
  youtube: { key: "youtube", label: "YouTube", description: "Coming soon", status: "planned" },
};

const COMING_SOON_ORDER = ["discord", "steam", "spotify", "xbox", "playstation", "youtube"];
const FORCED_COMING_SOON_KEYS = new Set(["steam", "spotify", "xbox"]);
const ALLOWED_CONNECTOR_ORIGINS = ["https://accounts.spotify.com"];

function normalizeLinkedConnectorRow(row = {}) {
  const connectorKey = String(row.connector_key || row.connectorKey || row.key || "").trim().toLowerCase();
  const connectorType = String(row.connector_type || row.connectorType || connectorKey || "custom").trim().toLowerCase();
  const status = String(row.status || "linked").trim().toLowerCase();

  return {
    id: row.id ?? null,
    connectorKey,
    connectorType,
    status,
    displayName: String(row.display_name || row.displayName || connectorKey || connectorType || "Connector"),
    externalUsername: String(row.external_username || row.externalUsername || ""),
    metadata: row.metadata && typeof row.metadata === "object" ? row.metadata : {},
  };
}

function normalizeCatalog(catalogRaw = {}) {
  if (!catalogRaw || typeof catalogRaw !== "object") return [];
  return Object.values(catalogRaw)
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      key: String(item.key || "").trim().toLowerCase(),
      label: String(item.displayName || item.key || "Connector"),
      status: String(item.status || "planned").trim().toLowerCase(),
      description: String(item.description || ""),
    }))
    .filter((item) => item.key);
}

function buildComingSoonTiles(catalogRows = []) {
  const byKey = new Map((catalogRows || []).map((row) => [row.key, row]));
  const rows = [];

  for (const key of COMING_SOON_ORDER) {
    const source = byKey.get(key) || FALLBACK_COMING_SOON[key];
    if (!source) continue;

    const status = String(source.status || "").trim().toLowerCase();
    const forcedComingSoon = FORCED_COMING_SOON_KEYS.has(key);
    if (status === "available" && !forcedComingSoon) continue;

    rows.push({
      key,
      label: source.label || source.displayName || key,
      description: FORCED_COMING_SOON_KEYS.has(key)
        ? "Coming soon"
        : (source.description || "Coming soon"),
    });
  }

  if (rows.length > 0) return rows.slice(0, 4);

  return COMING_SOON_ORDER
    .map((key) => FALLBACK_COMING_SOON[key])
    .filter(Boolean)
    .slice(0, 4);
}

function detectRouteMissing(error) {
  const status = Number(error?.response?.status || 0);
  return status === 404 || status === 501;
}

function summarizeError(error, fallback) {
  return String(error?.response?.data?.error || error?.response?.data?.message || fallback || "Request failed");
}

function selectSnapshotRows(activity = {}) {
  const primary = Array.isArray(activity?.connectorActivity?.recentActivity)
    ? activity.connectorActivity.recentActivity
    : [];

  if (primary.length > 0) {
    return {
      rows: normalizeConnectorActivityRows(primary, 10),
      source: "connectorActivity",
    };
  }

  const legacy = Array.isArray(activity?.connectorActivityLegacy?.recentActivity)
    ? activity.connectorActivityLegacy.recentActivity
    : [];

  return {
    rows: normalizeConnectorActivityRows(legacy, 10),
    source: legacy.length > 0 ? "connectorActivityLegacy" : "empty",
  };
}

export default function useConnectorActivity({ activity, isSelf }) {
  const snapshot = useMemo(
    () => selectSnapshotRows(activity || {}),
    [activity?.connectorActivity, activity?.connectorActivityLegacy]
  );

  const [rows, setRows] = useState(snapshot.rows);
  const [source, setSource] = useState(snapshot.source);
  const [linkedConnectors, setLinkedConnectors] = useState([]);
  const [catalogRows, setCatalogRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(isSelf));
  const [error, setError] = useState("");
  const [systemUpdating, setSystemUpdating] = useState(false);
  const [actionBusy, setActionBusy] = useState("");

  useEffect(() => {
    setRows(snapshot.rows);
    setSource(snapshot.source);
  }, [snapshot.rows, snapshot.source]);

  const refresh = useCallback(async () => {
    if (!isSelf) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    let missingRoutesDetected = false;

    const [connectorsResult, catalogResult, activityResult] = await Promise.allSettled([
      axios.get("/rora/main/connectors"),
      axios.get("/rora/main/connectors/catalog"),
      axios.get("/rora/main/connectors/activity"),
    ]);

    if (connectorsResult.status === "fulfilled") {
      const rawRows = Array.isArray(connectorsResult.value?.data?.connectors)
        ? connectorsResult.value.data.connectors
        : [];
      setLinkedConnectors(rawRows.map((row) => normalizeLinkedConnectorRow(row)).filter((row) => row.status === "linked"));
    } else {
      if (detectRouteMissing(connectorsResult.reason)) missingRoutesDetected = true;
      setError((prev) => prev || summarizeError(connectorsResult.reason, "Could not load connectors."));
    }

    if (catalogResult.status === "fulfilled") {
      setCatalogRows(normalizeCatalog(catalogResult.value?.data?.catalog));
    } else {
      if (detectRouteMissing(catalogResult.reason)) missingRoutesDetected = true;
      setCatalogRows([]);
      setError((prev) => prev || summarizeError(catalogResult.reason, "Could not load connector catalog."));
    }

    if (activityResult.status === "fulfilled") {
      const apiRows = Array.isArray(activityResult.value?.data?.activity)
        ? activityResult.value.data.activity
        : (Array.isArray(activityResult.value?.data?.recentActivity) ? activityResult.value.data.recentActivity : []);
      const normalizedApiRows = normalizeConnectorActivityRows(apiRows, 10);
      const merged = dedupeConnectorActivityRows([...normalizedApiRows, ...snapshot.rows], 10);
      setRows(merged);
      setSource(normalizedApiRows.length > 0 ? "connectorsActivityEndpoint" : snapshot.source);
    } else {
      if (detectRouteMissing(activityResult.reason)) missingRoutesDetected = true;
      setError((prev) => prev || summarizeError(activityResult.reason, "Could not load connector activity."));
    }

    setSystemUpdating(missingRoutesDetected);
    setLoading(false);
  }, [isSelf, snapshot.rows, snapshot.source]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onRealtimeInsert = useCallback((payload) => {
    if (!isSelf) return;
    const nextRow = normalizeConnectorActivityRow(payload?.new || payload || {});
    setRows((prev) => dedupeConnectorActivityRows([nextRow, ...(prev || [])], 10));
    setSource("realtime");
  }, [isSelf]);

  const connectSpotify = useCallback(async () => {
    if (!isSelf || actionBusy) return;
    setActionBusy("connect");
    try {
      const res = await axios.get("/rora/main/connectors/spotify/start");
      const authUrl = String(res?.data?.authUrl || "").trim();
      if (!authUrl) {
        toast.error("Spotify connection URL is unavailable.");
        return;
      }
      const safeTarget = getSafeNavigationTarget(authUrl, {
        allowedOrigins: ALLOWED_CONNECTOR_ORIGINS,
      });
      if (!safeTarget || !ALLOWED_CONNECTOR_ORIGINS.includes(String(safeTarget.origin || "").trim().toLowerCase())) {
        console.error("Blocked unsafe connector redirect:", authUrl);
        toast.error("Blocked an unsafe Spotify redirect.");
        return;
      }
      window.location.assign(safeTarget.href);
    } catch (err) {
      toast.error(summarizeError(err, "Could not start Spotify connection."));
    } finally {
      setActionBusy("");
    }
  }, [actionBusy, isSelf]);

  const disconnectSpotify = useCallback(async () => {
    if (!isSelf || actionBusy) return;
    setActionBusy("disconnect");
    try {
      await axios.post("/rora/main/connectors/spotify/disconnect");
      toast.success("Spotify disconnected.");
      await refresh();
    } catch (err) {
      toast.error(summarizeError(err, "Could not disconnect Spotify."));
    } finally {
      setActionBusy("");
    }
  }, [actionBusy, isSelf, refresh]);

  const spotifyConnector = useMemo(
    () => linkedConnectors.find((row) => row.connectorKey === "spotify" && row.status === "linked") || null,
    [linkedConnectors]
  );

  const comingSoonTiles = useMemo(() => buildComingSoonTiles(catalogRows), [catalogRows]);

  return {
    rows,
    source,
    linkedConnectors,
    catalogRows,
    loading,
    error,
    systemUpdating,
    actionBusy,
    isSpotifyLinked: Boolean(spotifyConnector),
    spotifyConnector,
    comingSoonTiles,
    onRealtimeInsert,
    connectSpotify,
    disconnectSpotify,
    refresh,
  };
}
