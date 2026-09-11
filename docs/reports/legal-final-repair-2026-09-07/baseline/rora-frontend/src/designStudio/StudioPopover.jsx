// Variant Layer — Design Studio — the popover primitive.
//
// A grouped, titled listbox. It replaces the dense segmented chip rows that used
// to narrow a preview's declared envelope down to whatever happened to fit: a
// popover has room for every declared frame and every declared state, so the
// navigation can be an exact projection of registry authority instead of a
// hand-picked subset.
//
// The panel is UNMOUNTED when closed, so a closed popover never holds a
// focusable descendant. Escape closes the popover and stops there — it never
// reaches the Studio's own Escape handler and closes the whole overlay.

import { useCallback, useEffect, useId, useRef, useState } from "react";

export function PopoverOption({ selected, children, meta, disabled, onSelect }) {
  return (
    <button
      type="button"
      className="dsx-opt"
      role="option"
      aria-selected={!!selected}
      disabled={disabled}
      data-popover-option
      onClick={onSelect}
    >
      <span className="tick" aria-hidden="true">{selected ? "●" : ""}</span>
      <span className="lb">{children}</span>
      {meta && <span className="sub">{meta}</span>}
    </button>
  );
}

export function PopoverGroup({ title, children }) {
  return (
    <>
      <div className="dsx-popgrp" role="presentation">{title}</div>
      {children}
    </>
  );
}

export function StudioPopover({
  label,
  value,
  hint,
  title,
  align = "left",
  triggerClassName = "dsx-tool",
  renderTrigger = null,
  children,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    // Focus the selected option so a keyboard user lands where they already are
    // rather than at the top of a twenty-item list.
    const panel = panelRef.current;
    const target = panel?.querySelector('[data-popover-option][aria-selected="true"]')
      || panel?.querySelector("[data-popover-option]:not([disabled])");
    target?.focus();
    return undefined;
  }, [open]);

  // A NATIVE listener on the panel, not a React handler. The Studio's own
  // Escape handler is a native listener on `.dsx`, and React dispatches its
  // synthetic events from the React root — which is an ancestor of `.dsx`. A
  // React `stopPropagation` therefore runs too late to stop it, and Escape
  // inside a frame popover closed the whole Studio. Attaching natively on the
  // panel puts this handler first in the bubble path, where it can actually
  // stop the key from ever reaching the plate.
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key === "Tab") {
        // A popover is a transient layer, not a stop on the plate's tab ring.
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp"
        && event.key !== "Home" && event.key !== "End") return;
      const options = [...panel.querySelectorAll("[data-popover-option]:not([disabled])")];
      if (options.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      const index = options.indexOf(document.activeElement);
      const next = event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : event.key === "ArrowDown"
            ? Math.min(options.length - 1, index + 1)
            : Math.max(0, index - 1);
      options[next]?.focus();
    };
    panel.addEventListener("keydown", onKeyDown);
    return () => panel.removeEventListener("keydown", onKeyDown);
  }, [open, close]);

  return (
    <span className="dsx-popwrap" ref={wrapRef}>
      {renderTrigger ? renderTrigger({
        open,
        toggle: () => setOpen((value_) => !value_),
        ref: triggerRef,
        panelId,
      }) : (
        <button
          type="button"
          className={triggerClassName}
          ref={triggerRef}
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((value_) => !value_)}
        >
          {label && <span className="lb">{label}</span>}
          <span className="cv">{value}</span>
          {hint && <span className="lb hint">{hint}</span>}
          <span className="ch" aria-hidden="true">&#9662;</span>
        </button>
      )}
      {open && (
        <div
          className={`dsx-pop${align === "right" ? " right" : ""}`}
          id={panelId}
          role="listbox"
          aria-label={title || label}
          ref={panelRef}
          onClick={(event) => {
            if (event.target.closest("[data-popover-option]")) close();
          }}
        >
          {children}
        </div>
      )}
    </span>
  );
}
