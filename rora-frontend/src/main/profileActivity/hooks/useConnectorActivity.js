import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import { describeOAuthError } from "../../utils/oauthErrorCopy.js";
import { getSafeNavigationTarget } from "../../utils/safeNavigation.js";
import {
  dedupeConnectorActivityRows,
  normalizeConnectorActivityRows,
  normalizeConnectorActivityRow,
} from "../lib/activityNormalize.js";
import { buildComingSoonTiles } from "../lib/comingSoonTiles.js";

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

function detectRouteMissing(error) {
  const status = Number(error?.response?.status || 0);
  return status === 404 || status === 501;
}

/**
 * Connector endpoints answer with a machine `code` and a terse `error` string.
 * The code carries real copy; the `error` string is service vocabulary
 * ("Invalid OAuth state", "Failed to exchange Spotify tokens") and must never
 * reach a toast. `message`, when present, is already written for a person.
 */
function summarizeError(error, fallback) {
  const code = String(error?.response?.data?.code || "").trim();
  if (code) {
    const copy = describeOAuthError(code, error?.response?.data?.provider || "spotify");
    if (copy?.message) return copy.message;
  }
  const message = String(error?.response?.data?.message || "").trim();
  if (message) return message;
  return fallback || "Something went wrong. Try again.";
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

export default function useConnectorActivity({ activity, isSelf, profileUserId }) {
  const snapshot = useMemo(
    () => selectSnapshotRows(activity || {}),
    [activity?.connectorActivity, activity?.connectorActivityLegacy]
  );

  // Someone viewing another person's profile never calls /connectors — that is
  // a self-only endpoint. Their card is built from the profile activity
  // payload, which the server already gated on connector_activity_visibility.
  const viewerConnectors = useMemo(() => ({
    cards: Array.isArray(activity?.linkedConnectors?.cards) ? activity.linkedConnectors.cards : [],
    unlockedTileKeys: Array.isArray(activity?.linkedConnectors?.unlockedTileKeys)
      ? activity.linkedConnectors.unlockedTileKeys
      : [],
  }), [activity?.linkedConnectors]);

  const [rows, setRows] = useState(snapshot.rows);
  const [source, setSource] = useState(snapshot.source);
  const [cards, setCards] = useState(viewerConnectors.cards);
  const [unlockedTileKeys, setUnlockedTileKeys] = useState(viewerConnectors.unlockedTileKeys);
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

  useEffect(() => {
    if (isSelf) return;
    setCards(viewerConnectors.cards);
    setUnlockedTileKeys(viewerConnectors.unlockedTileKeys);
  }, [isSelf, viewerConnectors]);

  const readBusy = useRef(false);
  const owner = useRef(''); owner.current = `${profileUserId}:${isSelf}`;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const refresh = useCallback(async ({ background = false } = {}) => {
    if (!isSelf) {
      setLoading(false);
      return;
    }

    if (readBusy.current) return;
    readBusy.current = true;
    const capturedOwner = owner.current;
    if (!background) { setLoading(true); setError(""); }
    let missingRoutesDetected = false;

    const [connectorsResult, catalogResult, activityResult] = await Promise.allSettled([
      axios.get("/rora/main/connectors"),
      axios.get("/rora/main/connectors/catalog"),
      axios.get("/rora/main/connectors/activity"),
    ]);

    readBusy.current = false;
    if (!mounted.current || capturedOwner !== owner.current) return;
    if (connectorsResult.status === "fulfilled") {
      const payload = connectorsResult.value?.data || {};
      const rawRows = Array.isArray(payload.connectors) ? payload.connectors : [];
      setLinkedConnectors(rawRows.map((row) => normalizeLinkedConnectorRow(row)).filter((row) => row.status === "linked"));
      setCards(Array.isArray(payload.cards) ? payload.cards : []);
      setUnlockedTileKeys(Array.isArray(payload.unlockedTileKeys) ? payload.unlockedTileKeys : []);
    } else {
      if (detectRouteMissing(connectorsResult.reason)) missingRoutesDetected = true;
      if (!background) setError((prev) => prev || summarizeError(connectorsResult.reason, "Could not load connectors."));
    }

    if (catalogResult.status === "fulfilled") {
      setCatalogRows(normalizeCatalog(catalogResult.value?.data?.catalog));
    } else {
      if (detectRouteMissing(catalogResult.reason)) missingRoutesDetected = true;
      if (!background) setCatalogRows([]);
      if (!background) setError((prev) => prev || summarizeError(catalogResult.reason, "Could not load connector catalog."));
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
      if (!background) setError((prev) => prev || summarizeError(activityResult.reason, "Could not load connector activity."));
    }

    if (!background) setSystemUpdating(missingRoutesDetected);
    setLoading(false);
  }, [isSelf, snapshot.rows, snapshot.source]);

  useEffect(() => {
    void refresh({ background: true });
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
        toast.error("Spotify isn't available right now. Nothing was connected — try again in a moment.");
        return;
      }
      const safeTarget = getSafeNavigationTarget(authUrl, {
        allowedOrigins: ALLOWED_CONNECTOR_ORIGINS,
      });
      if (!safeTarget || !ALLOWED_CONNECTOR_ORIGINS.includes(String(safeTarget.origin || "").trim().toLowerCase())) {
        console.error("Blocked unsafe connector redirect:", authUrl);
        toast.error("We couldn't open Spotify safely, so nothing was connected. Try again.");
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

  /**
   * Removes the card, NOT the sign-in method.
   *
   * The `oauth_identities` row stays, so anyone who signs in with Discord can
   * still do so. Wiping that here would mean someone tidying up their profile
   * silently loses a way into their account.
   */
  const disconnectDiscord = useCallback(async () => {
    if (!isSelf || actionBusy) return;
    setActionBusy("disconnect-discord");
    try {
      await axios.post("/rora/main/connectors/unlink", {
        connectorType: "social",
        connectorKey: "discord",
      });
      toast.success("Discord removed from your profile. You can still sign in with it.");
      await refresh();
    } catch (err) {
      toast.error(summarizeError(err, "Could not remove Discord from your profile."));
    } finally {
      setActionBusy("");
    }
  }, [actionBusy, isSelf, refresh]);

  const spotifyConnector = useMemo(
    () => linkedConnectors.find((row) => row.connectorKey === "spotify" && row.status === "linked") || null,
    [linkedConnectors]
  );

  const comingSoonTiles = useMemo(
    () => buildComingSoonTiles(catalogRows, unlockedTileKeys),
    [catalogRows, unlockedTileKeys]
  );

  const discordCard = useMemo(
    () => cards.find((card) => card?.connectorKey === "discord") || null,
    [cards]
  );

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
    cards,
    discordCard,
    isDiscordLinked: Boolean(discordCard),
    unlockedTileKeys,
    comingSoonTiles,
    disconnectDiscord,
    onRealtimeInsert,
    connectSpotify,
    disconnectSpotify,
    refresh,
  };
}
