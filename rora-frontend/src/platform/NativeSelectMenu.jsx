import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { Check } from 'lucide-react';
import { isNativeIOS, isNativeTrial } from './native.js';
import { isAndroidBrowser, isWebPhone } from '../webPhone/zone.js';
import { useDismissLayer } from './useDismissLayer.js';
import useModalFocus from '../main/mobile/useModalFocus.js';

/**
 * Android's WebView answers a <select> with a full-screen list dialog: the
 * Verse Library's dozen templates filled the phone (owner, 2026-10-01). In the
 * Android app a tap on a single-choice <select> opens this menu instead,
 * anchored to the control, at most half the visible height and scrolling
 * inside itself.
 *
 * The <select> stays the source of truth. The menu reads its options when it
 * opens and answers with the same input and change events a pick in the system
 * list fires, so every existing handler keeps working unchanged. Preventing
 * the tap's mousedown is what keeps the system dialog closed; the menu opens
 * on that tap's click, so nothing else in the tap lands on the menu.
 *
 * The website and iOS keep their own pickers (iOS's is a wheel at the bottom).
 */
const OPEN_WINDOW_MS = 1500;
const EDGE = 12;
const GAP = 6;

function eligibleSelect(target) {
  const select = target instanceof Element ? target.closest('select') : null;
  if (!select || select.multiple || select.size > 1 || select.disabled) return null;
  return select;
}

function readOptions(select) {
  return [...select.options]
    .filter((option) => !option.hidden)
    .map((option) => {
      const group = option.parentElement?.tagName === 'OPTGROUP' ? option.parentElement : null;
      return {
        index: option.index,
        label: option.label || option.text,
        disabled: option.disabled || Boolean(group?.disabled),
        group: group ? group.label : '',
      };
    });
}

function nameOf(select) {
  const labelledBy = (select.getAttribute('aria-labelledby') || '').split(/\s+/)
    .map((id) => (id ? document.getElementById(id)?.textContent?.trim() : '')).filter(Boolean).join(' ');
  return select.getAttribute('aria-label')
    || labelledBy
    || select.labels?.[0]?.textContent?.trim()
    || select.getAttribute('title')
    || 'Choose an option';
}

/** Under the control when there is room, over it otherwise; never wider than the screen. */
function place(rect) {
  const width = Math.min(Math.max(rect.width, 220), 360, window.innerWidth - EDGE * 2);
  let left = rect.left + width > window.innerWidth - EDGE ? rect.right - width : rect.left;
  left = Math.max(EDGE, Math.min(left, window.innerWidth - EDGE - width));
  const cap = Math.min(360, Math.round(window.innerHeight * 0.5));
  const below = window.innerHeight - rect.bottom - GAP - EDGE;
  const above = rect.top - GAP - EDGE;
  if (below >= Math.min(cap, 200) || below >= above) {
    return { side: 'below', style: { left, width, top: Math.max(EDGE, rect.bottom + GAP), maxHeight: Math.max(120, Math.min(cap, below)) } };
  }
  return { side: 'above', style: { left, width, bottom: window.innerHeight - rect.top + GAP, maxHeight: Math.max(120, Math.min(cap, above)) } };
}

function SelectMenu({ menu, onClose }) {
  const panel = useRef(null);
  const { side, style } = place(menu.rect);
  const choose = (index) => {
    const { select } = menu;
    onClose();
    if (!select.isConnected || select.selectedIndex === index) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // Open on the current choice, in view before the first paint.
  useLayoutEffect(() => {
    const list = panel.current;
    const current = list?.querySelector('[aria-selected="true"]');
    if (current) list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
  }, []);
  useDismissLayer(true, onClose);
  // Runs before the focus below, so it records the <select> as the place focus returns to.
  useModalFocus({ active: true, containerRef: panel, onEscape: onClose });
  useEffect(() => {
    panel.current?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, []);

  let group = '';
  const rows = [];
  for (const option of menu.options) {
    if (option.group && option.group !== group) {
      rows.push(<div key={`group-${option.index}`} className="rora-select-group" role="presentation">{option.group}</div>);
    }
    group = option.group;
    const selected = option.index === menu.selectedIndex;
    rows.push(
      <button key={option.index} type="button" role="option" aria-selected={selected} disabled={option.disabled}
        className={`rora-select-option${selected ? ' is-selected' : ''}`} onClick={() => choose(option.index)}>
        <span>{option.label}</span>
        {selected ? <Check size={16} aria-hidden="true" /> : null}
      </button>,
    );
  }

  return createPortal(
    <div className="rora-select-layer">
      <button type="button" className="rora-select-scrim" aria-hidden="true" tabIndex={-1} onClick={onClose} />
      <div ref={panel} role="listbox" aria-label={menu.label} className={`rora-select-menu is-${side}`} style={style}>
        {rows}
      </div>
    </div>,
    document.body,
  );
}

export default function NativeSelectMenu() {
  const [menu, setMenu] = useState(null);
  const armed = useRef(null);
  const location = useLocation();
  const android = import.meta.env.VITE_MOBILE_BUNDLED === '1' ? isNativeTrial() && !isNativeIOS() : isWebPhone() && isAndroidBrowser();
  const close = useCallback(() => setMenu(null), []);

  useEffect(() => {
    if (!android) return undefined;
    const down = (event) => {
      const select = eligibleSelect(event.target);
      if (!select) return;
      event.preventDefault();
      armed.current = { select, at: event.timeStamp };
    };
    const click = (event) => {
      const arm = armed.current;
      armed.current = null;
      const select = eligibleSelect(event.target);
      if (!select || arm?.select !== select || event.timeStamp - arm.at > OPEN_WINDOW_MS) return;
      // Focus first, so closing hands focus back to the control.
      select.focus({ preventScroll: true });
      setMenu({ select, options: readOptions(select), selectedIndex: select.selectedIndex, label: nameOf(select), rect: select.getBoundingClientRect() });
    };
    document.addEventListener('mousedown', down, true);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('mousedown', down, true);
      document.removeEventListener('click', click, true);
    };
  }, [android]);

  // A new screen takes the control away, so the menu goes with it. A resize
  // (the keyboard leaving as the <select> takes focus, a turned phone) only
  // moves the control, so the menu follows it.
  useEffect(() => { setMenu(null); }, [location.key]);
  const select = menu?.select;
  useEffect(() => {
    if (!select) return undefined;
    const follow = () => {
      if (!select.isConnected) { setMenu(null); return; }
      setMenu((open) => (open && open.select === select ? { ...open, rect: select.getBoundingClientRect() } : open));
    };
    window.addEventListener('resize', follow);
    return () => window.removeEventListener('resize', follow);
  }, [select]);

  return menu ? <SelectMenu menu={menu} onClose={close} /> : null;
}
