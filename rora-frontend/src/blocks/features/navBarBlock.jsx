import React from "react";
import CardContain from "../../MainComponents/CardContain.jsx"
import { useEffect } from "react";
import { useVerse } from "../../verseContext.js";
import * as Icons from "../../assets/svg.jsx";
import "../../verse.css";

export default function NavbarBlock({ ui = {} }) {
  const { emitIntent, verseName, userSubAccount } = useVerse();

  const title = ui.title ?? verseName ?? "Verse";
  const titlePlacement = ui.titlePlacement === "center" ? "center" : "left";

  const leftItems = Array.isArray(ui.leftItems) ? ui.leftItems : [];
  const rightItems = Array.isArray(ui.rightItems) ? ui.rightItems : [];

  const handle = (intent, payload = {}, meta = {}) => {
    if (!intent) return;
    emitIntent({ type: intent, from: "NavbarBlock", payload, meta });
  };

  useEffect(() => {
    console.log("NavbarBlock render userSubAccount:", userSubAccount);
  }, [userSubAccount]);

  const renderBtn = (it) => {
    const IconComp = it.iconKey && Icons[it.iconKey] ? Icons[it.iconKey] : null;

    // Build a React *node* (already-renderable)
    const iconNode =
      it.icon === "profile" ? (
        <CardContain
          dataType="image"
          shape="circle"
          dimensions="3.7rem"
          type="button" 
          task={() => handle(it.intent, {}, {itemId: it.id})}
          margin="0 10px 0 0"
          upData={true}                
          content={userSubAccount?.profiledata?.pfp} 
        />
      ) : IconComp ? (
        <IconComp />
      ) : null;

    return (
      it.icon ? 
        (<div>{iconNode}</div>)
      :
      <button
        key={it.id}
        type="button"
        className={`v-nav-btn ${it.variant ? `is-${it.variant}` : ""}`}
        onClick={() => handle(it.intent, it.payload || {}, { itemId: it.id })}
        disabled={!!it.disabled}
        aria-label={it.ariaLabel || it.label || it.id}
        title={it.label || it.id}
      >
        {iconNode ? (
          <span className="v-nav-ic" aria-hidden="true">
            {iconNode}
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
