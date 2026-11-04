import ResourceImageViewer from "../../../../components/media/ResourceImageViewer.jsx";
import InfoLink from '../../../../pages/legal/InfoLink.jsx';
import { READER_PROFILE_FIELDS } from '../readerProfileReview.js';
import ProtectedImage from "../../../../components/media/ProtectedImage.jsx";
// Reader — the ONE overlay set, shared by every layout root.
//
// Every Reader modal surface (discard guard, destructive confirmation, archive
// identity editor, curator editor, member/own profile, text note) renders here,
// through the single `ReaderDialog` contract. It is authored once and mounted
// once: the host builds this node and each root renders it as a DIRECT CHILD of
// its own `.rd` element, because `ReaderDialog` makes the archive inert by
// walking the scrim's sibling elements — a deeper mount point would leave part
// of the archive reachable behind an open dialog.
//
// It holds no authority: every capability flag and every mutation it calls comes
// from the one Reader runtime mounted above layout resolution.

import { ExternalLink, Loader2, PenLine, Plus, X, Check } from "lucide-react";

import ReaderDialog from "../ReaderDialog.jsx";
import { READER_CURATOR_LIMITS } from "../useReaderRuntime.js";
import { ReaderAvatarEditor, linkHost, readerAvatarSrc } from "./ReaderParts.jsx";
// A curator note is one sentence: it has to read whole in the phone archive's
// notes box beside the title (owner, 23 Oct).
const READER_NOTE_MAX = 90;

