import { ArrowUpRight, BookOpen, GalleryHorizontal, Hash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatShortDate } from "../../utils/verseVisuals.js";
import LoadingState from "../../../components/LoadingState.jsx";

function isAestheticVerse(value) {
  const text = String(value || "").toLowerCase();
  return text.includes("aesthetic");
}

function starredVerseLabel(value) {
  const clean = String(value || "").replace(/✨/g, "").trim();
  if (!clean) return "Aesthetic Verse";
  return `✨ ${clean} ✨`;
}

function targetAvatar(target) {
  return target?.pfp || target?.profilePicture || target?.avatar || "";
}

function isNativeCommunicationRow(row) {
  return row?.surfaceKind === "channel" || row?.surfaceKind === "work_discussion";
}

function NativeTargetIcon({ row }) {
  if (row?.surfaceKind === "channel") return <Hash size={17} aria-hidden="true" />;
  if (row?.recipeKey === "reader") return <BookOpen size={17} aria-hidden="true" />;
  return <GalleryHorizontal size={17} aria-hidden="true" />;
}

// Pull the matching row's unread count for a given subaccount target inside
// a verse group — used to badge each entry in the per-verse target dropdown so
// the user sees how many new messages each person has sent since last open.
function unreadCountForTarget(rows = [], targetId) {
  const id = String(targetId || "").trim();
  if (!id) return 0;
  for (const row of rows) {
    const parties = row?.otherParties || [];
    const matches = parties.some((party) => {
      const partyId = String(
        party?.subaccountId ?? party?.subAccountId ?? party?.id ?? ""
      ).trim();
      return partyId === id;
    });
    if (matches) return Number(row?.unreadCount || 0);
  }
  return 0;
}

