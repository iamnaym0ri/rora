// Read-only visual-structure inspection for the Command Panel polish pass.
//
// This is the §3.0 instrument for docs/parking2.md. It opens a READ ONLY
// database transaction to pick live samples, then drives the DEPLOYED frontend
// and measures what is actually rendered. It changes nothing, in the database
// or in the product.
//
// It differs from auditPanelLayoutPass.mjs, which only recorded text under
// 12 px and horizontal overflow. This one records, per section:
//
//   1. every rendered type size, with a title/body classification and the
//      hierarchy inversions that fall out of it;
//   2. every block container's edges, so a missing boundary can be counted
//      rather than described;
//   3. every interactive element, resolved against the real stylesheet rules
//      for :hover / :focus / :active / :disabled, so "no hover state" is an
//      exact claim and not an impression;
//   4. every empty / non-populated state with its wording and its tone;
//   5. every scrollable region including nested ones;
//   6. multi-column containers and label/value separation, for the §1.5 grid.
//
// Hover and focus are resolved from the CSSOM rather than by simulating a
// pointer on every candidate. Simulating would be thousands of round trips and
// would still only prove the elements it happened to touch; matching the real
// rules proves the whole set. A live pointer spot-check verifies the method.

import "dotenv/config";
import pg from "pg";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const EVIDENCE_ROOT = resolve(__dirname, "../../docs/reports/panel-visual-polish-evidence");

function optionValue(name) {
  return String(process.argv.find((value) => value.startsWith(`--${name}=`))?.split("=")[1] || "").trim();
}

const PHASE = (optionValue("phase") || "survey").toLowerCase();
if (!/^[a-z0-9_-]+$/.test(PHASE)) throw new Error("--phase must be [a-z0-9_-]");
const RECIPE_FILTER = optionValue("recipe").toLowerCase();
const RELATION_FILTER = optionValue("relation").toLowerCase();
const VIEWPORT_FILTER = optionValue("viewport").toLowerCase();
const SECTION_FILTER = optionValue("section").toLowerCase();
const SHOTS = !process.argv.includes("--no-screenshots");

const VIEWPORTS = Object.freeze([
  Object.freeze({ key: "desktop", width: 1440, height: 900 }),
  Object.freeze({ key: "tablet", width: 1024, height: 768 }),
  Object.freeze({ key: "phone", width: 390, height: 844 }),
]);
const ACTIVE_VIEWPORTS = VIEWPORT_FILTER
  ? VIEWPORTS.filter((viewport) => viewport.key === VIEWPORT_FILTER)
  : VIEWPORTS;
if (!ACTIVE_VIEWPORTS.length) throw new Error("--viewport must be desktop, tablet, or phone");

const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

function commandPanelCapabilities(payload) {
  return payload?.manifest?.runtime?.commandPanel?.capabilities
    || payload?.runtime?.commandPanel?.capabilities
    || {};
}

function relationFor(row, actorUserId) {
  if (Number(row.owner_user_id) === Number(actorUserId)) return "owner";
  if (String(row.membership_status || "").toLowerCase() === "active") return "member";
  return "visitor";
}

async function login(page, baseUrl) {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByLabel(/Email or Username/i).fill(process.env.AUTH_ACCOUNT_USERNAME);
  await page.getByLabel(/^Password$/i).fill(process.env.AUTH_ACCOUNT_PASSWORD);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 }),
    page.getByRole("button", { name: /^Log in$/i }).click(),
  ]);
}

// ---------------------------------------------------------------------------
// The in-page measurement. Everything below runs inside the browser.
// ---------------------------------------------------------------------------

