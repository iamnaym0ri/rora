import { AlertTriangle } from "lucide-react";

export default function ShowcaseLayoutUnavailable() {
  return (
    <div className="sw-layout-unavailable" data-showcase-layout-root="unavailable" role="alert">
      <AlertTriangle size={24} strokeWidth={1.6} aria-hidden="true" />
      <h1 data-showcase-destination-heading tabIndex={-1}>Showcase layout unavailable</h1>
      <p>This Showcase has a layout value this version of Rora does not recognize. No substitute layout was selected.</p>
    </div>
  );
}
