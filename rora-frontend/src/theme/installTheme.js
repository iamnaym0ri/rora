// Bootstrap entry: loads the token layer and installs the controller.
// Kept apart from themeController.js so the controller stays importable from
// Node for its unit tests (Node cannot import CSS).
import "./theme.css";
import "./lightRefinements.css";
import { installTheme } from "./themeController.js";

export { installTheme };
export {
  applyThemeChoice,
  getThemeState,
  subscribeToTheme,
  THEME_STORAGE_KEY,
} from "./themeController.js";
export {
  DEFAULT_THEME_CHOICE,
  THEME_CHOICES,
  getThemeMode,
  normalizeThemeChoice,
  resolveThemeMode,
} from "./theme.js";