/* c8 ignore start -- executed in the page context, not in node */
function measureSection() {
  const root = document.querySelector('[data-role="command-panel-section-content"]');
  if (!root) return { error: "no-section-content" };

  const isVisible = (node) => {
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const describe = (node) => {
    const parts = [node.tagName.toLowerCase()];
    const role = node.getAttribute("data-role");
    if (role) parts.push(`[data-role="${role}"]`);
    const className = typeof node.className === "string" ? node.className.trim() : "";
    if (className) parts.push(`.${className.split(/\s+/).slice(0, 3).join(".")}`);
    return parts.join("");
  };

  const textOf = (node) => String(node.textContent || "").trim().replace(/\s+/g, " ");
  const ownText = (node) => [...node.childNodes]
    .filter((child) => child.nodeType === Node.TEXT_NODE)
    .map((child) => child.textContent)
    .join(" ")
    .trim()
    .replace(/\s+/g, " ");

  const depthOf = (node) => {
    let depth = 0;
    let cursor = node;
    while (cursor && cursor !== root) { depth += 1; cursor = cursor.parentElement; }
    return depth;
  };

  const all = [...root.querySelectorAll("*")].filter(isVisible);

  // -- 1. Typography census -------------------------------------------------
  // Every element that renders its own text, with the properties that decide
  // whether it reads as a title or as body.
  const typography = all
    .filter((node) => ownText(node))
    .map((node) => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return {
        selector: describe(node),
        tag: node.tagName.toLowerCase(),
        role: node.getAttribute("data-role"),
        className: typeof node.className === "string" ? node.className.slice(0, 200) : "",
        text: ownText(node).slice(0, 140),
        depth: depthOf(node),
        top: Math.round(rect.top),
        left: Math.round(rect.left),
        fontSizePx: Number.parseFloat(style.fontSize),
        fontWeight: style.fontWeight,
        color: style.color,
        opacity: style.opacity,
        letterSpacing: style.letterSpacing,
        textTransform: style.textTransform,
        fontFamily: style.fontFamily.split(",")[0].replace(/["']/g, ""),
        lineHeightPx: Number.parseFloat(style.lineHeight) || null,
      };
    });

  // A "title" is an element that names what follows it: a heading tag, a
  // label-ish role/class, or uppercase-with-tracking, which is this panel's
  // established title idiom.
  const titleish = (row) => /^h[1-6]$/.test(row.tag)
    || /(title|heading|label|legend|caption-title)/i.test(`${row.role || ""} ${row.className}`)
    || (row.textTransform === "uppercase" && Number.parseFloat(row.letterSpacing) > 0);

  // Alpha of an rgb/rgba colour, folded with element opacity, so "dimmer" is
  // measured rather than eyeballed.
  const alphaOf = (row) => {
    const match = /rgba?\(([^)]+)\)/.exec(row.color || "");
    if (!match) return 1;
    const parts = match[1].split(",").map((value) => Number.parseFloat(value));
    const alpha = parts.length > 3 ? parts[3] : 1;
    return alpha * (Number.parseFloat(row.opacity) || 1);
  };

  // -- 2. Hierarchy inversions ---------------------------------------------
  // A title that renders smaller, lighter or dimmer than the text it owns.
  // "Owns" = the next rendered text at the same or greater depth inside the
  // same parent, which is what a reader perceives as belonging to it.
  const inversions = [];
  for (let index = 0; index < typography.length; index += 1) {
    const row = typography[index];
    if (!titleish(row)) continue;
    const following = typography.slice(index + 1).find((candidate) => (
      candidate.top >= row.top && !titleish(candidate) && candidate.text.length > 12
    ));
    if (!following) continue;
    const problems = [];
    if (following.fontSizePx > row.fontSizePx + 0.01) {
      problems.push(`size ${row.fontSizePx}px < body ${following.fontSizePx}px`);
    }
    if (Number.parseFloat(following.fontWeight) > Number.parseFloat(row.fontWeight)) {
      problems.push(`weight ${row.fontWeight} < body ${following.fontWeight}`);
    }
    if (alphaOf(row) + 0.02 < alphaOf(following)) {
      problems.push(`alpha ${alphaOf(row).toFixed(2)} < body ${alphaOf(following).toFixed(2)}`);
    }
    if (problems.length) {
      inversions.push({
        title: row.text,
        titleSelector: row.selector,
        titleFontSizePx: row.fontSizePx,
        titleFontWeight: row.fontWeight,
        titleAlpha: Number(alphaOf(row).toFixed(3)),
        bodyText: following.text.slice(0, 80),
        bodyFontSizePx: following.fontSizePx,
        bodyFontWeight: following.fontWeight,
        bodyAlpha: Number(alphaOf(following).toFixed(3)),
        problems,
      });
    }
  }

  // -- 3. Boundary census ---------------------------------------------------
  // A "block" is a container that groups rendered content. For each one, does
  // it have an edge of its own, and does its content touch that edge?
  const blocks = all
    .filter((node) => {
      const style = getComputedStyle(node);
      if (!/block|flex|grid|list-item/.test(style.display)) return false;
      return node.children.length > 0 && textOf(node).length > 0;
    })
    .map((node) => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const borders = ["Top", "Right", "Bottom", "Left"].map((side) => ({
        side,
        width: Number.parseFloat(style[`border${side}Width`]) || 0,
        color: style[`border${side}Color`],
      }));
      const visibleBorders = borders.filter((border) => (
        border.width > 0 && !/rgba\([^)]*,\s*0\s*\)/.test(border.color)
      ));
      const padding = {
        top: Number.parseFloat(style.paddingTop) || 0,
        right: Number.parseFloat(style.paddingRight) || 0,
        bottom: Number.parseFloat(style.paddingBottom) || 0,
        left: Number.parseFloat(style.paddingLeft) || 0,
      };
      const hasBackground = !/rgba\([^)]*,\s*0\s*\)|transparent/.test(style.backgroundColor);
      return {
        selector: describe(node),
        role: node.getAttribute("data-role"),
        className: typeof node.className === "string" ? node.className.slice(0, 200) : "",
        depth: depthOf(node),
        top: Math.round(rect.top),
        height: Math.round(rect.height),
        childBlocks: node.children.length,
        borderCount: visibleBorders.length,
        borders: visibleBorders.map((border) => `${border.side}:${border.width}px`),
        padding,
        minPadding: Math.min(padding.top, padding.right, padding.bottom, padding.left),
        hasBackground,
        backgroundColor: style.backgroundColor,
        gap: style.gap === "normal" ? null : style.gap,
        marginBottom: Number.parseFloat(style.marginBottom) || 0,
        display: style.display,
        borderRadius: style.borderRadius,
      };
    });

  // Undelimited groups: a container holding several child blocks with no edge
  // of any kind. This is §1.1 — two things running together.
  const undelimited = blocks.filter((block) => (
    block.childBlocks >= 2
    && block.borderCount === 0
    && !block.hasBackground
    && (!block.gap || Number.parseFloat(block.gap) < 8)
  ));

  // Content pressed against its own container's edge.
  const touchingEdge = blocks.filter((block) => (
    (block.borderCount > 0 || block.hasBackground) && block.minPadding < 6
  ));

  // Adjacent siblings with neither a gap nor an edge between them.
  const collidingSiblings = [];
  for (const block of blocks) {
    const node = [...root.querySelectorAll("*")].find((candidate) => describe(candidate) === block.selector);
    if (!node || !node.parentElement) continue;
    const next = node.nextElementSibling;
    if (!next || !isVisible(next)) continue;
    const a = node.getBoundingClientRect();
    const b = next.getBoundingClientRect();
    const distance = b.top - a.bottom;
    const style = getComputedStyle(node);
    const nextStyle = getComputedStyle(next);
    const edgeBetween = (Number.parseFloat(style.borderBottomWidth) || 0) > 0
      || (Number.parseFloat(nextStyle.borderTopWidth) || 0) > 0;
    if (distance >= 0 && distance < 8 && !edgeBetween) {
      collidingSiblings.push({
        selector: block.selector,
        nextSelector: describe(next),
        gapPx: Math.round(distance),
        text: textOf(node).slice(0, 60),
        nextText: textOf(next).slice(0, 60),
      });
    }
  }

  // -- 4. Interactive census ------------------------------------------------
  // Resolve every interactive element against the real stylesheet rules.
  const stateIndex = (() => {
    const collect = { hover: [], focus: [], focusVisible: [], active: [], disabled: [], sheetsRead: 0, sheetsUnreadable: 0 };
    // The deployed bundle begins with a cross-origin @import of Google Fonts.
    // Touching that CSSImportRule's .cssRules throws SecurityError, so a single
    // try/catch around the whole sheet abandons the entire app stylesheet at
    // rule 0 and reports "nothing has a hover state" for every element on the
    // page. Guard each rule individually instead.
    const walk = (rules) => {
      for (const rule of rules) {
        // Read this rule's own selector FIRST. Under CSS nesting a
        // CSSStyleRule carries both a selectorText and a .cssRules list, and
        // in current Chromium an ordinary style rule still exposes .cssRules
        // as an EMPTY CSSRuleList -- which is an object, and therefore truthy.
        // Recursing on truthiness and skipping the parent silently drops every
        // style rule in the sheet.
        let selectorText = null;
        try { selectorText = rule.selectorText; } catch { selectorText = null; }
        if (selectorText && rule.style) {
          const declared = [...rule.style].slice(0, 12);
          for (const part of selectorText.split(",")) {
            const selector = part.trim();
            const entry = { selector, declared };
            if (/:hover/.test(selector)) collect.hover.push(entry);
            // :focus-visible is keyboard-only. It is a real focus state, but a
            // pointer user never sees it and a programmatic .focus() will not
            // trigger it, so it is counted separately from plain :focus.
            if (/:focus-visible/.test(selector)) collect.focusVisible.push(entry);
            else if (/:focus/.test(selector)) collect.focus.push(entry);
            if (/:active(?![-\w])/.test(selector)) collect.active.push(entry);
            if (/:disabled|\[disabled\]/.test(selector)) collect.disabled.push(entry);
          }
        }
        let nested = null;
        try { nested = rule.cssRules; } catch { nested = null; }
        if (nested && nested.length > 0) walk(nested);
      }
    };
    for (const sheet of document.styleSheets) {
      let rules = null;
      try { rules = sheet.cssRules; } catch { collect.sheetsUnreadable += 1; continue; }
      collect.sheetsRead += 1;
      walk(rules);
    }
    return collect;
  })();

  // Removing a state pseudo-class can leave a functional pseudo-class empty --
  // `.btn:hover:not(:disabled)` becomes `.btn:not()`, which is a syntax error,
  // so `matches()` throws and the element is wrongly reported as having no
  // hover rule. Collapse any pseudo-class left with empty parentheses.
  const stripPseudo = (selector) => selector
    .replace(/:(hover|focus-visible|focus-within|focus|active|disabled)\b/g, "")
    .replace(/\[disabled\]/g, "")
    .replace(/:[a-z-]+\(\s*\)/g, "")
    .trim();

  // Properties that a user can actually see change.
  const VISIBLE_PROPS = /^(color|background|background-color|border|border-.*|outline|outline-.*|box-shadow|opacity|text-decoration|transform|filter)$/;

  const matchState = (node, entries) => {
    const hits = [];
    for (const entry of entries) {
      const bare = stripPseudo(entry.selector);
      if (!bare) continue;
      let matches = false;
      try { matches = node.matches(bare); } catch { matches = false; }
      if (!matches) continue;
      const visible = entry.declared.filter((property) => VISIBLE_PROPS.test(property));
      hits.push({
        selector: entry.selector,
        onSelf: /:(hover|focus|focus-visible|active)\s*$/.test(entry.selector.replace(/::?[-\w]+\(.*\)$/, "")),
        visibleProps: visible,
      });
    }
    return hits;
  };

  const INTERACTIVE = 'button, a[href], input, select, textarea, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"]), summary, label[for]';
  const interactive = all
    .filter((node) => node.matches(INTERACTIVE))
    .map((node) => {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const hover = matchState(node, stateIndex.hover);
      const focus = matchState(node, stateIndex.focus);
      const focusVisibleHits = matchState(node, stateIndex.focusVisible);
      const active = matchState(node, stateIndex.active);
      const disabledRules = matchState(node, stateIndex.disabled);
      const hoverVisible = hover.some((hit) => hit.visibleProps.length > 0);
      const focusVisible = focus.some((hit) => hit.visibleProps.length > 0);
      const keyboardFocusVisible = focusVisibleHits.some((hit) => hit.visibleProps.length > 0);
      return {
        selector: describe(node),
        tag: node.tagName.toLowerCase(),
        role: node.getAttribute("data-role"),
        className: typeof node.className === "string" ? node.className.slice(0, 200) : "",
        text: textOf(node).slice(0, 80),
        disabled: node.disabled === true || node.getAttribute("aria-disabled") === "true",
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        fontSizePx: Number.parseFloat(style.fontSize),
        color: style.color,
        backgroundColor: style.backgroundColor,
        borderWidth: Number.parseFloat(style.borderTopWidth) || 0,
        cursor: style.cursor,
        outlineStyle: style.outlineStyle,
        textDecoration: style.textDecorationLine,
        hoverRules: hover.length,
        hoverVisible,
        hoverProps: [...new Set(hover.flatMap((hit) => hit.visibleProps))],
        focusRules: focus.length,
        focusVisible,
        focusProps: [...new Set(focus.flatMap((hit) => hit.visibleProps))],
        keyboardFocusRules: focusVisibleHits.length,
        keyboardFocusVisible,
        keyboardFocusProps: [...new Set(focusVisibleHits.flatMap((hit) => hit.visibleProps))],
        anyFocusTreatment: focusVisible || keyboardFocusVisible,
        activeRules: active.length,
        disabledRules: disabledRules.length,
        // Looks like plain text: no border, no fill, body-coloured.
        looksInert: (Number.parseFloat(style.borderTopWidth) || 0) === 0
          && /rgba\([^)]*,\s*0\s*\)|transparent/.test(style.backgroundColor)
          && style.textDecorationLine === "none",
      };
    });

  // -- 5. Empty and non-populated states ------------------------------------
  const EMPTY_PATTERNS = /(nothing (?:yet|to|here)|no .{0,24} yet|not applicable|doesn't (?:add|have)|does not add|none yet|couldn't|could not|unavailable|no data|not permitted|not available|empty|hasn't|has not run|awaiting|pending)/i;
  const emptyStates = all
    .filter((node) => {
      const text = ownText(node);
      if (!text || text.length > 260) return false;
      return EMPTY_PATTERNS.test(text)
        || /empty|placeholder|no-data|is-tone-/.test(typeof node.className === "string" ? node.className : "");
    })
    .map((node) => {
      const style = getComputedStyle(node);
      const container = node.closest("[data-value-tone], [data-value-state], [class*='empty'], [class*='is-tone-']") || node;
      const containerStyle = getComputedStyle(container);
      return {
        selector: describe(node),
        text: ownText(node).slice(0, 240),
        wordCount: ownText(node).split(/\s+/).filter(Boolean).length,
        tone: container.getAttribute("data-value-tone"),
        state: container.getAttribute("data-value-state"),
        className: typeof node.className === "string" ? node.className.slice(0, 200) : "",
        containerClassName: typeof container.className === "string" ? container.className.slice(0, 200) : "",
        color: style.color,
        fontSizePx: Number.parseFloat(style.fontSize),
        borderColor: containerStyle.borderTopColor,
        borderWidth: Number.parseFloat(containerStyle.borderTopWidth) || 0,
        borderStyle: containerStyle.borderTopStyle,
        background: containerStyle.backgroundColor,
      };
    });

  // -- 6. Scrollable regions ------------------------------------------------
  const scrollers = [root, ...all]
    .filter((node) => {
      const style = getComputedStyle(node);
      const scrollableY = /auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
      const scrollableX = /auto|scroll/.test(style.overflowX) && node.scrollWidth > node.clientWidth + 1;
      return scrollableY || scrollableX;
    })
    .map((node) => {
      const style = getComputedStyle(node);
      let nesting = 0;
      let cursor = node.parentElement;
      while (cursor) {
        const parentStyle = getComputedStyle(cursor);
        if (/auto|scroll/.test(parentStyle.overflowY) && cursor.scrollHeight > cursor.clientHeight + 1) nesting += 1;
        cursor = cursor.parentElement;
      }
      return {
        selector: describe(node),
        role: node.getAttribute("data-role"),
        overflowY: style.overflowY,
        overflowX: style.overflowX,
        overscrollBehavior: style.overscrollBehavior,
        scrollBehavior: style.scrollBehavior,
        scrollSnapType: style.scrollSnapType,
        clientHeight: node.clientHeight,
        scrollHeight: node.scrollHeight,
        clientWidth: node.clientWidth,
        scrollWidth: node.scrollWidth,
        maxHeight: style.maxHeight,
        height: style.height,
        nestedInsideScrollers: nesting,
      };
    });

  // -- 7. Multi-column / grid splitting -------------------------------------
  // §1.5: a label at the bottom of one column with its value at the top of the
  // next is what a CSS multi-column container does to an item it may break.
  const multiColumn = all
    .filter((node) => {
      const style = getComputedStyle(node);
      return (style.columnCount && style.columnCount !== "auto")
        || (style.columnWidth && style.columnWidth !== "auto");
    })
    .map((node) => {
      const style = getComputedStyle(node);
      const children = [...node.children].filter(isVisible).map((child) => {
        const childStyle = getComputedStyle(child);
        const rect = child.getBoundingClientRect();
        return {
          selector: describe(child),
          text: textOf(child).slice(0, 60),
          breakInside: childStyle.breakInside,
          webkitColumnBreakInside: childStyle.webkitColumnBreakInside,
          left: Math.round(rect.left),
          top: Math.round(rect.top),
          height: Math.round(rect.height),
        };
      });
      // An item whose own descendants land in different columns is split.
      const split = [...node.children].filter(isVisible).filter((child) => {
        const lefts = [...child.querySelectorAll("*")]
          .filter(isVisible)
          .map((descendant) => Math.round(descendant.getBoundingClientRect().left));
        return new Set(lefts).size > 1 && Math.max(...lefts) - Math.min(...lefts) > 24;
      }).map((child) => ({ selector: describe(child), text: textOf(child).slice(0, 60) }));
      return {
        selector: describe(node),
        columnCount: style.columnCount,
        columnWidth: style.columnWidth,
        columnGap: style.columnGap,
        columnRule: style.columnRuleWidth,
        childCount: children.length,
        childrenWithoutBreakGuard: children.filter((child) => (
          child.breakInside !== "avoid" && child.webkitColumnBreakInside !== "avoid"
        )).length,
        splitChildren: split,
        children: children.slice(0, 30),
      };
    });

  // A label separated from its value: sibling label/value pair rendered on
  // different rows AND different columns.
  const labelValueSplits = all
    .filter((node) => /label/i.test(`${node.getAttribute("data-role") || ""} ${typeof node.className === "string" ? node.className : ""}`))
    .map((node) => {
      const sibling = node.nextElementSibling;
      if (!sibling || !isVisible(sibling)) return null;
      const a = node.getBoundingClientRect();
      const b = sibling.getBoundingClientRect();
      if (Math.abs(a.left - b.left) < 24) return null;
      return {
        label: textOf(node).slice(0, 40),
        value: textOf(sibling).slice(0, 40),
        labelLeft: Math.round(a.left),
        valueLeft: Math.round(b.left),
        labelTop: Math.round(a.top),
        valueTop: Math.round(b.top),
      };
    })
    .filter(Boolean);

  // -- 8. Overflow ----------------------------------------------------------
  const overflowing = all
    .filter((node) => {
      const style = getComputedStyle(node);
      return node.scrollWidth > node.clientWidth + 1 && style.overflowX === "visible";
    })
    .map((node) => ({
      selector: describe(node),
      text: textOf(node).slice(0, 60),
      clientWidth: node.clientWidth,
      scrollWidth: node.scrollWidth,
    }));

  const sizeHistogram = {};
  for (const row of typography) {
    const key = String(row.fontSizePx);
    sizeHistogram[key] = (sizeHistogram[key] || 0) + 1;
  }

  return {
    rootGeometry: {
      clientHeight: root.clientHeight,
      scrollHeight: root.scrollHeight,
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      overflowY: getComputedStyle(root).overflowY,
      overscrollBehavior: getComputedStyle(root).overscrollBehavior,
      scrollBehavior: getComputedStyle(root).scrollBehavior,
      paddingTop: getComputedStyle(root).paddingTop,
      paddingLeft: getComputedStyle(root).paddingLeft,
    },
    // Self-check. If this index is empty the hover/focus census below is not a
    // finding, it is a broken probe: every element would report "no state".
    stateIndexHealth: {
      hoverSelectors: stateIndex.hover.length,
      focusSelectors: stateIndex.focus.length,
      focusVisibleSelectors: stateIndex.focusVisible.length,
      activeSelectors: stateIndex.active.length,
      sheetsRead: stateIndex.sheetsRead,
      sheetsUnreadable: stateIndex.sheetsUnreadable,
      trustworthy: stateIndex.hover.length > 0
        && (stateIndex.focus.length + stateIndex.focusVisible.length) > 0,
    },
    documentRootFontSizePx: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
    panelFontSizePx: (() => {
      const panel = document.querySelector('[data-role="command-panel"]');
      return panel ? Number.parseFloat(getComputedStyle(panel).fontSize) : null;
    })(),
    counts: {
      textNodes: typography.length,
      distinctSizes: Object.keys(sizeHistogram).length,
      inversions: inversions.length,
      blocks: blocks.length,
      undelimited: undelimited.length,
      touchingEdge: touchingEdge.length,
      collidingSiblings: collidingSiblings.length,
      interactive: interactive.length,
      interactiveNoHover: interactive.filter((row) => !row.hoverVisible && !row.disabled).length,
      interactiveNoFocus: interactive.filter((row) => !row.anyFocusTreatment && !row.disabled).length,
      interactivePointerFocusOnly: interactive.filter((row) => row.focusVisible && !row.disabled).length,
      interactiveKeyboardFocusOnly: interactive.filter((row) => !row.focusVisible && row.keyboardFocusVisible && !row.disabled).length,
      interactiveInert: interactive.filter((row) => row.looksInert && !row.disabled).length,
      emptyStates: emptyStates.length,
      scrollers: scrollers.length,
      nestedScrollers: scrollers.filter((row) => row.nestedInsideScrollers > 0).length,
      multiColumn: multiColumn.length,
      splitItems: multiColumn.reduce((total, row) => total + row.splitChildren.length, 0),
      labelValueSplits: labelValueSplits.length,
      overflowing: overflowing.length,
    },
    sizeHistogram,
    typography: typography.slice(0, 400),
    inversions,
    undelimited: undelimited.slice(0, 80),
    touchingEdge: touchingEdge.slice(0, 80),
    collidingSiblings: collidingSiblings.slice(0, 80),
    interactive,
    emptyStates,
    scrollers,
    multiColumn,
    labelValueSplits,
    overflowing: overflowing.slice(0, 60),
  };
}
/* c8 ignore stop */

