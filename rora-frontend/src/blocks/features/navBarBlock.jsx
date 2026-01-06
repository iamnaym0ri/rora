import React from "react";
import { useVerse } from "../../verseContext.js";
import * as Icons from "../../assets/svg.jsx";
import "../../verse.css";

export default function NavbarBlock({ ui = {} }) {
  const { emitIntent, verseName } = useVerse();

  const title = ui.title ?? verseName ?? "Verse";
  const titlePlacement = ui.titlePlacement === "center" ? "center" : "left";

  const leftItems = Array.isArray(ui.leftItems) ? ui.leftItems : [];
  const rightItems = Array.isArray(ui.rightItems) ? ui.rightItems : [];

  const handle = (intent, payload = {}, meta = {}) => {
    if (!intent) return;
    emitIntent({ type: intent, from: "NavbarBlock", payload, meta });
  };

  const renderBtn = (it) => {
    // allow either iconKey ("SettingsI") OR direct component injection (it.icon)
    const Icon =
      it.icon ||
      (it.iconKey && Icons[it.iconKey] ? Icons[it.iconKey] : null);

    return (
      <button
        key={it.id}
        type="button"
        className={`v-nav-btn ${it.variant ? `is-${it.variant}` : ""}`}
        onClick={() => handle(it.intent, it.payload || {}, { itemId: it.id })}
        disabled={!!it.disabled}
        aria-label={it.ariaLabel || it.label || it.id}
        title={it.label || it.id}
      >
        {Icon ? (
          <span className="v-nav-ic" aria-hidden="true">
            <Icon />
          </span>
        ) : null}

        {it.label ? <span className="v-nav-label">{it.label}</span> : null}

        {typeof it.badge === "number" ? (
          <span className="v-nav-badge">{it.badge}</span>
        ) : null}
      </button>
    );
  };

  const TitleNode = (
    <div className="v-nav-titleText" title={title}>
      {title}
    </div>
  );

  return (
    <div className={`v-navbar title-${titlePlacement}`}>
      <div className="v-nav-left">
        {titlePlacement === "left" && TitleNode}
        {leftItems.map(renderBtn)}
      </div>

      <div className="v-nav-center">
        {titlePlacement === "center" && TitleNode}
      </div>

      <div className="v-nav-right">
        {rightItems.map(renderBtn)}
      </div>
    </div>
  );
}
