// iOS native video presentation has its own events; document fullscreen alone
// does not cover it. Observe only videos owned by this conversation's list.
export function observeVideoFullscreen(scroller, { enter, leave }) {
  const doc = scroller.ownerDocument;
  let active = null;
  const removals = typeof MutationObserver === "function" ? new MutationObserver(() => {
    if (active && !scroller.contains(active.video)) {
      const { video } = active;
      active = null;
      removals.disconnect();
      leave(video);
    }
  }) : null;
  const videoInList = node => node?.tagName === "VIDEO" && scroller.contains(node);
  const begin = (video, kind) => {
    if (!videoInList(video)) return;
    if (active?.video !== video) {
      active = { video, native: false, dom: false };
      enter(video);
      removals?.observe(scroller, { childList: true, subtree: true });
    }
    active[kind] = true;
  };
  const end = (video, kind) => {
    if (!active || active.video !== video) return;
    active[kind] = false;
    if (active.native || active.dom) return;
    active = null;
    removals?.disconnect();
    leave(video);
  };
  const nativeBegin = event => begin(event.target, "native");
  const nativeEnd = event => end(event.target, "native");
  const presentation = event => {
    const video = event.target;
    if (video?.webkitPresentationMode === "fullscreen") begin(video, "native");
    else if (video?.webkitPresentationMode) end(video, "native");
  };
  const fullscreen = () => {
    const video = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (videoInList(video)) begin(video, "dom");
    else if (active?.dom) end(active.video, "dom");
  };
  scroller.addEventListener("webkitbeginfullscreen", nativeBegin, true);
  scroller.addEventListener("webkitendfullscreen", nativeEnd, true);
  scroller.addEventListener("webkitpresentationmodechanged", presentation, true);
  doc.addEventListener("fullscreenchange", fullscreen);
  doc.addEventListener("webkitfullscreenchange", fullscreen);
  return () => {
    active = null;
    removals?.disconnect();
    scroller.removeEventListener("webkitbeginfullscreen", nativeBegin, true);
    scroller.removeEventListener("webkitendfullscreen", nativeEnd, true);
    scroller.removeEventListener("webkitpresentationmodechanged", presentation, true);
    doc.removeEventListener("fullscreenchange", fullscreen);
    doc.removeEventListener("webkitfullscreenchange", fullscreen);
  };
}
