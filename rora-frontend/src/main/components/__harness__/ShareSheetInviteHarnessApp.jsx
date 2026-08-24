// Verse-invite share sheet — FIXTURE-ONLY harness.
//
// TEST-ONLY. Mounted only by `share-sheet-invite-harness.html`, which is not a
// `vite build` input. It stubs the two network reads the sheet makes (the
// friends list, and the share resolver it must NOT call for an invite) so the
// page renders offline.
//
// It exists to answer the question a unit test cannot: does a Verse invite
// render as an INVITE, or as the post-shaped fallthrough card with an author it
// does not have and engagement counts that mean nothing about a link?

import { useEffect, useMemo, useState } from "react";

import axios from "../../../axios.jsx";
import ShareSheetModal from "../ShareSheetModal.jsx";
import "../../main.css";
import "./shareInviteHarness.css";

const FRIENDS = [
  { userId: 11, username: "mara", displayName: "Mara Okonkwo", profilePicture: "" },
  { userId: 12, username: "devs", displayName: "Devin Salt", profilePicture: "" },
  { userId: 13, username: "kit", displayName: "Kit Alvarez", profilePicture: "" },
];

/**
 * Every request the sheet makes, answered locally. `/api/share/*` deliberately
 * REJECTS: an invite must never reach the share resolver, and a harness that
 * quietly answered it would hide a regression that puts it back.
 */
function installStubTransport(onCall) {
  const realGet = axios.get;
  const realPost = axios.post;

  axios.get = async (url, ...rest) => {
    onCall(`GET ${url}`);
    if (url.startsWith("/rora/main/friends")) return { data: { friends: FRIENDS } };
    if (url.startsWith("/api/share/")) throw new Error("the invite sheet must not call the share resolver");
    return realGet(url, ...rest);
  };
  axios.post = async (url, body, ...rest) => {
    onCall(`POST ${url} ${JSON.stringify(body)}`);
    if (url.includes("/invites")) {
      return { data: { token: "tok", invite_url: "https://rorasocial.com/join/tok", inbox_emitted: true } };
    }
    if (url.startsWith("/api/share/")) throw new Error("the invite sheet must not call the share resolver");
    return realPost(url, body, ...rest);
  };

  return () => { axios.get = realGet; axios.post = realPost; };
}

export default function ShareSheetInviteHarnessApp() {
  const [open, setOpen] = useState(true);
  const [calls, setCalls] = useState([]);
  const [members, setMembers] = useState(24);

  useEffect(() => installStubTransport((line) => {
    setCalls((current) => [line, ...current].slice(0, 10));
  }), []);

  const target = useMemo(() => ({
    type: "verse-invite",
    id: "236",
    title: "Join My Spot on Rora",
    shareHeading: "Invite people to this Verse",
    description: "Anyone with this link can join. It expires in 7 days, and you can revoke it.",
    canonicalUrl: "https://rorasocial.com/join/tok",
    invitePreview: { verseName: "My Spot", memberCount: members, expiresInDays: 7 },
    internalShare: { mode: "verse-invite", verseId: 236, expiresInDays: 7 },
  }), [members]);

  return (
    <div className="main-shell-root ssih-stage" data-role="share-invite-harness">
      <aside className="ssih-controls">
        <h1>Verse invite share sheet — FIXTURE_ONLY</h1>
        <button type="button" onClick={() => setOpen(true)}>Open sheet</button>
        <label>
          <span>Member count</span>
          <select value={String(members)} onChange={(event) => setMembers(event.target.value === "null" ? null : Number(event.target.value))}>
            <option value="24">24</option>
            <option value="1">1</option>
            <option value="0">0</option>
            <option value="null">unknown (null)</option>
          </select>
        </label>
        <div className="ssih-log">
          <strong>Transport calls</strong>
          {calls.length === 0 ? <em>none yet</em> : calls.map((line, index) => <code key={`${line}-${index}`}>{line}</code>)}
        </div>
      </aside>

      <ShareSheetModal open={open} target={target} onClose={() => setOpen(false)} />
    </div>
  );
}
