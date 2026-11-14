import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import TrackerSticker from "./trackerStickers.jsx";
import "./trackerCoreCard.css";

// Release 2.2.19 (owner item 7): "At the top of the tracker, that card that says your core aesthetic, make it levels
// way better per each aesthetic ... and when u share ur aesthetic, that card is what gets displayed in the chat
// verbatim with all the animations color and decoration".
//
// ONE card, three places: the tracker (variant "tracker"), the share sheet's preview ("sheet") and the DM ("shared").
// Each aesthetic dresses it from the researched theme map (aestheticThemeMap.js): its colours and gradient, a sticker
// motif (goth's bats and moon, scene's neon stars, hearts and kandi, Y2K's chrome heart and butterflies...) and a
// headline face. The stickers pop on, then idle (bats flap and drift, stars twinkle, chrome shines); Reduce Motion
// keeps them still. A forming core wears its leading aesthetic's look, quieter, until it is set.
//
// `display` is buildTrackerDisplay()'s model (aestheticTrackerDisplay.js), so the words and the state can never differ
// between the tracker and a shared card built from the same snapshot.

// Where the stickers sit: the right side and corners, clear of the words on the left.
const SLOTS = [
  { top: "10%", right: "5%", size: 0.27, rotate: 10 },
  { top: "52%", right: "4%", size: 0.21, rotate: -10 },
  { top: "8%", right: "31%", size: 0.15, rotate: -14 },
  { top: "62%", right: "26%", size: 0.14, rotate: 16 },
  { top: "34%", right: "19%", size: 0.12, rotate: 6 },
];

function clamp01(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
}

function cssVars(theme, display) {
  const gradient = Array.isArray(theme?.gradient) && theme.gradient.length > 1 ? theme.gradient : null;
  const accent = display?.accent || theme?.accent || "#efe6d8";
  const glow = theme?.glow || accent;
  return {
    "--core-accent": accent,
    "--core-glow": glow,
    "--core-g1": gradient ? gradient[0] : glow,
    "--core-g2": gradient ? gradient[1] : accent,
    "--core-g3": gradient ? (gradient[2] || gradient[1]) : accent,
    "--core-font": theme?.cardFont || "\"Sora\", \"Inter\", sans-serif",
    "--sk-1": gradient ? gradient[0] : accent,
    "--sk-2": gradient ? gradient[1] : `color-mix(in oklab, ${accent} 62%, #ffffff 38%)`,
    "--sk-3": gradient ? (gradient[2] || gradient[1]) : `color-mix(in oklab, ${accent} 70%, #000000 30%)`,
  };
}

// The count shown on a forming card: it glides to its value (2.2.17 item 12), or is simply shown with Reduce Motion.
function useGlide(target, duration = 720) {
  const goal = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [value, setValue] = useState(() => (prefersReducedMotion() ? goal : 0));
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (prefersReducedMotion() || from === goal || typeof window === "undefined" || !window.requestAnimationFrame) {
      current.current = goal;
      setValue(goal);
      return undefined;
    }
    let frame = 0;
    const start = window.performance?.now?.() ?? Date.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const next = from + (goal - from) * (1 - (1 - t) ** 3);
      current.current = next;
      setValue(next);
      if (t < 1) frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [duration, goal]);
  return value;
}

function Fill({ fraction, className = "" }) {
  return (
    <span className={`av-phone-tracker-fill ${className}`.trim()} aria-hidden="true">
      <i style={{ "--fill": clamp01(fraction) }} />
    </span>
  );
}

