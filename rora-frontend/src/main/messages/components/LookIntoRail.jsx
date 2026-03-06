import { ArrowUpRight, Loader2 } from "lucide-react";
import { formatShortDate } from "../../utils/verseVisuals.js";

export default function LookIntoRail({
  loading,
  groupedRows,
  activeKey,
  onOpenThread,
  onEnterVerse,
}) {
  const groups = Array.from(groupedRows?.entries?.() || []);

  if (loading) {
    return (
      <div className="main-empty-state">
        <Loader2 size={14} className="spin" />
        <p>Loading summaries...</p>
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
          <h4>{rows?.[0]?.verseName || verseKey}</h4>
          <div className="main-look-group-list">
            {(rows || []).map((row) => {
              const key = `${row.verseKey}:${row.threadId || "none"}`;
              const selected = key === activeKey;
              const canOpen = !!row.threadId && row?.capabilities?.canPreview !== false;
              const participantText = (row.otherParties || [])
                .map((item) => item.displayName)
                .filter(Boolean)
                .slice(0, 2)
                .join(", ");

              return (
                <button
                  key={`lookinto-${key}`}
                  type="button"
                  className={`main-thread-row main-look-into-row${selected ? " is-selected" : ""}`}
                  style={{ "--look-accent": row.accentColor || "#8ea0b9" }}
                  onClick={() => onOpenThread?.(row)}
                  disabled={!canOpen}
                >
                  <div className="main-look-into-row-topline">
                    <span className={`main-look-into-row-verse ${row.fontClass || ""}`}>{row.verseName || row.verseKey}</span>
                    {row.unreadCount > 0 ? <small>{row.unreadCount}</small> : null}
                  </div>
                  <div className="main-look-into-row-title">{row.title || participantText || "Direct thread"}</div>
                  <p>{row.lastMessagePreview || "No messages yet"}</p>
                  <div className="main-look-into-row-foot">
                    <time>{formatShortDate(row.lastMessageAt)}</time>
                    {row.capabilities?.canEnterVerse !== false ? (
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
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