export default function LookIntoRail({
  loading,
  groupedRows,
  activeKey,
  activeThread = null,
  onOpenThread,
  onOpenForTarget,
  onEnterVerse,
  replyTargets = [],
  activeSelectedTarget = null,
  replyTargetSubaccountId = "",
  onChangeReplyTarget,
}) {
  const groups = Array.from(groupedRows?.entries?.() || []);
  const [openTargetKey, setOpenTargetKey] = useState("");
  const openTargetRef = useRef(null);

  const buildGroupDisplayRow = (groupKey, rows = []) => {
    const orderedRows = [...rows].sort((left, right) => {
      const leftUnread = Number(left?.unreadCount || 0);
      const rightUnread = Number(right?.unreadCount || 0);
      if (leftUnread !== rightUnread) return rightUnread - leftUnread;
      const leftTime = left?.lastMessageAt ? new Date(left.lastMessageAt).getTime() : 0;
      const rightTime = right?.lastMessageAt ? new Date(right.lastMessageAt).getTime() : 0;
      return rightTime - leftTime;
    });
    const representative = orderedRows.find((row) => row?.threadId && row?.capabilities?.canPreview !== false) || orderedRows[0] || null;
    if (!representative) return null;

    const partyMap = new Map();
    for (const row of orderedRows) {
      for (const party of row?.otherParties || []) {
        const key = String(
          party?.subaccountId
          ?? party?.subAccountId
          ?? party?.id
          ?? party?.username
          ?? party?.displayName
          ?? ""
        ).trim();
        if (!key || partyMap.has(key)) continue;
        partyMap.set(key, party);
      }
    }

    return {
      ...representative,
      // Phase 5: keep the representative's real `verseKey` (versetype, the API
      // param) and carry the per-instance `instanceKey` (the group key) so two
      // self-verses sharing `aesthetic_club` stay distinct in the rail.
      instanceKey: groupKey || representative.instanceKey || representative.verseKey,
      otherParties: [...partyMap.values()],
      unreadCount: orderedRows.reduce((sum, row) => sum + Number(row?.unreadCount || 0), 0),
      title: representative.title || [...partyMap.values()].map((party) => party?.displayName).filter(Boolean).slice(0, 2).join(", ") || "Direct thread",
      railOpenRow: representative,
    };
  };

  useEffect(() => {
    if (!openTargetKey) return undefined;
    const onPointerDown = (event) => {
      if (openTargetRef.current?.contains(event.target)) return;
      setOpenTargetKey("");
    };
    const onEscape = (event) => {
      if (event.key !== "Escape") return;
      setOpenTargetKey("");
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [openTargetKey]);

  if (loading) {
    return (
      <div className="main-empty-state">
        <LoadingState />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="main-empty-state">
        <p>No joined verse summaries.</p>
      </div>
    );
  }

  return (
    <div className="main-look-into-list is-left-rail">
      {groups.map(([groupKey, rows]) => (
        <section key={`verse-${groupKey}`} className="main-look-group">
          {(() => {
            const label = rows?.[0]?.verseName || groupKey;
            const aesthetic = isAestheticVerse(rows?.[0]?.verseKey || label);
            return (
              <h4 className={aesthetic ? "main-aesthetic-verse-label main-look-group-title-aesthetic" : ""}>
                {aesthetic ? starredVerseLabel(label) : label}
              </h4>
            );
          })()}
          <div className="main-look-group-list">
            {(() => {
              const nativeRows = (rows || []).filter(isNativeCommunicationRow);
              if (nativeRows.length > 0) {
                return nativeRows.map((row) => {
                  const rowInstanceKey = row.instanceKey || row.verseKey;
                  const rowKey = `${rowInstanceKey}:${row.threadId || ""}`;
                  const selected = String(activeKey || "") === rowKey;
                  const canOpen = !!row.threadId && row?.capabilities?.canPreview !== false;
                  const mediumLabel = row.surfaceKind === "channel"
                    ? "Channel"
                    : (row.recipeKey === "reader" ? "Reader discussion" : "Showcase discussion");
                  const contextLabel = row.surfaceKind === "channel"
                    ? [row.roomName, row.subtitle].filter(Boolean).join(" · ")
                    : (row.subtitle || row.native?.topic || row.native?.medium || "Work discussion");

                  return (
                    <div
                      key={`lookinto-native-${rowKey}`}
                      role="button"
                      tabIndex={canOpen ? 0 : -1}
                      aria-disabled={!canOpen}
                      aria-current={selected ? "page" : undefined}
                      className={`main-thread-row main-look-into-row is-native-target is-${row.surfaceKind}${selected ? " is-selected" : ""}${canOpen ? "" : " is-disabled"}`}
                      style={{ "--look-accent": row.accentColor || "#8ea0b9" }}
                      onClick={() => canOpen && onOpenThread?.(row)}
                      onKeyDown={(event) => {
                        if (!canOpen || (event.key !== "Enter" && event.key !== " ")) return;
                        event.preventDefault();
                        onOpenThread?.(row);
                      }}
                    >
                      <div className="main-look-into-native-icon">
                        <NativeTargetIcon row={row} />
                      </div>
                      <div className="main-look-into-row-content">
                        <div className="main-look-into-row-topline">
                          <span className="main-look-into-native-kind">{mediumLabel}</span>
                          {row.unreadCount > 0 ? (
                            <span className="main-look-into-target-unread" aria-label={`${row.unreadCount} unread`}>
                              {row.unreadCount > 99 ? "99+" : row.unreadCount}
                            </span>
                          ) : null}
                        </div>
                        <div className="main-look-into-row-title">
                          {row.surfaceKind === "channel" ? "# " : ""}{row.title || mediumLabel}
                        </div>
                        {contextLabel ? <p className="main-look-into-native-context">{contextLabel}</p> : null}
                        <p>{row.lastMessagePreview || "No recent replies"}</p>
                        <div className="main-look-into-row-foot">
                          <time>{formatShortDate(row.lastMessageAt)}</time>
                          {row.capabilities?.canEnterVerse !== false ? (
                            <span
                              role="button"
                              tabIndex={0}
                              className="main-look-into-enter"
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                onEnterVerse?.(row);
                              }}
                              onKeyDown={(event) => {
                                if (event.key !== "Enter" && event.key !== " ") return;
                                event.preventDefault();
                                event.stopPropagation();
                                onEnterVerse?.(row);
                              }}
                            >
                              Open <ArrowUpRight size={12} />
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                });
              }

              const row = buildGroupDisplayRow(groupKey, rows);
              if (!row) return null;
              // Phase 5: select / open by the per-instance key so two self-verses
              // sharing `aesthetic_club` are addressed independently.
              const rowInstanceKey = row.instanceKey || row.verseKey;
              const selected = String(activeKey || "").startsWith(`${rowInstanceKey}:`);
              const canOpen = !!row.threadId && row?.capabilities?.canPreview !== false;
              const aesthetic = isAestheticVerse(row.verseKey || row.verseName);
              const participantText = (row.otherParties || [])
                .map((item) => item.displayName)
                .filter(Boolean)
                .slice(0, 2)
                .join(", ");
              const primaryParty = (row.otherParties || [])[0] || null;
              const activeThreadParty = selected && String(activeThread?.instanceKey || activeThread?.verseKey || "").trim().toLowerCase() === String(rowInstanceKey || "").trim().toLowerCase()
                ? (activeThread?.otherParties || [])[0] || null
                : null;
              const displayVerse = aesthetic ? starredVerseLabel(row.verseName || row.verseKey) : (row.verseName || row.verseKey);
              const showReplyTargets = selected && canOpen && typeof onChangeReplyTarget === "function";
              const selectedTarget = String(replyTargetSubaccountId || "")
                ? (replyTargets || []).find((target) => String(target.id) === String(replyTargetSubaccountId))
                : null;
              const displayTarget = selected
                ? (activeThreadParty || activeSelectedTarget || selectedTarget || replyTargets?.[0] || primaryParty)
                : primaryParty;
              const avatar = targetAvatar(displayTarget) || row.iconUrl || "";
              const rowDisplayName = displayTarget?.shortLabel || displayTarget?.displayName || displayTarget?.name || displayTarget?.username || row.title || participantText || "Direct thread";
              const targetOpen = openTargetKey === rowInstanceKey;

              return (
                <div
                  key={`lookinto-${rowInstanceKey}`}
                  role="button"
                  tabIndex={canOpen ? 0 : -1}
                  aria-disabled={!canOpen}
                  className={`main-thread-row main-look-into-row${selected ? " is-selected" : ""}${canOpen ? "" : " is-disabled"}`}
                  style={{ "--look-accent": row.accentColor || "#8ea0b9" }}
                  onClick={() => {
                    if (!canOpen) return;
                    onOpenThread?.(row.railOpenRow || row);
                  }}
                  onKeyDown={(event) => {
                    if (!canOpen) return;
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    onOpenThread?.(row.railOpenRow || row);
                  }}
                >
                  <div className="main-look-into-row-main">
                    {avatar ? (
                      <img src={avatar} alt={rowDisplayName || "Participant"} className="main-look-into-row-avatar" />
                    ) : (
                      <span className="main-look-into-row-avatar is-fallback">
                        {String((rowDisplayName || "U").charAt(0)).toUpperCase()}
                      </span>
                    )}
                    <div className="main-look-into-row-content">
                      <div className="main-look-into-row-topline">
                        <span className={`main-look-into-row-verse ${row.fontClass || ""}${aesthetic ? " main-aesthetic-verse-label" : ""}`}>{displayVerse}</span>
                        {row.unreadCount > 0 ? <small>{row.unreadCount}</small> : null}
                      </div>
                      <div className="main-look-into-row-title">{rowDisplayName}</div>
                      <p>{row.lastMessagePreview || "No messages yet"}</p>
                      <div className="main-look-into-row-foot">
                        <time>{formatShortDate(row.lastMessageAt)}</time>
                        {row.capabilities?.comingSoon ? (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              onEnterVerse?.(row);
                            }}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter" && event.key !== " ") return;
                              event.preventDefault();
                              event.stopPropagation();
                              onEnterVerse?.(row);
                            }}
                            className="main-look-into-enter"
                          >
                            Coming soon
                          </span>
                        ) : row.capabilities?.canEnterVerse !== false ? (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              onEnterVerse?.(row);
                            }}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter" && event.key !== " ") return;
                              event.preventDefault();
                              event.stopPropagation();
                              onEnterVerse?.(row);
                            }}
                            className="main-look-into-enter"
                          >
                            Open <ArrowUpRight size={12} />
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {showReplyTargets ? (
                    <div
                      className="main-look-into-target-strip"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <span>Reply target</span>
                      <div className="main-look-into-target-field">
                        <div
                          ref={targetOpen ? openTargetRef : null}
                          className={`main-look-into-target-dropdown${targetOpen ? " is-open" : ""}`}
                        >
                          <button
                            type="button"
                            className="main-look-into-target-toggle"
                            aria-haspopup="listbox"
                            aria-expanded={targetOpen}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              setOpenTargetKey((current) => (current === rowInstanceKey ? "" : rowInstanceKey));
                            }}
                          >
                            <span>{selectedTarget?.shortLabel || "Everyone"}</span>
                            <span aria-hidden>▾</span>
                          </button>
                          <div className="main-look-into-target-menu-wrap">
                            <div className="main-look-into-target-menu" role="listbox">
                              <button
                                type="button"
                                className={!replyTargetSubaccountId ? "is-active" : ""}
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  onChangeReplyTarget?.("");
                                  setOpenTargetKey("");
                                }}
                              >
                                <span>Everyone</span>
                              </button>
                              {(replyTargets || []).map((target) => {
                                const targetUnread = unreadCountForTarget(rows, target.id);
                                return (
                                  <button
                                    key={`target-${target.id}`}
                                    type="button"
                                    className={String(replyTargetSubaccountId || "") === String(target.id) ? "is-active" : ""}
                                    onClick={(event) => {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      setOpenTargetKey("");
                                      // Open the actual DM thread for this person inside the verse
                                      // rather than just switching reply-target filter — clicking a
                                      // name should jump straight into that conversation.
                                      if (typeof onOpenForTarget === "function") {
                                        onOpenForTarget(row.instanceKey || row.verseKey, String(target.id));
                                      } else {
                                        onChangeReplyTarget?.(String(target.id));
                                      }
                                    }}
                                  >
                                    {targetAvatar(target) ? (
                                      <img src={targetAvatar(target)} alt={target.label || "target"} />
                                    ) : (
                                      <span className="is-fallback">{String((target.label || "U").charAt(0)).toUpperCase()}</span>
                                    )}
                                    <span>{target.shortLabel || target.label}</span>
                                    {targetUnread > 0 ? (
                                      <span className="main-look-into-target-unread" aria-label={`${targetUnread} unread`}>
                                        {targetUnread > 9 ? "9+" : targetUnread}
                                      </span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })()}
          </div>
        </section>
      ))}
    </div>
  );
}
