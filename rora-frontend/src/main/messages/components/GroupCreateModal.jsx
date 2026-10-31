import toast from 'react-hot-toast';
import { unusableFileError, unusableFileCode, unusableFileMessage } from '../../../platform/mediaRefusal.js';
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
import useDismissLayer from "../../../platform/useDismissLayer.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, Search, Users, X } from "lucide-react";
import axios from "../../../axios.jsx";
import { MobileBottomSheet } from "../../mobile/MobileOverlayPrimitives.jsx";

const TITLE_MAX = 80;
const DESCRIPTION_MAX = 300;

/**
 * Create a group.
 *
 * Everything a group needs to exist is collected here in one pass — name,
 * picture, description, members — because the old inline rail panel could only
 * fit a name and a chip grid, and a group created that way arrived nameless
 * and faceless in everyone else's list.
 *
 * There is no invitation to accept. Only the creator's own friends can be
 * added, so the group simply appears in their message list; asking a friend to
 * approve a group chat with a friend is a step that answers nothing.
 */
export default function GroupCreateModal({ open, contacts = [], onClose, onCreated, mobileMode = false }) {
  // The phone sheet registers itself; the centred modal registers here.
  useDismissLayer(Boolean(open) && !mobileMode, onClose);
  const fileRef = useRef(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);

  // A new opening starts a fresh draft. Keep the closing content and height
  // intact while the phone sheet plays its exit animation.
  useEffect(() => {
    if (!open) return;
    setExpanded(false);
    setTitle("");
    setDescription("");
    setQuery("");
    setSelected([]);
    setAvatarFile(null);
    setError("");
    setAvatarPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return "";
    });
  }, [open]);

  // The object URL outlives the component unless it is explicitly released.
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const filtered = useMemo(() => {
    const needle = String(query || "").trim().toLowerCase();
    if (!needle) return contacts;
    return contacts.filter((contact) => (
      `${contact.username || ""} ${contact.name || ""}`.toLowerCase().includes(needle)
    ));
  }, [contacts, query]);

  const toggle = useCallback((contactId) => {
    setSelected((prev) => (
      prev.includes(contactId) ? prev.filter((id) => id !== contactId) : [...prev, contactId]
    ));
  }, []);

  const pickAvatar = useCallback((event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\//i.test(file.type)) {
      setError("Pick an image for the group picture.");
      return;
    }
    setError("");
    setAvatarFile(file);
    setAvatarPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
  }, []);

  const canCreate = String(title).trim().length > 0 && selected.length >= 1 && !busy;

  const submit = async () => {
    if (!canCreate) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("title", String(title).trim());
      if (String(description).trim()) form.append("description", String(description).trim());
      form.append("participantUserIds", JSON.stringify(selected));
      if (avatarFile) form.append("avatar", avatarFile);

      const res = await axios.post("/rora/main/messages/group", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (unusableFileCode(res.data?.avatar?.admission?.reasonCode)) toast.error(unusableFileMessage(res.data.avatar.admission.reasonCode));
      await onCreated?.(res.data?.threadId || res.data?.thread?.id || null);
    } catch (err) {
      if (unusableFileError(err)) {
        setAvatarFile(null);
        setAvatarPreview(current => { if (current) URL.revokeObjectURL(current); return ''; });
        setError(unusableFileMessage(err.response.data.code));
      } else setError(err?.response?.data?.message || "Could not create the group.");
    } finally {
      setBusy(false);
    }
  };

  if (!open && !mobileMode) return null;

  const card = (
      <div
        className="rora-mod-card main-group-modal"
        onMouseDown={(event) => event.stopPropagation()}
        onFocusCapture={(event) => {
          if (mobileMode && event.target.matches("input:not([type=file]), textarea")) setExpanded(true);
        }}
      >
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy">
            <h3>New group</h3>
            <p>Only your friends can be added</p>
          </div>
          <button type="button" className="rora-mod-close" onClick={onClose} aria-label="Close" disabled={busy}>
            <X size={16} />
          </button>
        </header>

        <div className="rora-mod-body">
          <div className="main-group-identity">
            <button
              type="button"
              className="main-group-avatar-picker"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              aria-label="Choose a group picture"
            >
              {avatarPreview ? (
                <img src={avatarPreview} alt="" />
              ) : (
                <span className="main-group-avatar-empty"><Users size={20} aria-hidden="true" /></span>
              )}
              <span className="main-group-avatar-badge" aria-hidden="true"><Camera size={13} /></span>
            </button>
            <NativeFileInput ref={fileRef} type="file" accept="image/*" onChange={pickAvatar} hidden />

            <label className="rora-mod-field main-group-name-field">
              <span>Group name</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value.slice(0, TITLE_MAX))}
                placeholder="Name this group"
                maxLength={TITLE_MAX}
                disabled={busy}
                autoFocus={!mobileMode}
              />
            </label>
          </div>

          <label className="rora-mod-field">
            <span>Description (optional)</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value.slice(0, DESCRIPTION_MAX))}
              rows={2}
              maxLength={DESCRIPTION_MAX}
              placeholder="What's this group for?"
              disabled={busy}
            />
          </label>

          <div className="main-group-picker">
            <div className="main-group-picker-head">
              <span>Add friends{selected.length ? ` · ${selected.length} selected` : ""}</span>
              <div className="main-group-search">
                <Search size={13} aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search friends"
                  disabled={busy}
                />
              </div>
            </div>

            <div className="main-group-picker-list">
              {filtered.length === 0 ? (
                <p className="main-group-picker-empty">
                  {contacts.length === 0 ? "Add some friends first — groups are built from your friend list." : "No friends match that."}
                </p>
              ) : filtered.map((contact) => {
                const on = selected.includes(contact.id);
                return (
                  <button
                    key={contact.id}
                    type="button"
                    className={`main-group-picker-row${on ? " is-on" : ""}`}
                    onClick={() => toggle(contact.id)}
                    disabled={busy}
                    aria-pressed={on}
                  >
                    {contact.pfp ? (
                      <img src={contact.pfp} alt="" className="main-group-picker-avatar" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="main-group-picker-avatar is-fallback">
                        {String(contact.name || contact.username || "U").charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="main-group-picker-copy">
                      <strong>{contact.name || contact.username}</strong>
                      {contact.username ? <small>@{contact.username}</small> : null}
                    </span>
                    <span className="main-group-picker-check" aria-hidden="true">{on ? <Check size={13} /> : null}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {error ? <p className="rora-mod-error">{error}</p> : null}
        </div>

        <footer className="rora-mod-foot">
          <button type="button" className="rora-mod-btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="rora-mod-btn is-primary" onClick={submit} disabled={!canCreate}>
            {busy ? "Creating…" : "Create group"}
          </button>
        </footer>
      </div>
  );

  if (mobileMode) {
    return (
      <MobileBottomSheet
        open={open}
        className="main-messages-action-sheet main-group-create-sheet"
        title="New group"
        kicker="Only your friends can be added"
        expandable
        expanded={expanded}
        onExpandedChange={setExpanded}
        dismissible={!busy}
        onClose={onClose}
        labelledBy="main-group-create-sheet-title"
      >
        {card}
      </MobileBottomSheet>
    );
  }

  return (
    <div className="rora-mod-overlay" role="dialog" aria-modal="true" aria-label="Create a group"
      onMouseDown={event => { if (event.target === event.currentTarget && !busy && !title.trim() && !description.trim() && !avatarFile && !selected.length) onClose(); }}>
      {card}
    </div>
  );
}
