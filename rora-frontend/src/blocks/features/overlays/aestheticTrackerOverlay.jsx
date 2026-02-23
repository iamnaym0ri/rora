import { useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import { XI } from "../../../assets/svg.jsx";
import "../../../verse.css";

function pct(v) {
  return `${Math.round((Number(v || 0) * 100))}%`;
}

function identityLabel(identity) {
  if (!identity) return "Forming";
  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend.slice(0, 2).map((x) => x.label || x.id).join(" + ");
  }
  return identity.label || identity.primaryAestheticId || "Forming";
}

function UserRow({ user }) {
  if (!user) return null;
  return (
    <button type="button" className="atrkOverlay__userRow">
      <div className="atrkOverlay__userAvatar">
        {user.pfp ? <img src={user.pfp} alt="" /> : <span>{(user.displayName || "?")[0]}</span>}
      </div>
      <div className="atrkOverlay__userMeta">
        <div className="atrkOverlay__userName">{user.displayName || "User"}</div>
        <div className="atrkOverlay__userHandle">@{user.username || "user"}</div>
      </div>
      <div className="atrkOverlay__userScore">{pct(user.similarity)}</div>
    </button>
  );
}

export default function AestheticTrackerOverlay({ verseType = "aesthetics" }) {
  const { emitIntent } = useVerse();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [tracker, setTracker] = useState(null);
  const [stale, setStale] = useState(false);

  const fetchTracker = async ({ force = false } = {}) => {
    setError("");
    if (force) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await axios.get("/verses/aesthetic/tracker", {
        params: {
          verseType,
          detail: 1,
          forceRefresh: force ? 1 : 0,
        },
      });
      setTracker(res.data?.tracker || null);
      setStale(Boolean(res.data?.stale));
    } catch (err) {
      setError("Could not load tracker details right now.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTracker({ force: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const snapshot = tracker?.snapshot || null;
  const details = tracker?.details || null;
  const identity = snapshot?.identity || null;
  const signals = snapshot?.signals || {};
  const explanation = snapshot?.explanation || {};
  const theme = snapshot?.theme || {
    bg: "#12151a",
    border: "#3d4757",
    accent: "#9cb5d8",
  };

  const label = useMemo(() => identityLabel(identity), [identity]);

  return (
    <div
      className="atrkOverlay"
      style={{
        "--atrk-bg": theme.bg,
        "--atrk-border": theme.border,
        "--atrk-accent": theme.accent,
      }}
    >
      <div className="atrkOverlay__top">
        <div>
          <div className="atrkOverlay__kicker">Aesthetic Tracker</div>
          <div className="atrkOverlay__title">{label}</div>
          {stale ? <div className="atrkOverlay__stale">Snapshot is updating in the background.</div> : null}
        </div>
        <div className="atrkOverlay__topActions">
          <button
            type="button"
            className="atrkOverlay__refresh"
            onClick={() => fetchTracker({ force: true })}
            disabled={refreshing}
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
          <button
            type="button"
            className="atrkOverlay__close"
            onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "AestheticTrackerOverlay" })}
            aria-label="Close"
          >
            <XI size={18} />
          </button>
        </div>
      </div>

      {loading ? <div className="atrkOverlay__loading">Loading tracker...</div> : null}
      {!loading && error ? <div className="atrkOverlay__error">{error}</div> : null}

      {!loading && !error ? (
        <div className="atrkOverlay__body">
          <section className="atrkOverlay__card">
            <div className="atrkOverlay__sectionTitle">Identity</div>
            {snapshot?.status !== "ready" ? (
              <div className="atrkOverlay__forming">
                Your aesthetic is still forming. Interact with more posts to sharpen your assignment.
              </div>
            ) : (
              <>
                <div className="atrkOverlay__identity">{label}</div>
                <div className="atrkOverlay__chips">
                  <span className="atrkOverlay__chip">Confidence {pct(identity?.confidence)}</span>
                  <span className="atrkOverlay__chip">Distinctiveness {pct(signals?.distinctiveness)}</span>
                  <span className="atrkOverlay__chip">{signals?.evolutionStatus || "evolving"}</span>
                </div>
                {snapshot?.chatRouting?.channelKey ? (
                  <div className="atrkOverlay__routing">
                    Chat stream: #{snapshot.chatRouting.channelKey} ({snapshot.chatRouting.source || "fallback"})
                  </div>
                ) : null}
              </>
            )}
          </section>

          <section className="atrkOverlay__card">
            <div className="atrkOverlay__sectionTitle">Why This</div>
            <div className="atrkOverlay__headline">{explanation?.headline || "We’re learning your taste profile."}</div>
            <div className="atrkOverlay__list">
              {(explanation?.bullets || []).map((b, idx) => (
                <div key={`why-${idx}`} className="atrkOverlay__listItem">
                  {b}
                </div>
              ))}
            </div>
          </section>

          <section className="atrkOverlay__card">
            <div className="atrkOverlay__sectionTitle">Social Discovery</div>
            <div className="atrkOverlay__grid">
              <div>
                <div className="atrkOverlay__groupTitle">Similar</div>
                {(details?.social?.similarUsers || []).slice(0, 4).map((u) => (
                  <UserRow key={`sim-${u.subAccId}`} user={u} />
                ))}
              </div>
              <div>
                <div className="atrkOverlay__groupTitle">Nearby</div>
                {(details?.social?.nearbyUsers || []).slice(0, 4).map((u) => (
                  <UserRow key={`near-${u.subAccId}`} user={u} />
                ))}
              </div>
              <div>
                <div className="atrkOverlay__groupTitle">Contrast</div>
                {(details?.social?.contrastUsers || []).slice(0, 4).map((u) => (
                  <UserRow key={`con-${u.subAccId}`} user={u} />
                ))}
              </div>
            </div>
          </section>

          <section className="atrkOverlay__card">
            <div className="atrkOverlay__sectionTitle">Recommended Boards</div>
            <div className="atrkOverlay__list">
              {(details?.recommendations?.boards || []).slice(0, 6).map((b) => (
                <div key={`board-${b.id}`} className="atrkOverlay__listItem">
                  <strong>{b.name}</strong>
                  {b.ownerUsername ? ` by @${b.ownerUsername}` : ""}
                </div>
              ))}
            </div>
          </section>

          <section className="atrkOverlay__card">
            <div className="atrkOverlay__sectionTitle">Recommended Content</div>
            <div className="atrkOverlay__list">
              {(details?.recommendations?.posts || []).slice(0, 8).map((p) => (
                <div key={`post-${p.id}`} className="atrkOverlay__listItem">
                  <strong>{p.caption || "Untitled post"}</strong>
                  {p.userHandle ? ` · @${p.userHandle}` : ""}
                </div>
              ))}
            </div>
          </section>

          <section className="atrkOverlay__card">
            <div className="atrkOverlay__sectionTitle">Evolution Preview</div>
            <div className="atrkOverlay__list">
              {(details?.history || []).slice(-6).reverse().map((h, idx) => (
                <div key={`hist-${idx}`} className="atrkOverlay__listItem">
                  <strong>{h.primaryAestheticId || "forming"}</strong> · confidence {pct(h.confidence)} ·{" "}
                  {h.at ? new Date(h.at).toLocaleDateString() : "recent"}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
