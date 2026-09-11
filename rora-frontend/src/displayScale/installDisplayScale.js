// Bootstrap entry: loads the scoped stylesheet and installs the controller.
// Kept apart from displayScaleController.js so the controller stays importable
// from Node for its unit tests (Node cannot import CSS).
import "./displayScale.css";
import { installDisplayScale } from "./displayScaleController.js";

export { installDisplayScale };
export {
  getDisplayScale,
  readLayoutViewport,
  subscribeDisplayScale,
  toLayoutLength,
  toLayoutRect,
} from "./displayScale.js";
