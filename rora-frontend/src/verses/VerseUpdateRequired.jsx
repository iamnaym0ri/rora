import { useNavigate } from "react-router";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { openExternal, trialSiteOrigin } from "../platform/native.js";
import { MAIN_HOME_PATH } from "../main/utils/mainHome.js";

/**
 * The honest state for a Verse this build cannot render.
 *
 * A bundled app cannot grow a renderer on demand. When the persisted recipe is
 * outside the families this build shipped, the Verse keeps its identity and
 * its payload untouched, nothing recipe-specific is offered, and the person is
 * told what is true: the app needs updating, and the Verse still opens on the
 * web. This screen never falls back to another recipe's renderer and never
 * writes anything.
 */
export default function VerseUpdateRequired({ verseName, slug, recipeKey }) {
  const navigate = useNavigate();
  const siteOrigin = trialSiteOrigin();
  const webHref = siteOrigin && slug ? `${siteOrigin}/verse/${encodeURIComponent(slug)}` : "";
  const back = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(MAIN_HOME_PATH, { replace: true });
  };

  return (
    <div className="rora-verse-update-required" role="region" aria-labelledby="verse-update-required-title" data-role="verse-update-required" data-recipe-key={recipeKey || undefined}>
      <div className="rora-verse-update-required-card">
        <p className="rora-verse-update-required-kicker">Update needed</p>
        <h1 id="verse-update-required-title">{verseName || "This Verse"} needs a newer version of the app</h1>
        <p>
          This Verse uses a layout this version of Rora can’t show yet. Update the app when a new version is available.
          {webHref ? " Until then it still opens on the web." : ""}
        </p>
        <div className="rora-verse-update-required-actions">
          <button type="button" className="is-primary" onClick={back}>
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </button>
          {webHref ? (
            <button type="button" onClick={() => { void openExternal(webHref).catch(() => {}); }}>
              <ExternalLink size={16} aria-hidden="true" /> Open on the web
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
