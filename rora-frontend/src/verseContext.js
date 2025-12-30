// VerseContext.js
import { createContext, useContext } from "react";

export const VerseContext = createContext(null);

export function useVerse() {
  const ctx = useContext(VerseContext);
  if (!ctx) {
    throw new Error("useVerse must be used inside VerseContext.Provider");
  }
  return ctx;
}
