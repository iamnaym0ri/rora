import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
// SHOWCASE — the About destination: a full-page artist profile.
//
// Every value here comes from the canonical Verse-scoped owner subaccount that
// the runtime already projected (`identity.artist`) plus the whole-Verse
// summary. This component performs NO fetch, invents NO profile field, and can
// structurally not surface a global account id, an email or a storage path —
// those never travel through the safe projection it is handed.
//
// An absent biography, avatar or link set is a composed state, not a blank.

import { Send as Share2, ExternalLink } from "lucide-react";
import { artistAvatarSrc } from "./showcaseImage.js";

function initialOf(name) {
  return String(name || "A").trim().charAt(0).toUpperCase() || "A";
}

export default function ShowcaseAbout({
  artist,
  wallTitle,
  wallStatement,
  stats,
  materialsLabel = "Materials",
  showMaterials = true,
  canShare = false,
  onShare,
  // A root that already owns the page's h1 (the Cabinet masthead) demotes this
  // destination heading so the document keeps one logical heading order.
  headingLevel = 1,
}) {
  const NameHeading = headingLevel === 2 ? "h2" : "h1";
  const name = artist?.displayName || "Artist";
  // A Resource-backed avatar's `src` is a gate path relative to the API ORIGIN,
  // so it needs the same resolution work media gets or it is swallowed by the
  // SPA rewrite in production and the portrait renders broken.
  const avatarSrc = artistAvatarSrc(artist);
  const bio = artist?.bio || "";
  const links = Array.isArray(artist?.links) ? artist.links : [];

  return (
    <div className="sw-about" data-role="artist-strip">
      <header className="sw-about-hd">
        <div className="por">
          {avatarSrc
            ? <ProtectedImage src={avatarSrc} alt="" />
            : <span className="fb" aria-hidden="true">{initialOf(name)}</span>}
        </div>
        <div className="idn">
          <div className="kick">Artist</div>
          <NameHeading className="nm" data-showcase-destination-heading tabIndex={-1}>{name}</NameHeading>
          <p className="wall">
            {wallTitle}
            {stats?.works ? <> · {stats.works} work{stats.works === 1 ? "" : "s"}</> : null}
          </p>
          {canShare && onShare ? (
            <div className="acts">
              <button type="button" className="sw-btn sm" onClick={onShare}>
                <Share2 size={14} strokeWidth={1.8} aria-hidden="true" /> Share wall
              </button>
            </div>
          ) : null}
        </div>
      </header>

      <div className="sw-about-body">
        {/* Each region of the profile is its own island, so the biography reads
            as a deliberate block rather than loose text under a label. */}
        <section className="col main">
          <section className="sw-about-island" aria-labelledby="sw-about-bio-h">
            <h2 className="sw-lbl" id="sw-about-bio-h">Biography</h2>
            {bio ? (
              <p className="bio">{bio}</p>
            ) : (
              <p className="bio empty">
                {name} has not written a biography yet.
              </p>
            )}
          </section>

          {wallStatement ? (
            <section className="sw-about-island" aria-labelledby="sw-about-wall-h">
              <h2 className="sw-lbl" id="sw-about-wall-h">About this wall</h2>
              <p className="bio">{wallStatement}</p>
            </section>
          ) : null}
        </section>

        {links.length ? (
          <aside className="col side">
            <section className="sw-about-island" aria-labelledby="sw-about-links-h">
              <h2 className="sw-lbl" id="sw-about-links-h">Elsewhere</h2>
              <ul className="sw-links">
                {links.map((link) => (
                  <li key={link.url}>
                    <a className="sw-alink" href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label || link.url}
                      <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        ) : null}
      </div>

      {/* The gallery's aggregates: one horizontal island at the foot of the
          profile rather than a vertical column beside the biography. Its label
          rides the island's top edge like a legend. */}
      <section className="sw-about-island" aria-labelledby="sw-about-facts-h">
        <h2 className="sw-lbl" id="sw-about-facts-h">In this gallery</h2>
        <dl className="sw-facts row">
          <div><dt>Works</dt><dd>{stats?.works ?? 0}</dd></div>
          <div><dt>Series</dt><dd>{stats?.series ?? 0}</dd></div>
          {showMaterials ? <div><dt>{materialsLabel}</dt><dd>{stats?.materials ?? 0}</dd></div> : null}
        </dl>
      </section>
    </div>
  );
}
