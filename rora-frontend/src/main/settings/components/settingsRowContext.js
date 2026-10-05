import { createContext, useContext } from "react";

/**
 * The ids of a Settings row's description, helper and error text
 * (SettingsRow), for the row's control to name in `aria-describedby`. The row
 * draws its text beside the control rather than around it, so without this a
 * screen reader announced a switch or a select with no word of what the row
 * explains (8B round 3 accessibility audit).
 */
export const SettingsRowContext = createContext(null);

/** The row's description ids, joined with any ids the control was given itself. */
export function useSettingsRowDescribedBy(own) {
  const row = useContext(SettingsRowContext);
  const ids = [own, row].filter(Boolean).join(" ");
  return ids || undefined;
}
