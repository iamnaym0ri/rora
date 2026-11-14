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

const FALLBACK_COMING_SOON = {
  discord: { key: "discord", label: "Discord", description: "Show your Discord identity and verified accounts", status: "available" },
  spotify: { key: "spotify", label: "Spotify", description: "Coming soon", status: "planned" },
  xbox: { key: "xbox", label: "Xbox", description: "Coming soon", status: "planned" },
  playstation: { key: "playstation", label: "PlayStation", description: "Coming soon", status: "planned" },
  youtube: { key: "youtube", label: "YouTube", description: "Coming soon", status: "planned" },
};

// Release 2.2.19 (owner item 18): Steam is no longer offered as coming soon. A Steam account Discord has verified
// still shows ("Verified via Discord"), because it is not a coming-soon placeholder but something the person has.
const COMING_SOON_ORDER = ["discord", "spotify", "xbox", "playstation", "youtube"];
const FORCED_COMING_SOON_KEYS = new Set(["spotify", "xbox"]);
const RETIRED_COMING_SOON = { steam: { key: "steam", label: "Steam", status: "planned" } };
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

/**
 * The tile strip under the card.
 *
 * A tile is "unlocked" when a linked connector vouches for it — today that
 * means Discord reported a verified, publicly-visible account of that type. An
 * unlocked tile is no longer "Coming soon": Rora has not integrated Steam, but
 * it can honestly say the person has a verified Steam account.
 */
function buildComingSoonTiles(catalogRows = [], unlockedTileKeys = []) {
  const byKey = new Map((catalogRows || []).map((row) => [row.key, row]));
  const unlocked = new Set(unlockedTileKeys || []);
  const rows = [];

  // The server's catalog may still list Steam (older apps keep their own list): it only ever shows here unlocked.
  const order = [...COMING_SOON_ORDER, ...Object.keys(RETIRED_COMING_SOON).filter((key) => unlocked.has(key))];
  for (const key of order) {
    const source = byKey.get(key) || FALLBACK_COMING_SOON[key] || RETIRED_COMING_SOON[key];
    if (!source) continue;

    const status = String(source.status || "").trim().toLowerCase();
    const forcedComingSoon = FORCED_COMING_SOON_KEYS.has(key) && !unlocked.has(key);
    if (status === "available" && !forcedComingSoon && !unlocked.has(key)) continue;

    rows.push({
      key,
      label: source.label || source.displayName || key,
      unlocked: unlocked.has(key),
      description: unlocked.has(key)
        ? "Verified via Discord"
        : (forcedComingSoon ? "Coming soon" : (source.description || "Coming soon")),
    });
  }

  // Unlocked tiles earn their place ahead of placeholders.
  rows.sort((a, b) => Number(b.unlocked) - Number(a.unlocked));

  if (rows.length > 0) return rows.slice(0, 4);

  return COMING_SOON_ORDER
    .map((key) => FALLBACK_COMING_SOON[key])
    .filter(Boolean)
    .map((row) => ({ ...row, unlocked: false }))
    .slice(0, 4);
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
