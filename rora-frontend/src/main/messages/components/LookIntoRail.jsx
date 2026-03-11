import { ArrowUpRight } from "lucide-react";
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

export default function LookIntoRail({
  loading,
  groupedRows,
  activeKey,
  onOpenThread,
  onEnterVerse,
  replyTargets = [],
  replyTargetSubaccountId = "",
  onChangeReplyTarget,
}) {
  const groups = Array.from(groupedRows?.entries?.() || []);
  const [openTargetKey, setOpenTargetKey] = useState("");
  const openTargetRef = useRef(null);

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
      {groups.map(([verseKey, rows]) => (
        <section key={`verse-${verseKey}`} className="main-look-group">
          {(() => {
            const label = rows?.[0]?.verseName || verseKey;
            const aesthetic = isAestheticVerse(rows?.[0]?.verseKey || label);
            return (
              <h4 className={aesthetic ? "main-aesthetic-verse-label main-look-group-title-aesthetic" : ""}>
                {aesthetic ? starredVerseLabel(label) : label}
              </h4>
            );
          })()}
          <div className="main-look-group-list">
            {(rows || []).map((row) => {
              const key = `${row.verseKey}:${row.threadId || "none"}`;
              const selected = key === activeKey;
              const canOpen = !!row.threadId && row?.capabilities?.canPreview !== false;
              const aesthetic = isAestheticVerse(row.verseKey || row.verseName);
              const participantText = (row.otherParties || [])
                .map((item) => item.displayName)
                .filter(Boolean)
                .slice(0, 2)
                .join(", ");
              const primaryParty = (row.otherParties || [])[0] || null;
              const avatar = targetAvatar(primaryParty) || row.iconUrl || "";
              const displayVerse = aesthetic ? starredVerseLabel(row.verseName || row.verseKey) : (row.verseName || row.verseKey);
              const showReplyTargets = selected && canOpen && typeof onChangeReplyTarget === "function";
              const selectedTarget = String(replyTargetSubaccountId || "")
                ? (replyTargets || []).find((target) => String(target.id) === String(replyTargetSubaccountId))
                : null;
              const targetOpen = openTargetKey === key;

              return (
                <div
                  key={`lookinto-${key}`}
                  role="button"
                  tabIndex={canOpen ? 0 : -1}
                  aria-disabled={!canOpen}
                  className={`main-thread-row main-look-into-row${selected ? " is-selected" : ""}${canOpen ? "" : " is-disabled"}`}
                  style={{ "--look-accent": row.accentColor || "#8ea0b9" }}
                  onClick={() => {
                    if (!canOpen) return;
                    onOpenThread?.(row);
                  }}
                  onKeyDown={(event) => {
                    if (!canOpen) return;
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    onOpenThread?.(row);
                  }}
                >
                  <div className="main-look-into-row-main">
                    {avatar ? (
                      <img src={avatar} alt={primaryParty?.displayName || "Participant"} className="main-look-into-row-avatar" />
                    ) : (
                      <span className="main-look-into-row-avatar is-fallback">
                        {String((primaryParty?.displayName || row.title || "U").charAt(0)).toUpperCase()}
                      </span>
                    )}
                    <div className="main-look-into-row-content">
                      <div className="main-look-into-row-topline">
                        <span className={`main-look-into-row-verse ${row.fontClass || ""}${aesthetic ? " main-aesthetic-verse-label" : ""}`}>{displayVerse}</span>
                        {row.unreadCount > 0 ? <small>{row.unreadCount}</small> : null}
                      </div>
                      <div className="main-look-into-row-title">{row.title || participantText || "Direct thread"}</div>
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
                              setOpenTargetKey((current) => (current === key ? "" : key));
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
                            {(replyTargets || []).map((target) => (
                              <button
                                key={`target-${target.id}`}
                                type="button"
                                className={String(replyTargetSubaccountId || "") === String(target.id) ? "is-active" : ""}
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  onChangeReplyTarget?.(String(target.id));
                                  setOpenTargetKey("");
                                }}
                              >
                                {targetAvatar(target) ? (
                                  <img src={targetAvatar(target)} alt={target.label || "target"} />
                                ) : (
                                  <span className="is-fallback">{String((target.label || "U").charAt(0)).toUpperCase()}</span>
                                )}
                                <span>{target.shortLabel || target.label}</span>
                              </button>
                            ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
