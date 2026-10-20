import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import { ArrowUpRight, BookOpen, GalleryHorizontal, Hash } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { formatShortDate } from "../../utils/verseVisuals.js";
import LoadingState from "../../../components/LoadingState.jsx";
import useMessageListPosition from "../hooks/useMessageListPosition.js";
import { isAestheticLookIntoVerse, lookIntoVerseFontClass } from "../lib/messageNormalize.js";
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';

function starredVerseLabel(value) {
  const clean = String(value || "").replace(/✨/g, "").trim();
  return !clean || /^aesthetics?(?: verse)?$/i.test(clean) ? "Aesthetic Verse" : clean;
}

function isNativeRow(row) {
  return row?.surfaceKind === "channel" || row?.surfaceKind === "work_discussion";
}

function instanceKey(row, fallback = "") {
  return String(row?.instanceKey || row?.verseKey || fallback).trim().toLowerCase();
}

function targetAvatar(target) {
  return target?.pfp || target?.profilePicture || target?.avatar || "";
}

function TargetIcon({ row }) {
  if (row?.surfaceKind === "channel") return <Hash size={18} aria-hidden="true" />;
  if (row?.recipeKey === "reader") return <BookOpen size={18} aria-hidden="true" />;
  return <GalleryHorizontal size={18} aria-hidden="true" />;
}

function sortedRows(rows = []) {
  return [...rows].sort((left, right) => {
    const unreadDelta = Number(right?.unreadCount || 0) - Number(left?.unreadCount || 0);
    if (unreadDelta) return unreadDelta;
    return new Date(right?.lastMessageAt || 0).getTime() - new Date(left?.lastMessageAt || 0).getTime();
  });
}

function uniqueParties(rows = []) {
  const parties = new Map();
  for (const row of rows) {
    for (const party of row?.otherParties || []) {
      const id = String(party?.subaccountId ?? party?.subAccountId ?? party?.id ?? "").trim();
      if (id && !parties.has(id)) parties.set(id, { ...party, id });
    }
  }
  return [...parties.values()];
}

function nativeTargetLabel(row) {
  if (row?.surfaceKind === "channel") return `# ${row?.title || "Channel"}`;
  return row?.title || "Work discussion";
}

