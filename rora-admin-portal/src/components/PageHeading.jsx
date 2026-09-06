import { Link } from "react-router-dom";
import { useLocation } from "react-router-dom";
import { findEntry, WORKSPACES } from "../portal/destinations.js";
import usePageTitle from "../portal/usePageTitle.js";

// R4 / F-40 + F-41 — a page that names itself.
//
// Two defects, one cause: nothing derived a page's identity from where it was.
// The first `<h1>` in DOM order was the sidebar brand "Rora", so every page had
// two `<h1>`s and its own name was the second; and Observability's `<h1>` read
// "Platform Observability" for all eight sub-views, so a single anomaly's page
// was headed with the name of the section containing it.
//
// This reads the destination index, so a heading, a breadcrumb and a browser
// title cannot disagree with navigation — they are the same declaration.
//
// `title` overrides the index for a record page: a heading that names the
// record ("Anomaly 4821") is more useful than one that names its list, and the
// breadcrumb above it keeps the way back.
export default function PageHeading({
  title,
  eyebrow,
  context,
  description,
  children,
  backTo,
  backLabel,
}) {
  const location = useLocation();
  const { entry, isDetail } = findEntry(location.pathname);
  const workspace = WORKSPACES.find((candidate) => candidate.id === entry?.workspace);

  const heading = title || entry?.title || entry?.label || "Rora Privileged";
  const documentContext = context || (isDetail ? entry?.label : null);
  usePageTitle(heading, { context: documentContext });

  // The trail is where you are, not a click-path: workspace, then the list this
  // record belongs to when it is a record.
  const parentPath = entry?.parentPath && entry.parentPath !== entry.path ? entry.parentPath : null;
  const trail = [
    workspace ? { label: workspace.label, to: null } : null,
    entry?.parentLabel && parentPath ? { label: entry.parentLabel, to: parentPath } : null,
    isDetail && entry ? { label: entry.label, to: backTo || entry.path } : null,
  ].filter(Boolean);

  return (
    <div className="panel-header">
      <div className="panel-header__identity">
        {trail.length ? (
          <nav className="breadcrumb" aria-label="Breadcrumb">
            {trail.map((crumb, index) => (
              <span key={`${crumb.label}-${index}`} className="breadcrumb__item">
                {index > 0 ? <span className="breadcrumb__sep" aria-hidden="true">/</span> : null}
                {crumb.to
                  ? <Link to={crumb.to} className="breadcrumb__link">{crumb.label}</Link>
                  : <span>{crumb.label}</span>}
              </span>
            ))}
          </nav>
        ) : eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}

        <h1>{heading}</h1>

        {description || entry?.description ? (
          <p className="panel-header__lede">{description || entry.description}</p>
        ) : null}

        {backTo ? (
          <Link to={backTo} className="panel-header__back">← {backLabel || "Back"}</Link>
        ) : null}
      </div>
      {children ? <div className="inline-actions">{children}</div> : null}
    </div>
  );
}
