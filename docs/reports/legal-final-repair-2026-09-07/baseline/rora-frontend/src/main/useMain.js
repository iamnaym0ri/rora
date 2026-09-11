import { useContext } from "react";
import { MainContext } from "./MainContext.jsx";

export function useMain() {
  const ctx = useContext(MainContext);
  if (!ctx) {
    throw new Error("useMain must be used within MainProvider");
  }
  return ctx;
}
