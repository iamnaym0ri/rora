import { unusableFileError, unusableFileMessage } from '../../../platform/mediaRefusal.js';
import NativeFileInput from "../../../platform/NativeFileInput.jsx";
import useDismissLayer from "../../../platform/useDismissLayer.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Camera,
  Check,
  Crown,
  LogOut,
  Pencil,
  Search,
  Shield,
  ShieldOff,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import axios from "../../../axios.jsx";
import { MobileBottomSheet } from "../../mobile/MobileOverlayPrimitives.jsx";

const TITLE_MAX = 80;
const DESCRIPTION_MAX = 300;

const ROLE_LABEL = { owner: "Owner", admin: "Admin", member: "Member" };

/**
 * The group overlay. One component, two very different surfaces.
 *
 * A MEMBER sees what the group is and who is in it, and can leave. An OWNER or
 * ADMIN additionally gets the controls that change it. The split is by the
 * viewer's role rather than by two separate components because the shared half
 * — identity, member list, leave — is most of the screen, and duplicating it
 * is how the two drift apart.
 *
 * The server is the authority on all of this. `viewerRole` arrives from the
 * same read that renders the list, so a demoted admin loses the controls on
 * the next open rather than keeping a stale client-side capability.
 */
export default function GroupManageModal({ open, threadId, viewerId, onClose, onLeft, onChanged, mobileMode = false }) {
  // The phone sheet registers itself; the centred modal registers here.
  useDismissLayer(Boolean(open) && !mobileMode, onClose);
  const fileRef = useRef(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const [view, setView] = useState("overview"); // overview | edit | invite | transfer | leave
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");

  const [contacts, setContacts] = useState([]);
  const [inviteQuery, setInviteQuery] = useState("");
  const [inviteSelected, setInviteSelected] = useState([]);
  const [transferTo, setTransferTo] = useState(null);

  const load = useCallback(async () => {
    if (!threadId) return;
    setLoading(true);
    setError("");
    try {
      const res = await axios.get(`/rora/main/messages/threads/${threadId}/group`);
      const next = res.data?.thread || null;
      setDetail(next);
      setTitle(next?.title || "");
      setDescription(next?.description || "");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load this group.");
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [threadId]);

  useEffect(() => {
    if (!open) {
      setView("overview");
      setInviteSelected([]);
      setInviteQuery("");
      setTransferTo(null);
      setAvatarFile(null);
      setError("");
      setAvatarPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return "";
      });
      return;
    }
    void load();
  }, [open, load]);

  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  // Only fetched when the invite view is actually opened — a member who never
  // touches it should not pay for the friend list.
  useEffect(() => {
    if (view !== "invite" || contacts.length > 0) return;
    axios.get("/rora/main/messages/contacts")
      .then((res) => setContacts(Array.isArray(res.data?.contacts) ? res.data.contacts : []))
      .catch(() => setContacts([]));
  }, [view, contacts.length]);

  const viewerRole = detail?.viewerRole || "member";
  const canGovern = viewerRole === "owner" || viewerRole === "admin";
  const isOwner = viewerRole === "owner";
  // Memoised because two useMemos depend on it: a fresh `[]` every render
  // would recompute both on every keystroke in the search field.
  const members = useMemo(() => detail?.members || [], [detail?.members]);
  const otherMembers = useMemo(
    () => members.filter((member) => Number(member.userId) !== Number(viewerId)),
    [members, viewerId]
  );

  const invitable = useMemo(() => {
    const seated = new Set(members.map((member) => Number(member.userId)));
    const needle = String(inviteQuery || "").trim().toLowerCase();
    return contacts
      .filter((contact) => !seated.has(Number(contact.id)))
      .filter((contact) => !needle || `${contact.username || ""} ${contact.name || ""}`.toLowerCase().includes(needle));
  }, [contacts, members, inviteQuery]);

  const refresh = useCallback((next) => {
    if (next) {
      setDetail(next);
      setTitle(next.title || "");
      setDescription(next.description || "");
    }
    onChanged?.();
  }, [onChanged]);

  const run = async (key, fn) => {
    setBusy(key);
    setError("");
    try {
      await fn();
    } catch (err) {
      if (unusableFileError(err)) {
        setAvatarFile(null);
        setAvatarPreview(current => { if (current) URL.revokeObjectURL(current); return ''; });
        // Q10: metadata may already be committed when only the avatar is refused.
        // Re-read once; never replay the multipart write or imply a rollback.
        if (key === 'edit') {
          try {
            const res = await axios.get(`/rora/main/messages/threads/${threadId}/group`);
            // Refresh canonical membership/metadata without replacing the
            // entered text: the avatar refusal does not decide its outcome.
            if (res.data?.thread) setDetail(res.data.thread);
            onChanged?.();
          } catch { onChanged?.(); /* keep the entered metadata for a later read */ }
        }
        setError(unusableFileMessage(err.response.data.code));
      } else setError(err?.response?.data?.message || "That didn't go through.");
    } finally {
      setBusy("");
    }
  };

  const saveDetails = () => run("edit", async () => {
    const form = new FormData();
    form.append("title", String(title).trim());
    form.append("description", String(description).trim());
    if (avatarFile) form.append("avatar", avatarFile);
    const res = await axios.patch(`/rora/main/messages/threads/${threadId}/group`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    setAvatarFile(null);
    setAvatarPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return "";
    });
    refresh(res.data?.thread);
    setView("overview");
  });

  const invite = () => run("invite", async () => {
    const res = await axios.post(`/rora/main/messages/threads/${threadId}/members`, { userIds: inviteSelected });
    setInviteSelected([]);
    refresh(res.data?.thread);
    setView("overview");
  });

  const setRole = (memberId, role) => run(`role-${memberId}`, async () => {
    const res = await axios.post(`/rora/main/messages/threads/${threadId}/members/${memberId}/role`, { role });
    refresh(res.data?.thread);
  });

  const transfer = () => run("transfer", async () => {
    const res = await axios.post(`/rora/main/messages/threads/${threadId}/transfer`, { userId: transferTo });
    setTransferTo(null);
    refresh(res.data?.thread);
    setView("overview");
  });

  const leave = (transferToUserId = null) => run("leave", async () => {
    await axios.post(`/rora/main/messages/threads/${threadId}/leave`,
      transferToUserId ? { transferToUserId } : {});
    await onLeft?.();
  });

  const pickAvatar = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !/^image\//i.test(file.type)) return;
    setAvatarFile(file);
    setAvatarPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
  };

  if (!open && !mobileMode) return null;

  const heading = {
    overview: detail?.title || "Group",
    edit: "Edit group",
    invite: "Add friends",
    transfer: "Transfer ownership",
    leave: "Leave group",
  }[view];

  const card = (
      <div className={`rora-mod-card main-group-modal is-view-${view}`} onMouseDown={(event) => event.stopPropagation()}>
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy">
            <h3>{heading}</h3>
            <p>{view === "overview" ? `${members.length} member${members.length === 1 ? "" : "s"}` : detail?.title || ""}</p>
          </div>
          <button type="button" className="rora-mod-close" onClick={onClose} aria-label="Close" disabled={!!busy}>
            <X size={16} />
          </button>
        </header>

        <div className="rora-mod-body" key={view}>
          {loading ? (
            <p className="main-group-picker-empty">Loading…</p>
          ) : !detail ? (
            <p className="rora-mod-error">{error || "This group is unavailable."}</p>
          ) : view === "overview" ? (
            <>
              <div className="main-group-identity is-readonly">
                {detail.avatarUrl ? (
                  <img src={detail.avatarUrl} alt="" className="main-group-avatar-view" referrerPolicy="no-referrer" />
                ) : (
                  <span className="main-group-avatar-view is-fallback"><Users size={22} aria-hidden="true" /></span>
                )}
                <div className="main-group-identity-copy">
                  <strong>{detail.title}</strong>
                  {detail.description ? <p>{detail.description}</p> : <p className="is-muted">No description yet.</p>}
                </div>
              </div>

              <div className="main-group-members">
                <span className="main-group-section-label">Members</span>
                {members.map((member) => {
                  const isSelf = Number(member.userId) === Number(viewerId);
                  return (
                    <div key={member.userId} className="main-group-member-row">
                      {member.pfp ? (
                        <img src={member.pfp} alt="" className="main-group-picker-avatar" referrerPolicy="no-referrer" />
                      ) : (
                        <span className="main-group-picker-avatar is-fallback">
                          {String(member.name || member.username || "U").charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="main-group-picker-copy">
                        <strong>{member.name || member.username}{isSelf ? " (you)" : ""}</strong>
                        {member.username ? <small>@{member.username}</small> : null}
                      </span>
                      <span className={`main-group-role is-${member.role}`}>
                        {member.role === "owner" ? <Crown size={11} aria-hidden="true" /> : null}
                        {member.role === "admin" ? <Shield size={11} aria-hidden="true" /> : null}
                        {ROLE_LABEL[member.role] || "Member"}
                      </span>
                      {isOwner && !isSelf ? (
                        <button
                          type="button"
                          className="main-group-role-btn"
                          disabled={busy === `role-${member.userId}`}
                          onClick={() => setRole(member.userId, member.role === "admin" ? "member" : "admin")}
                          title={member.role === "admin" ? "Remove admin" : "Make admin"}
                          aria-label={member.role === "admin" ? `Remove admin from ${member.name || member.username}` : `Make ${member.name || member.username} an admin`}
                        >
                          {member.role === "admin" ? <ShieldOff size={13} /> : <Shield size={13} />}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="main-group-actions">
                {canGovern ? (
                  <>
                    <button type="button" className="main-group-action" onClick={() => setView("edit")}>
                      <Pencil size={14} aria-hidden="true" /> Edit group details
                    </button>
                    <button type="button" className="main-group-action" onClick={() => setView("invite")}>
                      <UserPlus size={14} aria-hidden="true" /> Invite more friends
                    </button>
                  </>
                ) : null}
                {isOwner && otherMembers.length > 0 ? (
                  <button type="button" className="main-group-action" onClick={() => setView("transfer")}>
                    <ArrowLeftRight size={14} aria-hidden="true" /> Transfer ownership
                  </button>
                ) : null}
                <button type="button" className="main-group-action is-danger" onClick={() => setView("leave")}>
                  <LogOut size={14} aria-hidden="true" /> Leave group
                </button>
              </div>
            </>
          ) : view === "edit" ? (
            <>
              <div className="main-group-identity">
                <button type="button" className="main-group-avatar-picker" onClick={() => fileRef.current?.click()} disabled={!!busy} aria-label="Change group picture">
                  {avatarPreview || detail.avatarUrl ? (
                    <img src={avatarPreview || detail.avatarUrl} alt="" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="main-group-avatar-empty"><Users size={20} aria-hidden="true" /></span>
                  )}
                  <span className="main-group-avatar-badge" aria-hidden="true"><Camera size={13} /></span>
                </button>
                <NativeFileInput ref={fileRef} type="file" accept="image/*" onChange={pickAvatar} hidden />
                <label className="rora-mod-field main-group-name-field">
                  <span>Group name</span>
                  <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, TITLE_MAX))} maxLength={TITLE_MAX} disabled={!!busy} />
                </label>
              </div>
              <label className="rora-mod-field">
                <span>Description</span>
                <textarea value={description} onChange={(e) => setDescription(e.target.value.slice(0, DESCRIPTION_MAX))} rows={3} maxLength={DESCRIPTION_MAX} disabled={!!busy} />
              </label>
            </>
          ) : view === "invite" ? (
            <div className="main-group-picker">
              <div className="main-group-picker-head">
                <span>Your friends{inviteSelected.length ? ` · ${inviteSelected.length} selected` : ""}</span>
                <div className="main-group-search">
                  <Search size={13} aria-hidden="true" />
                  <input value={inviteQuery} onChange={(e) => setInviteQuery(e.target.value)} placeholder="Search friends" disabled={!!busy} />
                </div>
              </div>
              <div className="main-group-picker-list">
                {invitable.length === 0 ? (
                  <p className="main-group-picker-empty">Everyone you're friends with is already here.</p>
                ) : invitable.map((contact) => {
                  const on = inviteSelected.includes(contact.id);
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      className={`main-group-picker-row${on ? " is-on" : ""}`}
                      onClick={() => setInviteSelected((prev) => (on ? prev.filter((id) => id !== contact.id) : [...prev, contact.id]))}
                      disabled={!!busy}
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
          ) : view === "transfer" ? (
            <>
              <p className="rora-mod-lede">Pick who takes the group. You stay in it as an admin.</p>
              <div className="main-group-picker-list">
                {otherMembers.map((member) => (
                  <button
                    key={member.userId}
                    type="button"
                    className={`main-group-picker-row${transferTo === member.userId ? " is-on" : ""}`}
                    onClick={() => setTransferTo(member.userId)}
                    disabled={!!busy}
                    aria-pressed={transferTo === member.userId}
                  >
                    {member.pfp ? (
                      <img src={member.pfp} alt="" className="main-group-picker-avatar" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="main-group-picker-avatar is-fallback">
                        {String(member.name || member.username || "U").charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="main-group-picker-copy">
                      <strong>{member.name || member.username}</strong>
                      <small>{ROLE_LABEL[member.role] || "Member"}</small>
                    </span>
                    <span className="main-group-picker-check" aria-hidden="true">{transferTo === member.userId ? <Check size={13} /> : null}</span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <ul className="rora-mod-consequences">
                <li><Check size={13} aria-hidden="true" /><span>The group leaves your message list.</span></li>
                <li><Check size={13} aria-hidden="true" /><span>To come back, an owner or admin who's your friend has to add you.</span></li>
                {isOwner && otherMembers.length > 0 ? (
                  <li>
                    <Check size={13} aria-hidden="true" />
                    <span>You own this group. If you don't pick a successor, an admin takes it — or a member if there are no admins. They'll be told.</span>
                  </li>
                ) : null}
                {otherMembers.length === 0 ? (
                  <li><Check size={13} aria-hidden="true" /><span>You're the last one here, so the group and its whole history are deleted.</span></li>
                ) : null}
              </ul>

              {isOwner && otherMembers.length > 0 ? (
                <div className="main-group-picker">
                  <div className="main-group-picker-head"><span>Hand it to someone (optional)</span></div>
                  <div className="main-group-picker-list">
                    {otherMembers.map((member) => (
                      <button
                        key={member.userId}
                        type="button"
                        className={`main-group-picker-row${transferTo === member.userId ? " is-on" : ""}`}
                        onClick={() => setTransferTo((prev) => (prev === member.userId ? null : member.userId))}
                        disabled={!!busy}
                        aria-pressed={transferTo === member.userId}
                      >
                        {member.pfp ? (
                          <img src={member.pfp} alt="" className="main-group-picker-avatar" referrerPolicy="no-referrer" />
                        ) : (
                          <span className="main-group-picker-avatar is-fallback">
                            {String(member.name || member.username || "U").charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="main-group-picker-copy">
                          <strong>{member.name || member.username}</strong>
                          <small>{ROLE_LABEL[member.role] || "Member"}</small>
                        </span>
                        <span className="main-group-picker-check" aria-hidden="true">{transferTo === member.userId ? <Check size={13} /> : null}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}

          {error && detail ? <p className="rora-mod-error">{error}</p> : null}
        </div>

        <footer className="rora-mod-foot">
          {view === "overview" ? (
            <button type="button" className="rora-mod-btn is-primary" onClick={onClose}>Done</button>
          ) : (
            <>
              <button type="button" className="rora-mod-btn" onClick={() => setView("overview")} disabled={!!busy}>Back</button>
              {view === "edit" ? (
                <button type="button" className="rora-mod-btn is-primary" onClick={saveDetails} disabled={!!busy || !String(title).trim()}>
                  {busy === "edit" ? "Saving…" : "Save changes"}
                </button>
              ) : null}
              {view === "invite" ? (
                <button type="button" className="rora-mod-btn is-primary" onClick={invite} disabled={!!busy || inviteSelected.length === 0}>
                  {busy === "invite" ? "Adding…" : `Add ${inviteSelected.length || ""}`.trim()}
                </button>
              ) : null}
              {view === "transfer" ? (
                <button type="button" className="rora-mod-btn is-primary" onClick={transfer} disabled={!!busy || !transferTo}>
                  {busy === "transfer" ? "Transferring…" : "Transfer"}
                </button>
              ) : null}
              {view === "leave" ? (
                <button type="button" className="rora-mod-btn is-primary is-danger" onClick={() => leave(transferTo)} disabled={!!busy}>
                  {busy === "leave" ? "Leaving…" : "Leave group"}
                </button>
              ) : null}
            </>
          )}
        </footer>
      </div>
  );

  if (mobileMode) {
    return (
      <MobileBottomSheet
        open={open}
        className={`main-messages-action-sheet main-group-action-sheet is-view-${view}`}
        title={heading}
        kicker="Group"
        onClose={onClose}
        labelledBy="main-group-mobile-sheet-title"
      >
        {card}
      </MobileBottomSheet>
    );
  }

  return (
    <div className="rora-mod-overlay" role="dialog" aria-modal="true" aria-label="Group details"
      onMouseDown={event => {
        if (event.target !== event.currentTarget || busy || view === 'leave' || view === 'transfer') return;
        if (view === 'edit' && (title !== (detail?.title || '') || description !== (detail?.description || '') || avatarFile)) return;
        onClose();
      }}>
      {card}
    </div>
  );
}