export default function LookIntoRail({
  accountId,
  visible = true,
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
  requireTargetSelection = false,
}) {
  const groups = useMemo(() => Array.from(groupedRows?.entries?.() || []), [groupedRows]);
  const listPosition = useMessageListPosition({ accountId, tab: 'lookInto', ready: !loading, visible });
  const [openTargetKey, setOpenTargetKey] = useState("");
  const [renderedTargetKey, setRenderedTargetKey] = useState("");
  const pickerRowRef = useRef(null);
  const desiredTargetKey = useRef("");
  const menuId = useId();
  const targetOpenFrameRef = useRef(0);
  const targetCloseTimerRef = useRef(0);

  const clearTargetMotion = useCallback(() => {
    if (targetOpenFrameRef.current) {
      window.cancelAnimationFrame(targetOpenFrameRef.current);
      targetOpenFrameRef.current = 0;
    }
    if (targetCloseTimerRef.current) {
      window.clearTimeout(targetCloseTimerRef.current);
      targetCloseTimerRef.current = 0;
    }
  }, []);

  const closeTargetPicker = useCallback((key) => {
    desiredTargetKey.current = "";
    if (targetOpenFrameRef.current) {
      window.cancelAnimationFrame(targetOpenFrameRef.current);
      targetOpenFrameRef.current = 0;
    }
    setOpenTargetKey("");
    if (targetCloseTimerRef.current) window.clearTimeout(targetCloseTimerRef.current);
    targetCloseTimerRef.current = window.setTimeout(() => {
      setRenderedTargetKey((current) => current === key ? "" : current);
      targetCloseTimerRef.current = 0;
    }, 300);
  }, []);

  const openTargetPicker = useCallback((key) => {
    clearTargetMotion();
    desiredTargetKey.current = key;
    setOpenTargetKey("");
    setRenderedTargetKey(key);
    // Mount collapsed first, then expand on the next painted frame. Mounting
    // directly in the open state skips the CSS transition entirely.
    targetOpenFrameRef.current = window.requestAnimationFrame(() => {
      targetOpenFrameRef.current = window.requestAnimationFrame(() => {
        setOpenTargetKey(key);
        targetOpenFrameRef.current = 0;
      });
    });
  }, [clearTargetMotion]);

  const toggleTargetPicker = useCallback((key) => {
    if (desiredTargetKey.current === key) {
      closeTargetPicker(key);
      return;
    }
    openTargetPicker(key);
  }, [closeTargetPicker, openTargetPicker]);

  useEffect(() => () => clearTargetMotion(), [clearTargetMotion]);

  useEffect(() => {
    if (!renderedTargetKey) return undefined;
    const dismiss = (event) => {
      // The row is also a toggle. Closing on its pointerdown would make the
      // following click reopen the picker, including before its opening frame.
      if (pickerRowRef.current?.contains(event.target) || !desiredTargetKey.current) return;
      closeTargetPicker(desiredTargetKey.current);
    };
    const escape = (event) => {
      if (event.key !== "Escape" || !desiredTargetKey.current) return;
      if (pickerRowRef.current?.contains(document.activeElement)) pickerRowRef.current.focus();
      closeTargetPicker(desiredTargetKey.current);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [closeTargetPicker, renderedTargetKey]);

  if (loading) return <div className="main-empty-state"><LoadingState /></div>;
  if (groups.length === 0) return <div className="main-empty-state"><p>No joined verse conversations yet.</p></div>;

  return (
    <div className="main-look-into-list is-left-rail" {...listPosition}>
      {groups.map(([groupKey, sourceRows]) => {
        const rows = sortedRows(sourceRows);
        const representative = rows.find((row) => row?.threadId && row?.capabilities?.canPreview !== false) || rows[0];
        if (!representative) return null;

        const groupInstanceKey = instanceKey(representative, groupKey);
        const selected = String(activeKey || "").toLowerCase().startsWith(`${groupInstanceKey}:`);
        const native = rows.some(isNativeRow);
        const activeMatchesGroup = selected && instanceKey(activeThread) === groupInstanceKey;
        const displayRow = activeMatchesGroup ? activeThread : representative;
        const canOpen = !!displayRow?.threadId && displayRow?.capabilities?.canPreview !== false;
        const aesthetic = isAestheticLookIntoVerse(representative);
        const verseFontClass = lookIntoVerseFontClass(representative);
        const nativeFontStyle = representative.nativeFontFamily
          ? { fontFamily: representative.nativeFontFamily }
          : undefined;
        const verseLabel = aesthetic
          ? starredVerseLabel(representative.verseName || representative.verseKey)
          : (representative.verseName || representative.verseKey || "Verse");
        const parties = uniqueParties(rows);
        const nativeTargets = native ? rows.filter(isNativeRow).map((row) => ({
          id: String(row.threadId),
          label: nativeTargetLabel(row),
          shortLabel: nativeTargetLabel(row),
          row,
          unreadCount: Number(row.unreadCount || 0),
        })) : [];
        const dmTargets = activeMatchesGroup && replyTargets.length ? replyTargets : parties;
        const targets = native ? nativeTargets : dmTargets;
        const selectedDmTarget = activeMatchesGroup && String(replyTargetSubaccountId || "")
          ? dmTargets.find((target) => String(target.id) === String(replyTargetSubaccountId))
          : null;
        // Selection belongs to one canonical Verse/thread, never every rail row.
        const displayParty = (activeMatchesGroup ? activeSelectedTarget : null) || selectedDmTarget || displayRow?.otherParties?.[0] || parties[0] || null;
        const displayTitle = native
          ? nativeTargetLabel(displayRow)
          : (displayParty?.shortLabel || displayParty?.displayName || displayParty?.username || displayRow?.title || "Direct thread");
        const avatar = native ? "" : (targetAvatar(displayParty) || displayRow?.iconUrl || "");
        const unreadCount = rows.reduce((sum, row) => sum + Number(row?.unreadCount || 0), 0);
        const dropdownOpen = openTargetKey === groupInstanceKey;
        const selectedNativeId = native ? String(displayRow?.threadId || "") : "";
        const targetLabel = native
          ? (targets.find((target) => target.id === selectedNativeId)?.shortLabel || displayTitle)
          : (selectedDmTarget?.shortLabel || selectedDmTarget?.displayName || "Everyone");
        const openRow = () => {
          if (!canOpen) return;
          if (requireTargetSelection) {
            if (targets.length === 0) return;
            toggleTargetPicker(groupInstanceKey);
            return;
          }
          onOpenThread?.(displayRow);
        };

        return (
          <section key={`verse-${groupInstanceKey}`} className="main-look-group" data-message-list-id={groupInstanceKey}>
            <NativeVerseTitle as="h4" packet={verseDisplayPacket(representative)}
              className={`${verseFontClass}${aesthetic ? " main-look-group-title-aesthetic" : ""}`.trim()}
              style={nativeFontStyle}
            >{verseLabel}</NativeVerseTitle>
            <div className="main-look-group-list">
              <div
                ref={renderedTargetKey === groupInstanceKey ? pickerRowRef : null}
                role="button"
                tabIndex={canOpen && (!requireTargetSelection || targets.length > 0) ? 0 : -1}
                aria-disabled={!canOpen}
                aria-expanded={dropdownOpen}
                aria-controls={`${menuId}-${groupInstanceKey}`}
                className={`main-thread-row main-look-into-row is-grouped-medium${native ? " is-native-group" : ""}${selected ? " is-selected" : ""}${canOpen ? "" : " is-disabled"}`}
                style={{ "--look-accent": representative.accentColor || "#8ea0b9" }}
                onClick={openRow}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  openRow();
                }}
              >
                <div className="main-look-into-row-main">
                  {native ? (
                    <span className="main-look-into-row-avatar is-fallback"><TargetIcon row={displayRow} /></span>
                  ) : avatar ? (
                    <ProtectedImage src={avatar} alt="" className="main-look-into-row-avatar" />
                  ) : (
                    <span className="main-look-into-row-avatar is-fallback">{displayTitle.charAt(0).toUpperCase()}</span>
                  )}
                  <div className="main-look-into-row-content">
                    <div className="main-look-into-row-topline">
                      <NativeVerseTitle packet={verseDisplayPacket(representative)}
                        className={`main-look-into-row-verse ${verseFontClass}`.trim()}
                        style={nativeFontStyle}
                      >{verseLabel}</NativeVerseTitle>
                      {unreadCount > 0 ? <small>{unreadCount > 99 ? "99+" : unreadCount}</small> : null}
                    </div>
                    <div className="main-look-into-row-title">{displayTitle}</div>
                    <p>{displayRow?.lastMessagePreview || (native ? "No recent replies" : "No messages yet")}</p>
                    <div className="main-look-into-row-foot">
                      <time>{formatShortDate(displayRow?.lastMessageAt)}</time>
                      {displayRow?.capabilities?.canEnterVerse !== false ? (
                        <span
                          role="button"
                          tabIndex={0}
                          className="main-look-into-enter"
                          onClick={(event) => { event.stopPropagation(); onEnterVerse?.(displayRow); }}
                          onKeyDown={(event) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            event.stopPropagation();
                            onEnterVerse?.(displayRow);
                          }}
                        >Open <ArrowUpRight size={12} /></span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {(selected || renderedTargetKey === groupInstanceKey || dropdownOpen) && targets.length > 0 ? (
                  <div className={`main-look-into-target-strip-shell${selected || dropdownOpen ? " is-open" : ""}`} inert={!selected && !dropdownOpen} aria-hidden={!selected && !dropdownOpen}>
                    <div className="main-look-into-target-strip" onClick={(event) => event.stopPropagation()}>
                      <span>{native ? (displayRow?.surfaceKind === "channel" ? "Channel" : "Discussion") : "Reply target"}</span>
                      <div className="main-look-into-target-field">
                        <div className={`main-look-into-target-dropdown${dropdownOpen ? " is-open" : ""}`}>
                        <button
                          type="button"
                          className="main-look-into-target-toggle"
                          aria-haspopup="listbox"
                          aria-expanded={dropdownOpen}
                          aria-controls={`${menuId}-${groupInstanceKey}`}
                          onClick={() => toggleTargetPicker(groupInstanceKey)}
                        >
                          <span>{targetLabel}</span><span aria-hidden>▾</span>
                        </button>
                        <div className="main-look-into-target-menu-wrap" inert={!dropdownOpen} aria-hidden={!dropdownOpen}>
                          <div id={`${menuId}-${groupInstanceKey}`} className="main-look-into-target-menu" role="listbox" aria-label={`${verseLabel} discussions and reply targets`}>
                            {!native ? (
                              <button
                                type="button"
                                role="option"
                                aria-selected={!selectedDmTarget}
                                className={!selectedDmTarget ? "is-active" : ""}
                                onClick={() => {
                                  closeTargetPicker(groupInstanceKey);
                                  onOpenThread?.(displayRow, { preferredReplyTargetId: "" });
                                }}
                              >
                                <span>Everyone</span>
                              </button>
                            ) : null}
                            {targets.map((target) => {
                              const targetId = String(target.id || target.subaccountId || "");
                              const targetIsActive = native ? targetId === selectedNativeId : targetId === String(selectedDmTarget?.id || "");
                              return (
                                <button
                                  key={`target-${groupInstanceKey}-${targetId}`}
                                  type="button"
                                  role="option"
                                  aria-selected={targetIsActive}
                                  className={targetIsActive ? "is-active" : ""}
                                  onClick={() => {
                                    closeTargetPicker(groupInstanceKey);
                                    if (native) onOpenThread?.(target.row);
                                    else if (onOpenForTarget) onOpenForTarget(groupInstanceKey, targetId);
                                    else onChangeReplyTarget?.(targetId);
                                  }}
                                >
                                  {!native && targetAvatar(target) ? <ProtectedImage src={targetAvatar(target)} alt="" /> : null}
                                  <span>{target.shortLabel || target.label || target.displayName || target.username || "Target"}</span>
                                  {Number(target.unreadCount || 0) > 0 ? <span className="main-look-into-target-unread">{target.unreadCount}</span> : null}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
