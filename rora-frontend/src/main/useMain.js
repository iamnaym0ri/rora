import { createContext, useContext } from "react";
import { MainContext } from "./MainContext.jsx";

// 2.2.19k F1: the share sheet's static preview (SharePacketPreview) draws a
// Main renderer inside a Verse too, where there is no MainProvider. Inside
// that preview only, useMain() answers with the preview's stand-in instead of
// throwing; the throw unmounted the whole app (a blank screen on iPhone).
// Everywhere else the contract is unchanged.
export const MainPreviewScope = createContext(null);

export function useMain() {
  const ctx = useContext(MainContext);
  const preview = useContext(MainPreviewScope);
  if (!ctx) {
    if (preview) return preview;
    throw new Error("useMain must be used within MainProvider");
  }
  return ctx;
}
