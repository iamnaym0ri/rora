// Release 2.2.17, owner item 5: when a pull down on a post closes the whole chain back to the feed.
// A deliberate pull (past about a sixth of the screen, at least 110px) or a quick flick (past 50px at speed).
export function pullDownDecision(dy, speedPxPerMs, viewportHeight = 800) {
  const distance = Math.max(110, Math.round(viewportHeight / 6));
  if (dy >= distance) return "dismiss";
  if (dy >= 50 && speedPxPerMs >= 0.6) return "dismiss";
  return "stay";
}