async function inspectSample(page, sample, viewport, baseUrl) {
  const launcher = page.locator('[data-role="verse-command-launcher"]');
  const panel = page.locator('[data-role="command-panel"]').first();
  const record = {
    recipeKey: sample.recipeKey,
    relation: sample.relation,
    verseId: sample.verseId,
    slug: sample.slug,
    visibility: sample.visibility,
    viewport: viewport.key,
    url: page.url(),
    panelVisible: false,
    tier: null,
    sections: [],
    errors: [],
  };

  try {
    const launcherTimeout = sample.relation === "visitor" ? 7_500 : 30_000;
    await launcher.waitFor({ state: "visible", timeout: launcherTimeout });
    await launcher.click({ force: true });
    await panel.waitFor({ state: "visible", timeout: 15_000 });
    record.panelVisible = true;
    record.tier = await panel.getAttribute("data-tier");
  } catch (error) {
    record.errors.push(`panel_open:${error?.message || error}`);
    return record;
  }

  await page.addStyleTag({ content: ".v-command-panel-section-btn { transition: none !important; }" });

  const buttons = page.locator('[data-role="command-panel-section-button"]');
  const count = await buttons.count();
  for (let index = 0; index < count; index += 1) {
    const button = buttons.nth(index);
    const key = (await button.getAttribute("data-section")) || `section-${index}`;
    if (SECTION_FILTER && key.toLowerCase() !== SECTION_FILTER) continue;
    const label = String(await button.textContent() || "").trim().replace(/\s+/g, " ");
    await button.evaluate((element) => element.click());
    try {
      await page.waitForFunction((sectionKey) => {
        const content = document.querySelector('[data-role="command-panel-section-content"]');
        const active = document.querySelector(
          `[data-role="command-panel-section-button"][data-section="${CSS.escape(sectionKey)}"]`,
        );
        return content?.getAttribute("data-section") === sectionKey
          && active?.getAttribute("data-active") === "true";
      }, key, { timeout: 5_000, polling: 50 });
    } catch {
      record.errors.push(`section_activate:${key}`);
    }

    // Let request-backed surfaces settle so an empty state is a real empty
    // state and not a loader caught mid-flight.
    try {
      await page.waitForFunction(() => {
        const element = document.querySelector('[data-role="command-panel-section-content"]');
        if (!element) return false;
        return ![...element.querySelectorAll("*")].some((node) => (
          node.children.length === 0 && /^Loading\b.*(?:…|\.{3})$/i.test(String(node.textContent || "").trim())
        ));
      }, null, { timeout: 45_000, polling: 200 });
    } catch {
      record.errors.push(`unresolved_loading:${key}`);
    }

    // Park the pointer off-panel so a stray :hover cannot colour the census.
    await page.mouse.move(viewport.width - 2, viewport.height - 2);
    await page.waitForTimeout(150);

    const measurement = await page.evaluate(measureSection);
    let screenshot = null;
    if (SHOTS) {
      const name = [PHASE, sample.recipeKey, sample.relation, viewport.key, key].join("-") + ".png";
      screenshot = resolve(EVIDENCE_ROOT, PHASE, name);
      await page.screenshot({ path: screenshot, fullPage: false });
    }
    record.sections.push({ key, label, screenshot, ...measurement });
  }

  return record;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  if (!process.env.AUTH_ACCOUNT_USERNAME) throw new Error("AUTH_ACCOUNT_USERNAME is required");
  const baseUrl = String(process.env.PANEL_AUDIT_FRONTEND_URL || "https://rorasocial.com").replace(/\/$/, "");

  await db.connect();
  await db.query("begin transaction read only");
  let verses = [];
  let actorUserId = null;
  try {
    const actorResult = await db.query(
      "select id from public.rora where lower(username) = lower($1) limit 1",
      [process.env.AUTH_ACCOUNT_USERNAME],
    );
    actorUserId = Number(actorResult.rows[0]?.id);
    if (!Number.isFinite(actorUserId)) throw new Error("Audit account was not found");

    const result = await db.query(
      `select v.verse_id, v.slug, v.owner_user_id, v.visibility, v.compiled_payload,
              m.role as membership_role, m.status as membership_status,
              i.recipe_key
         from public.verses v
         left join public.verse_memberships m
           on m.verse_id = v.verse_id and m.user_id = $1
         left join lateral (
           select x.recipe_key from public.verse_recipe_instances x
            where x.verse_id = v.verse_id and x.status = 'active'
            order by x.updated_at desc limit 1
         ) i on true
        where v.status = 'active'
        order by i.recipe_key nulls last, v.verse_id`,
      [actorUserId],
    );
    verses = result.rows.map((row) => ({
      verseId: Number(row.verse_id),
      slug: row.slug,
      recipeKey: row.recipe_key,
      relation: relationFor(row, actorUserId),
      visibility: row.visibility,
      hasControls: (commandPanelCapabilities(row.compiled_payload).operationalControls || []).length > 0,
    }));
  } finally {
    await db.query("rollback");
    await db.end();
  }

  const recipes = [...new Set(verses.map((row) => row.recipeKey).filter(Boolean))]
    .filter((recipeKey) => !RECIPE_FILTER || recipeKey === RECIPE_FILTER)
    .sort();
  const samples = [];
  for (const recipeKey of recipes) {
    for (const relation of ["owner", "member", "visitor"].filter((value) => !RELATION_FILTER || value === RELATION_FILTER)) {
      const candidates = verses.filter((row) => row.recipeKey === recipeKey && row.relation === relation);
      const sample = candidates.find((row) => row.visibility === "public")
        || candidates.find((row) => row.visibility === "unlisted")
        || candidates[0];
      if (sample) samples.push({ ...sample, relation });
    }
  }

  const { chromium } = require(resolve(__dirname, "../../rora-frontend/node_modules/@playwright/test"));
  await mkdir(resolve(EVIDENCE_ROOT, PHASE), { recursive: true });
  const outputPath = resolve(EVIDENCE_ROOT, `${PHASE}-sweep.json`);
  const evidence = [];
  const persist = (complete) => writeFile(outputPath, `${JSON.stringify({
    baseUrl, phase: PHASE, capturedAt: new Date().toISOString(), complete, evidence,
  }, null, 2)}\n`);

  let storageState = null;
  const loginBrowser = await chromium.launch({ headless: true });
  try {
    const context = await loginBrowser.newContext({ viewport: VIEWPORTS[0] });
    const page = await context.newPage();
    await login(page, baseUrl);
    storageState = await context.storageState();
    await context.close();
  } finally {
    await loginBrowser.close().catch(() => {});
  }

  for (const viewport of ACTIVE_VIEWPORTS) {
    for (const sample of samples) {
      let browser = null;
      let context = null;
      try {
        browser = await chromium.launch({ headless: true });
        context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
          storageState,
        });
        const page = await context.newPage();
        await page.goto(`${baseUrl}/verse/${encodeURIComponent(sample.slug)}`, {
          waitUntil: "domcontentloaded", timeout: 60_000,
        });
        await page.waitForTimeout(1_000);
        evidence.push(await inspectSample(page, sample, viewport, baseUrl));
        process.stderr.write(`captured ${sample.recipeKey}/${sample.relation}/${viewport.key}\n`);
      } catch (error) {
        evidence.push({
          recipeKey: sample.recipeKey, relation: sample.relation, slug: sample.slug,
          viewport: viewport.key, errors: [`navigation:${error?.message || error}`],
        });
      } finally {
        if (context) await context.close().catch(() => {});
        if (browser) await browser.close().catch(() => {});
      }
      await persist(false);
    }
  }

  await persist(true);
  process.stdout.write(`${JSON.stringify({
    outputPath,
    actorUserId,
    recipes,
    sampleCount: samples.length,
    evidenceCount: evidence.length,
  }, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});