function Readiness({ readiness }) {
  const percent = useGlide(readiness.fraction * 100);
  const gates = [
    { key: "interactions", label: "Activity", value: `${Math.min(readiness.have.interactions, readiness.need.interactions)}/${readiness.need.interactions}`, hint: "likes, saves, views" },
    { key: "tasteKeys", label: "Range", value: `${Math.min(readiness.have.tasteKeys, readiness.need.tasteKeys)}/${readiness.need.tasteKeys}`, hint: "styles explored" },
    { key: "confidence", label: "Clarity", value: `${Math.round(readiness.ratios.confidence * 100)}%`, hint: "how clear your lead is" },
  ];
  return (
    <div className="av-phone-tracker__readiness av-core-card__readiness" data-role="tracker-readiness">
      <div className="av-phone-tracker__readinessTop">
        <span>Core forming</span>
        <b>{Math.round(percent)}%</b>
      </div>
      <Fill fraction={readiness.fraction} className="is-hero" />
      <ul className="av-phone-tracker__gates">
        {gates.map((gate) => {
          const met = readiness.ratios[gate.key] >= 1;
          return (
            <li key={gate.key} data-met={met ? "true" : "false"} data-blocker={readiness.blocker === gate.key ? "true" : "false"}>
              <span className="av-phone-tracker__gateMark" aria-hidden="true">{met ? <Check size={11} /> : null}</span>
              <span className="av-phone-tracker__gateCopy">
                <b>{gate.label}</b>
                <em>{gate.hint}</em>
              </span>
              <span className="av-phone-tracker__gateValue">{gate.value}</span>
              <Fill fraction={readiness.ratios[gate.key]} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const EVOLUTION_WORD = { stable: "Stable", evolving: "Evolving", changing: "Evolving", changed: "Just shifted" };

/** The words a card says, in the tracker (you) or in someone else's chat (their name). */
export function coreCardCopy(display, { owner = null } = {}) {
  const name = String(owner?.name || "").trim();
  if (!owner) {
    return { eyebrow: display.eyebrow, headline: display.headline, subline: display.subline };
  }
  // A card you sent reads as yours; one sent to you names its sender.
  const whose = owner.self ? "Your" : name ? `${name}'s` : "Their";
  if (display.state === "formed") {
    return {
      eyebrow: `${whose} core aesthetic`,
      headline: display.headline,
      subline: display.evolution === "evolving" || display.evolution === "changing"
        ? (display.driftLabel && display.driftLabel !== display.label ? `Drifting toward ${display.driftLabel}.` : "Evolving.")
        : display.evolution === "changed" ? "Just shifted." : "",
    };
  }
  if (display.state === "paused") {
    return { eyebrow: `${whose} aesthetic tracker`, headline: display.label || "Tracking paused", subline: "" };
  }
  return {
    eyebrow: `${whose} aesthetic · still forming`,
    headline: display.leaningLabel ? `Leaning towards ${display.leaningLabel}` : "Taking shape",
    subline: "",
  };
}

export default function TrackerCoreCard({ display, variant = "tracker", owner = null }) {
  const theme = display?.theme || {};
  const state = display?.state || "empty";
  const forming = state === "forming" || state === "empty";
  const motif = theme.motif || "minimal";
  const stickers = (Array.isArray(theme.stickers) ? theme.stickers : []).slice(0, variant === "tracker" ? 5 : 4);
  const copy = coreCardCopy(display, { owner: variant === "tracker" ? null : (owner || {}) });
  const evolutionWord = state === "formed" ? EVOLUTION_WORD[display.evolution] || "" : "";
  const percent = Math.round(clamp01(display?.readiness?.fraction) * 100);
  return (
    <section
      className="av-core-card"
      data-role="tracker-status-hero"
      data-variant={variant}
      data-state={state}
      data-motif={motif}
      data-aesthetic={display?.aestheticKey || undefined}
      data-gradient={Array.isArray(theme.gradient) && theme.gradient.length > 1 && !forming ? "true" : "false"}
      data-text-gradient={theme.textGradient && !forming ? "true" : "false"}
      data-evolution={display?.evolution}
      style={cssVars(theme, display)}
    >
      <div className="av-core-card__stage">
        <div className="av-core-card__art" aria-hidden="true">
          <span className="av-core-card__glow" />
          <span className="av-core-card__pattern" />
          {stickers.includes("bat") ? <span className="av-core-card__flyer"><TrackerSticker name="bat" /></span> : null}
          {stickers.map((name, index) => {
            const slot = SLOTS[index % SLOTS.length];
            if (name === "web") {
              return <span key={`${name}-${index}`} className="av-core-card__web"><TrackerSticker name="web" /></span>;
            }
            return (
              <span
                key={`${name}-${index}`}
                className="av-core-card__sticker"
                data-sticker={name}
                data-slot={index}
                style={{
                  top: slot.top,
                  right: slot.right,
                  "--sk-size": slot.size,
                  "--sk-rotate": `${slot.rotate}deg`,
                  "--sk-delay": `${120 + index * 90}ms`,
                  "--sk-idle-delay": `${(index * 0.73) % 2.4}s`,
                }}
              >
                <TrackerSticker name={name} />
              </span>
            );
          })}
        </div>
        <div className="av-core-card__copy">
          {owner && owner.pfp && !owner.self && variant !== "tracker" ? (
            <span className="av-core-card__owner" aria-hidden="true"><img src={owner.pfp} alt="" loading="lazy" draggable={false} /></span>
          ) : null}
          <p className="av-core-card__eyebrow">{copy.eyebrow}</p>
          <h2 key={copy.headline} className="av-core-card__headline">{copy.headline}</h2>
          {copy.subline ? <p className="av-core-card__subline">{copy.subline}</p> : null}
          {evolutionWord ? <span className="av-core-card__status" data-evolution={display.evolution}>{evolutionWord}</span> : null}
          {forming && variant !== "tracker" ? (
            <div className="av-core-card__mini" role="img" aria-label={`${percent}% formed`}>
              <span className="av-core-card__miniBar"><i style={{ "--fill": clamp01(display?.readiness?.fraction) }} /></span>
              <small>{percent}%</small>
            </div>
          ) : null}
        </div>
      </div>
      {forming && variant === "tracker" && display?.readiness ? <Readiness readiness={display.readiness} /> : null}
    </section>
  );
}
