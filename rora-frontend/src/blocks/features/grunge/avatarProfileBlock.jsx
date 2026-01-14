import { useMemo } from "react";
import { useVerse } from "../../../verseContext.js";
import { XI } from "../../../assets/svg.jsx";
import "../../../verse.css";

/**
 * AvatarProfileBlock
 * - Studio (space + avatar) on top
 * - User identity below (pfp, username, name)
 * - Boards at bottom
 *
 * Props (optional):
 * data = {
 *   boards: [{ id, name, items:[{id,tags:[]}] }],
 *   avatar: { base?, slots:{ hair, top, bottom, shoes, accessory, aura } },
 *   registryById: { [itemId]: { id, slot, name, layerSrc, thumb, tags } }
 * }
 */
export default function AvatarProfileBlock({ data, ui }) {
  const { emitIntent, routeState, userSubAccount } = useVerse();

  const cfg = useMemo(
    () => ({
      showIdentity: ui?.showIdentity ?? true,
      showBoards: ui?.showBoards ?? true,
      showClose: ui?.showClose ?? true,
      studioTitle: ui?.studioTitle ?? "Studio",
      studioBg: ui?.studioBg ?? null,
    }),
    [ui]
  );

  // ---- Resolve API url + user identity from context ----
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const resolveUrl = (u) => {
    if (!u) return null;
    if (/^https?:\/\//i.test(u)) return u;
    const path = u.startsWith("/") ? u : `/${u}`;
    return `${API_BASE}${path}`;
  };

  // note: your console shows `profiledata` (lowercase)
  const pd =
    userSubAccount?.profiledata ||
    userSubAccount?.profileData ||
    userSubAccount?.profile ||
    {};

  const identity = {
    id: userSubAccount?.id ?? "me",
    username: pd?.username ?? "user",
    name: pd?.name ?? "Unnamed",
    pfpUrl: resolveUrl(pd?.pfp),
    bannerUrl: resolveUrl(pd?.banner),
  };

  // ...inside AvatarProfileBlock component (near identity resolution)

  const acc = userSubAccount?.acc_settings || {};
  const followersCount =
    (typeof acc.followers_count === "number" ? acc.followers_count : null) ??
    (Array.isArray(acc.followers) ? acc.followers.length : 0);

  const followingCount =
    (typeof acc.following_count === "number" ? acc.following_count : null) ??
    (Array.isArray(acc.following) ? acc.following.length : 0);


  // ---- Boards: from props if present, else fallback seed ----
  const seedBoards = useMemo(
    () => ([
      { id: "b1", name: "Soft Pink", items: [{ id: "p1", tags: ["soft", "pink", "cute"] }] },
      { id: "b2", name: "Scene / Y2K", items: [{ id: "p2", tags: ["scene", "y2k", "neon"] }] },
      { id: "b3", name: "Rock", items: [{ id: "p3", tags: ["rock", "black", "metal"] }] },
    ]),
    []
  );

  const boards = Array.isArray(data?.boards) && data.boards.length ? data.boards : seedBoards;

  const activeBoardId = routeState?.activeBoardId ?? boards?.[0]?.id ?? null;
  const activeBoard = boards.find((b) => b.id === activeBoardId) ?? boards?.[0] ?? null;

  // Avatar comes from routeState first (live editing), then props
  const avatar = routeState?.avatarDraft ?? data?.avatar ?? { base: null, slots: {} };
  const registryById = data?.registryById ?? routeState?.registryById ?? {};

  const handle = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AvatarProfileBlock", payload, meta });

  const onPickBoard = (boardId) => {
    if (!boardId) return;
    handle("SET_ACTIVE_BOARD", { boardId });
  };

  const studioBg = cfg.studioBg ?? identity.bannerUrl ?? null;

  return (
    <div className="avatar-profile-block aest-prof">
      {/* minimal topbar: close only */}
      <div className="aest-prof__topbar">
        <p className="aest-prof__topbarTitle">Aesthetic Profile</p>

        {cfg.showClose && (
          <button
            type="button"
            className="aest-prof__close"
            onClick={() => handle("CLOSE_PROFILE_PANEL")}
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
        {/* 1) Studio FIRST */}
        <StudioCard
          title={cfg.studioTitle}
          bg={studioBg}
          avatar={avatar}
          registryById={registryById}
        />

        {/* 2) Identity BELOW studio */}
        {cfg.showIdentity && (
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

            {/* optional: small hint line */}
            <div className="aest-prof__miniHint">Avatar + studio evolves from your boards.</div>

            <div className="aest-prof__boardRow" style={{ marginTop: 10 }}>
              <div className="aest-prof__boardChip aest-prof__statChip" role="group" aria-label="Followers">
                <span>Followers</span>
                <span className="aest-prof__boardCount">{followersCount}</span>
              </div>

              <div className="aest-prof__boardChip aest-prof__statChip" role="group" aria-label="Following">
                <span>Following</span>
                <span className="aest-prof__boardCount">{followingCount}</span>
              </div>
            </div>
          </div>
        )}

        {/* 3) Boards LAST */}
        {cfg.showBoards && (
          <div className="aest-prof__boards">
            <div className="aest-prof__sectionTitle">
              <span>Boards</span>
              {activeBoard?.name ? (
                <em className="aest-prof__muted">Active: {activeBoard.name}</em>
              ) : null}
            </div>

            <div className="aest-prof__boardRow">
              {boards.map((b) => {
                const isActive = b.id === activeBoardId;
                const count = Array.isArray(b.items) ? b.items.length : 0;

                return (
                  <button
                    key={b.id}
                    type="button"
                    className={`aest-prof__boardChip ${isActive ? "is-active" : ""}`}
                    onClick={() => onPickBoard(b.id)}
                    title={b.name}
                    aria-pressed={isActive}
                  >
                    <span className="aest-prof__boardName">{b.name}</span>
                    <span className="aest-prof__boardCount">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="aest-prof__actions">
              <button
                type="button"
                className="aest-prof__btn"
                onClick={() => handle("OPEN_OUTFIT_REGISTRY")}
              >
                Outfit Registry
              </button>

              <button
                type="button"
                className="aest-prof__btn is-primary"
                onClick={() => handle("SAVE_AVATAR", { avatar })}
              >
                Save
              </button>
            </div>
          </div>
        )}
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
        {/* space props later */}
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

  // FIX: support avatar.base (your old code never used it)
  const baseSrc = (() => {
    const baseId = avatar?.base || avatar?.slots?.base;
    if (!baseId) return null;
    const item = registryById?.[baseId];
    return item?.layerSrc || item?.thumb || (typeof baseId === "string" && /^https?:\/\//.test(baseId) ? baseId : null);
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