export default function ReaderOverlays({ presentation, actions, works, verseTitle }) {
  const { discard, confirmAction, identityEditor, curatorEditor, profileOverlay, profileReview, textNote } = presentation;

  const profileLocked = Boolean(profileOverlay?.busy || profileReview?.pending);

  return (
    <>
      {presentation.resourceImage && <ResourceImageViewer {...presentation.resourceImage} />}
      {discard ? (
        <ReaderDialog title="Discard unsaved work?" role="alertdialog" onClose={actions.cancelDiscard}>
          <p>{discard.reason}</p>
          <div className="rd-cactions">
            <button type="button" className="rd-btn" data-reader-autofocus onClick={actions.cancelDiscard}>Keep draft</button>
            <span className="sp" />
            <button type="button" className="rd-btn danger" onClick={actions.confirmDiscard}>Discard draft</button>
          </div>
        </ReaderDialog>
      ) : null}

      {confirmAction ? (
        <ReaderDialog title={confirmAction.title} role="alertdialog" onClose={actions.cancelConfirm}>
          <p>{confirmAction.message}</p>
          <div className="rd-cactions">
            <button type="button" className="rd-btn" onClick={actions.cancelConfirm}><X className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">Cancel</span></button>
            <span className="sp" />
            <button type="button" className={`rd-btn ${confirmAction.danger ? "danger" : "primary"}`} data-reader-autofocus onClick={actions.acceptConfirm}>
              {confirmAction.confirmLabel}
            </button>
          </div>
        </ReaderDialog>
      ) : null}

      {identityEditor ? (
        <ReaderDialog title="Edit archive identity" onClose={actions.closeIdentityEditor}
          closeDisabled={identityEditor.busy} describedById={identityEditor.error ? "rd-identity-error" : null}>
          {/* The separation is stated in the UI, not left for an owner to
              discover: this flow edits the archive, never the Verse. */}
          <p className="rd-cmsg warn" role="note">
            This changes how the archive presents itself. The Verse is still called
            “{verseTitle}” everywhere else, and renaming it is a separate action in the
            Command Panel.
          </p>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-identity-title">Archive display name</label>
            <input id="rd-identity-title" className="rd-cinput" maxLength={120} data-reader-autofocus
              value={identityEditor.title} disabled={identityEditor.busy}
              onChange={(event) => actions.setIdentityEditor({ ...identityEditor, title: event.target.value })} />
          </div>
          <fieldset className="rd-cattach">
            {/* One sentence each, so a note reads whole in the phone's notes box (owner, 23 Oct). */}
            <legend className="cl">Notes <span className="opt">up to 7, one sentence each</span></legend>
            {(identityEditor.notes || []).map((note, index) => (
              <div className="rd-clinkrow" key={note.id || index}>
                <textarea className="rd-cinput" maxLength={READER_NOTE_MAX} value={note.text} disabled={identityEditor.busy}
                  aria-label={`Note ${index + 1}`}
                  onChange={(event) => actions.setIdentityEditor({ ...identityEditor,
                    notes: identityEditor.notes.map((row, i) => i === index ? { ...row, text: event.target.value } : row),
                  })} />
                <button type="button" className="rd-iconbtn" aria-label={`Remove note ${index + 1}`}
                  onClick={() => actions.setIdentityEditor({ ...identityEditor, notes: identityEditor.notes.filter((_, i) => i !== index) })}>
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
            {(identityEditor.notes || []).length < 7 ? (
              <button type="button" className="rd-ghostbtn" onClick={() => actions.setIdentityEditor({
                ...identityEditor, notes: [...(identityEditor.notes || []), { id: null, text: "" }],
              })}><Plus size={13} aria-hidden="true" /><span className="rd-utility-label">Add note</span></button>
            ) : null}
          </fieldset>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-identity-desc">Archive description</label>
            <textarea id="rd-identity-desc" className="rd-cinput abstract" maxLength={300}
              value={identityEditor.description} disabled={identityEditor.busy}
              onChange={(event) => actions.setIdentityEditor({ ...identityEditor, description: event.target.value })} />
          </div>
          {identityEditor.error ? <p className="rd-cmsg" id="rd-identity-error" role="alert">{identityEditor.error}</p> : null}
          <div className="rd-cactions">
            <button type="button" className="rd-btn" disabled={identityEditor.busy}
              onClick={actions.closeIdentityEditor}><X className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">Cancel</span></button>
            <span className="sp" />
            <button type="button" className="rd-btn primary" disabled={identityEditor.busy}
              aria-busy={identityEditor.busy || undefined} onClick={actions.saveIdentity}>
              {identityEditor.busy ? <Loader2 size={15} className="rd-skel-spin" aria-hidden="true" /> : null}
              <Check className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">{identityEditor.busy ? "Saving…" : "Save identity"}</span>
            </button>
          </div>
        </ReaderDialog>
      ) : null}

      {curatorEditor ? (
        <ReaderDialog title="Edit curator profile" onClose={actions.closeCuratorEditor}
          closeDisabled={curatorEditor.busy || curatorEditor.avatarBusy} describedById={curatorEditor.error ? "rd-curator-error" : null}>
          {/* A different durable owner from archive identity, and the copy says
              so: this is the curator's own Verse profile, not archive content. */}
          <p className="rd-cmsg warn" role="note">
            This is your curator profile in this Verse. It is separate from the archive’s
            own name and description.
          </p>
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-curator-name">Display name</label>
            <input id="rd-curator-name" className="rd-cinput" maxLength={READER_CURATOR_LIMITS.displayName}
              data-reader-autofocus value={curatorEditor.displayName} disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              onChange={(event) => actions.setCuratorEditor({ ...curatorEditor, displayName: event.target.value })} />
          </div>
          <ReaderAvatarEditor id="rd-curator-avatar" name={curatorEditor.displayName}
            avatar={curatorEditor.avatar} busy={curatorEditor.avatarBusy} disabled={curatorEditor.busy}
            onSelect={actions.selectCuratorAvatar} onRemove={actions.removeCuratorAvatar} />
          <div className="rd-cfield">
            <label className="cl" htmlFor="rd-curator-bio">
              Biography <span className="opt">{String(curatorEditor.bio || "").length}/{READER_CURATOR_LIMITS.bio}</span>
            </label>
            <textarea id="rd-curator-bio" className="rd-cinput abstract" maxLength={READER_CURATOR_LIMITS.bio}
              value={curatorEditor.bio} disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              onChange={(event) => actions.setCuratorEditor({ ...curatorEditor, bio: event.target.value })} />
          </div>
          <fieldset className="rd-cattach">
            <legend className="cl">
              Links <span className="opt">up to {READER_CURATOR_LIMITS.links}</span>
            </legend>
            {(curatorEditor.links || []).map((link, index) => (
              <div className="rd-clinkrow" key={index}>
                <div className="lbf">
                  <label className="rd-sr" htmlFor={`rd-curator-link-label-${index}`}>Label for link {index + 1}</label>
                  <input id={`rd-curator-link-label-${index}`} className="rd-cinput" placeholder="Label"
                    maxLength={READER_CURATOR_LIMITS.linkLabel} value={link.label} disabled={curatorEditor.busy}
                    onChange={(event) => actions.setCuratorEditor({
                      ...curatorEditor,
                      links: curatorEditor.links.map((row, i) => i === index ? { ...row, label: event.target.value } : row),
                    })} />
                </div>
                <div className="urf">
                  <label className="rd-sr" htmlFor={`rd-curator-link-url-${index}`}>Web address for link {index + 1}</label>
                  <input id={`rd-curator-link-url-${index}`} className="rd-cinput" placeholder="https://…"
                    inputMode="url" maxLength={300} value={link.url} disabled={curatorEditor.busy}
                    onChange={(event) => actions.setCuratorEditor({
                      ...curatorEditor,
                      links: curatorEditor.links.map((row, i) => i === index ? { ...row, url: event.target.value } : row),
                    })} />
                </div>
                <button type="button" className="rd-iconbtn" disabled={curatorEditor.busy}
                  aria-label={`Remove link ${index + 1}`}
                  onClick={() => actions.setCuratorEditor({
                    ...curatorEditor, links: curatorEditor.links.filter((_, i) => i !== index),
                  })}>
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            ))}
            {(curatorEditor.links || []).length < READER_CURATOR_LIMITS.links ? (
              <button type="button" className="rd-ghostbtn" disabled={curatorEditor.busy}
                onClick={() => actions.setCuratorEditor({
                  ...curatorEditor, links: [...(curatorEditor.links || []), { label: "", url: "" }],
                })}>
                <Plus size={13} aria-hidden="true" /> Add a link
              </button>
            ) : null}
            <p className="hint">Links open in a new tab. Only web addresses starting with http:// or https:// can be saved.</p>
          </fieldset>
          <fieldset className="rd-cattach">
            <legend className="cl">Favourite works <span className="opt">rank up to 3</span></legend>
            {works.map((work) => {
              const selected = (curatorEditor.favouriteWorkIds || []).includes(work.id);
              return (
                <label className="rd-attach" key={work.id}>
                  <input type="checkbox" checked={selected}
                    disabled={!selected && (curatorEditor.favouriteWorkIds || []).length >= 3}
                    onChange={() => actions.setCuratorEditor({
                      ...curatorEditor,
                      favouriteWorkIds: selected
                        ? curatorEditor.favouriteWorkIds.filter((id) => id !== work.id)
                        : [...curatorEditor.favouriteWorkIds, work.id],
                    })} />
                  <span className="info"><span className="t">{work.title}</span></span>
                  {selected ? <span className="ty">#{curatorEditor.favouriteWorkIds.indexOf(work.id) + 1}</span> : null}
                </label>
              );
            })}
          </fieldset>
          {curatorEditor.error ? <p className="rd-cmsg" id="rd-curator-error" role="alert">{curatorEditor.error}</p> : null}
          {curatorEditor.guidelinesPath ? <InfoLink to="/community-guidelines" target="_blank" rel="noopener noreferrer">Community guidelines (opens separately)</InfoLink> : null}
          <div className="rd-cactions">
            <button type="button" className="rd-btn" disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              onClick={actions.closeCuratorEditor}><X className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">Cancel</span></button>
            <span className="sp" />
            <button type="button" className="rd-btn primary" disabled={curatorEditor.busy || curatorEditor.avatarBusy}
              aria-busy={curatorEditor.busy || undefined} onClick={actions.saveCuratorProfile}>
              {curatorEditor.busy ? <Loader2 size={15} className="rd-skel-spin" aria-hidden="true" /> : null}
              <Check className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">{curatorEditor.busy ? "Saving…" : "Save curator profile"}</span>
            </button>
          </div>
        </ReaderDialog>
      ) : null}

      {profileOverlay ? (
        <ReaderDialog title={profileOverlay.profile?.displayName || "Reader profile"} onClose={actions.closeProfile}
          closeDisabled={profileOverlay.busy || profileOverlay.draft?.avatarBusy}>
          {profileOverlay.loading ? <div className="rd-state">Loading profile…</div> : null}
          {profileOverlay.error ? <p className="rd-cmsg" role="alert">{profileOverlay.error}</p> : null}
          {profileOverlay.canEdit && (profileReview?.pending || profileReview?.review.items.length || profileReview?.review.error || profileOverlay.error) ? (
            <section className="rd-cattach" aria-label="Your Reader profile review">
              {profileReview.pending && !profileReview.review.items.length ? <p role="status">An earlier profile save is not confirmed. Your draft is kept; check status before saving again.</p> : null}
              {profileReview.review.error ? <p role="status">{profileReview.review.error}</p> : null}
              {profileReview.review.items.map(item => <div key={item.heldId}>
                <strong>Your profile change is waiting for review</strong>
                <p>{item.deliveryUnconfirmed ? 'This profile change could not be confirmed. Check status before saving again.' : 'Your profile has not been confirmed as updated.'}</p>
                <p>Waiting for review: {item.heldFields.map(field => READER_PROFILE_FIELDS[field]).join(', ')}.</p>
                <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.text}</p>
                {item.notApplied.length ? <p>Not applied by this review: {item.notApplied.map(field => READER_PROFILE_FIELDS[field]).join(', ')}. Save this separately after review.</p> : null}
              </div>)}
              <p><InfoLink to="/community-guidelines">Community guidelines</InfoLink></p>
              <button type="button" className="rd-btn" disabled={profileOverlay.busy || profileReview.review.loading} onClick={actions.checkProfileSave}>Check profile status</button>
            </section>
          ) : null}
          {profileOverlay.profile && !profileOverlay.editing ? (
            <div className="rd-member-profile">
              <span className="rd-cpfp" aria-hidden="true">{readerAvatarSrc(profileOverlay.profile.avatar)
                ? <ProtectedImage src={readerAvatarSrc(profileOverlay.profile.avatar)} alt="" />
                : String(profileOverlay.profile.displayName || "R").charAt(0)}</span>
              <div><p className="rd-crole">{profileOverlay.profile.role}</p><h2>{profileOverlay.profile.displayName}</h2>
                <p>{profileOverlay.profile.bio || "No biography yet."}</p></div>
              {(profileOverlay.profile.links || []).map((link) => <a key={link.url} href={link.url}
                target="_blank" rel="noopener noreferrer nofollow ugc">{link.label || linkHost(link.url)} <ExternalLink size={12} aria-hidden="true" /></a>)}
              <section className="rd-profile-saves" aria-labelledby="rd-profile-saves-title">
                <h3 id="rd-profile-saves-title">Saved works</h3>
                {(profileOverlay.profile.savedWorks || []).length ? (
                  <ol>
                    {profileOverlay.profile.savedWorks.map((saved) => (
                      <li key={saved.id}>
                        <button type="button" onClick={() => actions.openProfileSavedWork(saved.id)}>
                          <span>{saved.title}</span><small>{saved.topic}</small>
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : <p>No saved works yet.</p>}
              </section>
              {profileOverlay.canEdit ? <button type="button" className="rd-btn" aria-label="Edit profile" onClick={actions.editOpenProfile}>
                <PenLine size={18} aria-hidden="true" /><span className="rd-utility-label">Edit profile</span>
              </button> : null}
            </div>
          ) : null}
          {profileOverlay.editing ? (
            <div className="rd-member-profile-edit">
              <ReaderAvatarEditor id="rd-member-avatar" name={profileOverlay.draft.displayName}
                avatar={profileOverlay.draft.avatar} busy={profileOverlay.draft.avatarBusy} disabled={profileLocked}
                onSelect={actions.selectOpenProfileAvatar} onRemove={actions.removeOpenProfileAvatar} />
              <label className="cl" htmlFor="rd-member-name">Display name</label>
              <input id="rd-member-name" className="rd-cinput" maxLength={80} value={profileOverlay.draft.displayName}
                disabled={profileLocked || profileOverlay.draft.avatarBusy}
                onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft, displayName: event.target.value } })} />
              <label className="cl" htmlFor="rd-member-bio">Biography</label>
              <textarea disabled={profileLocked} id="rd-member-bio" className="rd-cinput" maxLength={400} value={profileOverlay.draft.bio}
                onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft, bio: event.target.value } })} />
              <fieldset disabled={profileLocked} className="rd-cattach"><legend className="cl">Links</legend>
                {(profileOverlay.draft.links || []).map((link, index) => (
                  <div className="rd-clinkrow" key={index}>
                    <input className="rd-cinput" aria-label={`Link ${index + 1} label`} maxLength={48} value={link.label || ""}
                      onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                        links: profileOverlay.draft.links.map((row, i) => i === index ? { ...row, label: event.target.value } : row),
                      } })} />
                    <input className="rd-cinput" aria-label={`Link ${index + 1} address`} maxLength={300} value={link.url || ""}
                      onChange={(event) => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                        links: profileOverlay.draft.links.map((row, i) => i === index ? { ...row, url: event.target.value } : row),
                      } })} />
                    <button type="button" className="rd-iconbtn" aria-label={`Remove link ${index + 1}`}
                      onClick={() => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                        links: profileOverlay.draft.links.filter((_, i) => i !== index),
                      } })}><X size={13} aria-hidden="true" /></button>
                  </div>
                ))}
                {(profileOverlay.draft.links || []).length < 5 ? <button type="button" className="rd-ghostbtn"
                  onClick={() => actions.setProfileOverlay({ ...profileOverlay, draft: { ...profileOverlay.draft,
                    links: [...(profileOverlay.draft.links || []), { label: "", url: "" }],
                  } })}><Plus size={13} aria-hidden="true" /><span className="rd-utility-label">Add link</span></button> : null}
              </fieldset>
              <div className="rd-cactions">
                <button type="button" className="rd-btn" disabled={profileOverlay.busy || profileOverlay.draft.avatarBusy}
                  onClick={actions.cancelOpenProfileEdit}><X className="rd-phone-icon" size={18} aria-hidden="true" /><span className="rd-utility-label">{profileReview?.pending ? "Close editor" : "Cancel"}</span></button>
                <span className="sp" />
                <button type="button" className="rd-btn primary" disabled={profileLocked || profileOverlay.draft.avatarBusy || Boolean(profileReview?.review.items.length) || profileReview?.review.loading || Boolean(profileReview?.review.error)} onClick={actions.saveOpenProfile}>
                  {profileOverlay.busy ? <Loader2 size={18} className="rd-skel-spin rd-phone-icon" aria-hidden="true" /> : <Check className="rd-phone-icon" size={18} aria-hidden="true" />}<span className="rd-utility-label">{profileOverlay.busy ? "Saving…" : "Save profile"}</span>
                </button>
              </div>
            </div>
          ) : null}
        </ReaderDialog>
      ) : null}

      {textNote ? (
        <ReaderDialog title={textNote.title} onClose={actions.closeTextNote} className="rd-note-text">
          <div className="rd-note-text-body">{textNote.body}</div>
        </ReaderDialog>
      ) : null}
    </>
  );
}
