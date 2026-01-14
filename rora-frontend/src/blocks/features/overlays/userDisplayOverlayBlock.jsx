// UserDisplayOverlayBlock.jsx
import { useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import { XI } from "../../../assets/svg.jsx";
import "../../../verse.css";

export default function UserDisplayOverlayBlock({ subAccId, verseType }) {
  const { emitIntent } = useVerse();

  const [user, setUser] = useState(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [busy, setBusy] = useState(false);

  // if backend can return an existing threadId, we’ll use it; otherwise we set it after creation
  const [dmThreadId, setDmThreadId] = useState(null);

  // boards/avatars can be returned by API later; we fallback safely
  const [activeBoardId, setActiveBoardId] = useState(null);

  const intent = (type, payload = {}) =>
    emitIntent({ type, from: "UserDisplayOverlayBlock", payload });

  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const resolveUrl = (u) => {
    if (!u) return null;
    if (/^https?:\/\//i.test(u)) return u;
    const path = u.startsWith("/") ? u : `/${u}`;
    return `${API_BASE}${path}`;
  };

  useEffect(() => {
    if (!subAccId || !verseType) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await axios.get(`/verses/users/subacc/${subAccId}`, {
          params: { verseType },
        });
        if (cancelled) return;

        const nextUser = res.data?.user || null;
        setUser(nextUser);
        setIsFollowing(!!res.data?.isFollowing);

        // optional: if you return this from backend (recommended)
        setDmThreadId(res.data?.dmThreadId || res.data?.threadId || null);

        // default board selection
        const boards = Array.isArray(res.data?.boards) ? res.data.boards : [];
        if (boards.length) setActiveBoardId(boards[0].id);
      } catch (e) {
        if (!cancelled) console.error("UserDisplayOverlayBlock load failed:", e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [subAccId, verseType]);

  const cfg = useMemo(
    () => ({
      showClose: true,
      studioTitle: "Studio",
    }),
    []
  );

  const toggleFollow = async () => {
    if (!subAccId || !verseType) return;
    setBusy(true);
    try {
      const res = await axios.post("/verses/users/follow/toggle", {
        verseType,
        targetSubAccId: subAccId,
      });

      setIsFollowing(!!res.data?.isFollowing);

      // update counts locally (target followers count changes)
      setUser((u) => {
        if (!u) return u;
        const nextFollowers =
          res.data?.user?.acc_settings?.followers_count ??
          res.data?.followers_count ??
          u.acc_settings?.followers_count;

        return {
          ...u,
          acc_settings: {
            ...(u.acc_settings || {}),
            followers_count: nextFollowers ?? 0,
          },
        };
      });
    } catch (e) {
      console.error("toggleFollow failed:", e);
    } finally {
      setBusy(false);
    }
  };

  const openThreadUI = (threadId) => {
    if (!threadId) return;
    const pd = user?.profiledata || {};
    const label = pd?.name || pd?.username || "Messages";

    intent("CLOSE_OVERLAY");
    intent("OPEN_PRIVATE_MESSAGES");
    intent("OPEN_DM_THREAD", { threadId, label });
  };

  const newChatOrMessage = async () => {
    if (dmThreadId) return openThreadUI(dmThreadId);
    if (!subAccId || !verseType) return;

    setBusy(true);
    try {
      const res = await axios.post("/verses/dm/thread", {
        verseType,
        participantSubAccIds: [subAccId],
        isGroup: false,
      });

      const threadId = res.data?.thread?.id;
      if (!threadId) return;

      setDmThreadId(threadId);
      openThreadUI(threadId);
    } catch (e) {
      console.error("newChat failed:", e);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="avatar-profile-block aest-prof">
        <div className="aest-prof__topbar">
          <p className="aest-prof__topbarTitle">Aesthetic Profile</p>
          <button
            type="button"
            className="aest-prof__close"
            onClick={() => intent("CLOSE_OVERLAY")}
            aria-label="Close"
            title="Close"
          >
            <span className="v-nav-ic" aria-hidden="true">
              <XI />
            </span>
          </button>
        </div>
        <div className="aest-prof__body">
          <div style={{ opacity: 0.75, padding: 8 }}>Loading…</div>
        </div>
      </div>
    );
  }

  const pd = user.profiledata || {};
  const identity = {
    username: pd?.username ?? "user",
    name: pd?.name ?? "Unnamed",
    pfpUrl: resolveUrl(pd?.pfp),
    bannerUrl: resolveUrl(pd?.banner),
  };

  const followers = user.acc_settings?.followers_count ?? 0;
  const following = user.acc_settings?.following_count ?? 0;

  // Optional: if backend later returns these, we’ll render them.
  // Keep same shape as your AvatarProfileBlock expects.
  const seedBoards = [
    { id: "b1", name: "Soft Pink", items: [{ id: "p1" }] },
    { id: "b2", name: "Scene / Y2K", items: [{ id: "p2" }] },
    { id: "b3", name: "Rock", items: [{ id: "p3" }] },
  ];

  const boards = Array.isArray(user?.acc_settings?.boards) && user.acc_settings.boards.length
    ? user.acc_settings.boards
    : seedBoards;

  const activeId = activeBoardId ?? boards?.[0]?.id ?? null;
  const activeBoard = boards.find((b) => b.id === activeId) ?? boards?.[0] ?? null;

  // Avatar + registry (optional)
  const avatar = user?.acc_settings?.avatar ?? { base: null, slots: {} };
  const registryById = user?.acc_settings?.registryById ?? {};

  const studioBg = identity.bannerUrl ?? null;

  return (
    <div className="avatar-profile-block aest-prof">
      <div className="aest-prof__topbar">
        <p className="aest-prof__topbarTitle">Aesthetic Profile</p>

        {cfg.showClose && (
          <button
            type="button"
            className="aest-prof__close"
            onClick={() => intent("CLOSE_OVERLAY")}
            aria-label="Close"
            title="Close"
          >
            <span className="v-nav-ic" aria-hidden="true">
              <XI />
            </span>
          </button>
        )}
      </div>

      <div className="aest-prof__body">
        {/* Studio FIRST (same as AvatarProfileBlock) */}
        <StudioCard
          title={cfg.studioTitle}
          bg={studioBg}
          avatar={avatar}
          registryById={registryById}
        />

        {/* Identity BELOW studio (same structure, then add social/actions) */}
        <div className="aest-prof__identity">
          <div className="aest-prof__who">
            <div className="aest-prof__pfp">
              {identity.pfpUrl ? <img src={identity.pfpUrl} alt="" /> : <span />}
            </div>

            <div className="aest-prof__whoText">
              <div className="aest-prof__user">@{identity.username}</div>
              <div className="aest-prof__name">{identity.name}</div>
            </div>
          </div>

          <div className="aest-prof__miniHint">Avatar + studio evolves from your boards.</div>

          {/* Social stats reusing chip styling */}
          <div className="aest-prof__boardRow" style={{ marginTop: 10 }}>
            <div className="aest-prof__boardChip aest-prof__statChip">
              <span>Followers</span>
              <span className="aest-prof__boardCount">{followers}</span>
            </div>
            <div className="aest-prof__boardChip aest-prof__statChip">
              <span>Following</span>
              <span className="aest-prof__boardCount">{following}</span>
            </div>
          </div>

          {/* Actions row reusing existing buttons */}
          <div className="aest-prof__actions">
            <button
              type="button"
              className="aest-prof__btn"
              onClick={toggleFollow}
              disabled={busy}
              title={isFollowing ? "Unfollow" : "Follow"}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>

            <button
              type="button"
              className="aest-prof__btn is-primary"
              onClick={newChatOrMessage}
              disabled={busy}
              title={dmThreadId ? "Open messages" : "Create chat"}
            >
              {dmThreadId ? "Message" : "New Chat"}
            </button>
          </div>
        </div>

        {/* Boards LAST (same style) */}
        <div className="aest-prof__boards">
          <div className="aest-prof__sectionTitle">
            <span>Boards</span>
            {activeBoard?.name ? (
              <em className="aest-prof__muted">Active: {activeBoard.name}</em>
            ) : null}
          </div>

          <div className="aest-prof__boardRow">
            {boards.map((b) => {
              const isActive = b.id === activeId;
              const count = Array.isArray(b.items) ? b.items.length : 0;

              return (
                <button
                  key={b.id}
                  type="button"
                  className={`aest-prof__boardChip ${isActive ? "is-active" : ""}`}
                  onClick={() => setActiveBoardId(b.id)}
                  title={b.name}
                  aria-pressed={isActive}
                >
                  <span className="aest-prof__boardName">{b.name}</span>
                  <span className="aest-prof__boardCount">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Later: you can replace these with "View Posts" / "Open Board" intents */}
        </div>
      </div>
    </div>
  );
}

function StudioCard({ title, bg, avatar, registryById }) {
  return (
    <div className="aest-prof__studio">
      <div className="aest-prof__studioTop">
        <div className="aest-prof__studioTitle">{title}</div>
        <div className="aest-prof__studioHint">Avatar + space snapshot</div>
      </div>

      <div
        className="aest-prof__studioCanvas"
        style={bg ? { backgroundImage: `url(${bg})` } : undefined}
      >
        <div className="aest-prof__avatarWrap">
          <AvatarRenderer avatar={avatar} registryById={registryById} />
        </div>
      </div>
    </div>
  );
}

function AvatarRenderer({ avatar, registryById }) {
  const slotSrc = (slot) => {
    const id = avatar?.slots?.[slot];
    if (!id) return null;
    const item = registryById?.[id];
    return item?.layerSrc || item?.thumb || null;
  };

  const baseSrc = (() => {
    const baseId = avatar?.base || avatar?.slots?.base;
    if (!baseId) return null;
    const item = registryById?.[baseId];
    return (
      item?.layerSrc ||
      item?.thumb ||
      (typeof baseId === "string" && /^https?:\/\//.test(baseId) ? baseId : null)
    );
  })();

  const layers = [
    baseSrc,
    slotSrc("hair"),
    slotSrc("top"),
    slotSrc("bottom"),
    slotSrc("shoes"),
    slotSrc("accessory"),
    slotSrc("aura"),
  ].filter(Boolean);

  return (
    <div className="aest-prof__avatar">
      {layers.length === 0 ? <div className="aest-prof__avatarBase" /> : null}

      {layers.map((src, i) => (
        <img
          key={`${src}-${i}`}
          className="aest-prof__layer"
          src={src}
          alt=""
          draggable={false}
          loading="lazy"
        />
      ))}
    </div>
  );
}
