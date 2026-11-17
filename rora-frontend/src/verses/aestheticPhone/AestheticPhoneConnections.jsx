import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Search, UserMinus, X } from "lucide-react";
import axios from "../../axios.jsx";
import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { connectionAction, connectionRows, filterConnections } from "./aestheticConnections.js";

// Release 2.2.18 (owner item 19): a member's followers and following, one person per row, each row opening their
// profile (Back returns here). After Instagram's list:
//  - the two lists as tabs with their counts, opening on the one that was tapped;
//  - a search over the list;
//  - on someone else's list the people you already follow come first, with Follow / Following / Requested on each
//    row; "Follows you" where they do; on your own followers list, Remove (with a confirmation, as Instagram asks);
//  - a private account you can't see says so instead of an empty list.
// The page is one entry of the shell's page stack (AestheticPhoneShell.jsx), so Android Back, its arrow and the edge
// swipe step back one page at a time.
const FOLLOW_ERROR = "Couldn't update that follow. Try again.";
const REMOVE_ERROR = "Couldn't remove this follower. Try again.";

export default function AestheticPhoneConnections({ subAccId, initialTab = "followers", title = "", onClose, onOpenProfile }) {
  const { userSubAccount } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype) || "aesthetics";
  const verseId = runtime.verseId ?? null;
  const viewerId = userSubAccount?.id ?? runtime.subaccountId ?? null;
  const own = viewerId != null && String(subAccId) === String(viewerId);

  const [tab, setTab] = useState(initialTab === "following" ? "following" : "followers");
  const [data, setData] = useState({ followers: [], following: [] });
  const [status, setStatus] = useState("loading");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(() => new Set());
  const [rowError, setRowError] = useState({});
  const [confirmRemove, setConfirmRemove] = useState(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = requestRef.current + 1;
    requestRef.current = request;
    const generation = nativeSessionBoundary.capture();
    setStatus((current) => (current === "ready" ? "ready" : "loading"));
    try {
      const response = await axios.get(`/verses/users/subacc/${encodeURIComponent(subAccId)}/connections`, { params: { verseType, verseId } });
      if (request !== requestRef.current || !nativeSessionBoundary.current(generation)) return;
      setData({
        followers: Array.isArray(response.data?.followers) ? response.data.followers : [],
        following: Array.isArray(response.data?.following) ? response.data.following : [],
      });
      setStatus("ready");
    } catch (error) {
      if (request !== requestRef.current) return;
      setStatus(error?.response?.status === 403 ? "private" : "error");
    }
  }, [subAccId, verseId, verseType]);

  useEffect(() => {
    void load();
    return () => { requestRef.current += 1; };
  }, [load]);

  const followerIds = useMemo(
    () => (own ? new Set(data.followers.map((row) => String(row?.id ?? ""))) : null),
    [data.followers, own],
  );
  const rows = useMemo(
    () => filterConnections(connectionRows(data[tab], { own, followerIds, viewerId }), query),
    [data, followerIds, own, query, tab, viewerId],
  );

  const patchRow = (id, patch) => {
    setData((current) => ({
      followers: current.followers.map((row) => (String(row?.id) === id ? { ...row, ...patch } : row)),
      following: current.following.map((row) => (String(row?.id) === id ? { ...row, ...patch } : row)),
    }));
  };
  const setRowBusy = (id, on) => setBusy((current) => {
    const next = new Set(current);
    if (on) next.add(id); else next.delete(id);
    return next;
  });

  const toggleFollow = async (row) => {
    if (busy.has(row.id)) return;
    const before = { isFollowing: row.isFollowing, requestPending: row.requestPending };
    // As the profile's own button does: unfollow at once; a follow is a request where the account is private, which
    // only the server knows here, so its answer settles it.
    patchRow(row.id, row.isFollowing || row.requestPending ? { isFollowing: false, requestPending: false } : { isFollowing: true });
    setRowBusy(row.id, true);
    setRowError((current) => ({ ...current, [row.id]: "" }));
    try {
      const response = await axios.post("/verses/users/follow/toggle", { verseType, verseId, targetSubAccId: row.id });
      const payload = response?.data || {};
      const following = payload.isFollowing ?? payload.following ?? payload.is_following;
      const pending = payload.requestPending ?? payload.request_pending;
      if (following !== undefined || pending !== undefined) {
        patchRow(row.id, { isFollowing: Boolean(following), requestPending: Boolean(pending) });
      }
    } catch {
      patchRow(row.id, before);
      setRowError((current) => ({ ...current, [row.id]: FOLLOW_ERROR }));
    } finally {
      setRowBusy(row.id, false);
    }
  };

  const removeFollower = async (row) => {
    setConfirmRemove(null);
    if (busy.has(row.id)) return;
    setRowBusy(row.id, true);
    setRowError((current) => ({ ...current, [row.id]: "" }));
    try {
      await axios.post("/verses/users/followers/remove", { verseType, verseId, targetSubAccId: row.id });
      setData((current) => ({ ...current, followers: current.followers.filter((entry) => String(entry?.id) !== row.id) }));
    } catch {
      setRowError((current) => ({ ...current, [row.id]: REMOVE_ERROR }));
    } finally {
      setRowBusy(row.id, false);
    }
  };

  const counts = { followers: data.followers.length, following: data.following.length };
  const heading = title ? `@${String(title).replace(/^@+/, "")}` : own ? "Your connections" : "Connections";

  return (
    <section className="av-phone-fullroute av-phone-connections" data-role="phone-connections" data-tab={tab}>
      <header className="av-phone-fullroute__bar">
        <button type="button" className="av-phone-fullroute__icon" onClick={onClose} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <span>{heading}</span>
        <span aria-hidden="true" />
      </header>

      <div className="av-phone-connections__body">
        <nav className="av-phone-connections__tabs" aria-label="Followers and following">
          {["followers", "following"].map((key) => (
            <button key={key} type="button" data-active={tab === key ? "true" : "false"} aria-pressed={tab === key} onClick={() => setTab(key)}>
              <b>{status === "ready" ? counts[key] : "–"}</b> {key}
            </button>
          ))}
        </nav>

        {status === "ready" && (data.followers.length || data.following.length) ? (
          <label className="av-phone-connections__search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder="Search"
              aria-label={`Search ${tab}`}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query ? (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>
            ) : null}
          </label>
        ) : null}

        <div className="av-phone-connections__scroll" data-role="connections-scroll">
          {status === "loading" ? (
            <div className="av-phone-connections__skeleton" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, index) => <span key={index} />)}
            </div>
          ) : null}

          {status === "private" ? (
            <div className="av-phone-state" data-state="private">
              <h3>This account is private</h3>
              <p>Follow it to see who it follows and who follows it.</p>
            </div>
          ) : null}

          {status === "error" ? (
            <div className="av-phone-state" data-state="error">
              <h3>Couldn&apos;t load this list.</h3>
              <button type="button" onClick={() => void load()}>Try again</button>
            </div>
          ) : null}

          {status === "ready" && !rows.length ? (
            <p className="av-phone-connections__empty" role="status">
              {query ? "No one matches that search."
                : tab === "followers" ? (own ? "When people follow you, they'll show here." : "No followers yet.")
                  : (own ? "People you follow will show here." : "Not following anyone yet.")}
            </p>
          ) : null}

          {status === "ready" && rows.length ? (
            <ul className="av-phone-connections__list">
              {rows.map((row) => {
                const action = connectionAction(row, { own, tab });
                const rowBusy = busy.has(row.id);
                return (
                  <li key={row.id} className="av-phone-connections__row" data-role="connection-row">
                    <button type="button" className="av-phone-connections__person" onClick={() => onOpenProfile?.(row.id)} aria-label={`Open ${row.displayName}'s profile`}>
                      <span className="av-phone-connections__avatar" aria-hidden="true">
                        {row.pfp ? <ProtectedImage src={row.pfp} alt="" /> : <span>{row.displayName.charAt(0).toUpperCase()}</span>}
                      </span>
                      <span className="av-phone-connections__names">
                        <b>{row.displayName}</b>
                        <em>
                          {row.username ? `@${row.username}` : ""}
                          {row.followsYou && !(own && tab === "followers") ? <i className="av-phone-connections__chip">Follows you</i> : null}
                        </em>
                      </span>
                    </button>
                    {action ? (
                      <button
                        type="button"
                        className="av-phone-connections__action"
                        data-kind={action.kind}
                        data-state={action.state || "idle"}
                        disabled={rowBusy}
                        aria-busy={rowBusy ? "true" : undefined}
                        onClick={() => (action.kind === "remove" ? setConfirmRemove(row) : void toggleFollow(row))}
                      >
                        {action.label}
                      </button>
                    ) : null}
                    <ErrorToast message={rowError[row.id]} id="aesthetic-connections-error" />
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </div>

      {confirmRemove ? (
        <AestheticBottomSheet open onClose={() => setConfirmRemove(null)} ariaLabel="Remove follower" dataRole="connections-remove-confirm" bodyClassName="av-phone-sheet__card">
          <h3>Remove follower?</h3>
          <p>{`Rora won't tell ${confirmRemove.displayName} they were removed from your followers.`}</p>
          <button type="button" className="is-danger" onClick={() => void removeFollower(confirmRemove)}><UserMinus size={17} />Remove</button>
          <button type="button" onClick={() => setConfirmRemove(null)}>Cancel</button>
        </AestheticBottomSheet>
      ) : null}
    </section>
  );
}
