import { roomCreationAllowed } from "../../verses/roomCreationCapability.js";
import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function sortRooms(rooms = []) {
  return [...rooms].sort((left, right) => Number(left?.sort_index || 0) - Number(right?.sort_index || 0));
}

function memberDisplayName(member = {}) {
  return String(member?.display_name || member?.username || `User ${member?.user_id || ""}`).trim();
}

function memberHandle(member = {}) {
  const username = String(member?.username || "").trim().replace(/^@/, "");
  return username ? `@${username}` : `user-${member?.user_id || "member"}`;
}

export default function DiscoverRoomsBlock() {
  const {
    emitIntent,
    verseId,
    verseRooms,
    currentUserRole,
    rawPayload,
    recipeState,
    refreshVerseRooms,
    routeState,
  } = useVerse();

  const isOwner = currentUserRole === "owner";
  const canCreateRooms = isOwner && roomCreationAllowed(rawPayload?.verse?.capabilities, recipeState?.capabilities);
  const rooms = useMemo(() => sortRooms(Array.isArray(verseRooms) ? verseRooms : []), [verseRooms]);
  const [draftName, setDraftName] = useState("");
  const [draftTopic, setDraftTopic] = useState("");
  const [draftPrivate, setDraftPrivate] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [members, setMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [eligibleQuery, setEligibleQuery] = useState("");
  const [eligibleMembers, setEligibleMembers] = useState([]);
  const [eligibleLoading, setEligibleLoading] = useState(false);

  const selectedRoom = useMemo(() => {
    if (selectedRoomId != null) {
      const hit = rooms.find((room) => Number(room?.id) === Number(selectedRoomId));
      if (hit) return hit;
    }
    return rooms[0] || null;
  }, [rooms, selectedRoomId]);

  useEffect(() => {
    if (selectedRoom) {
      setSelectedRoomId(Number(selectedRoom.id));
      return;
    }
    setSelectedRoomId(null);
  }, [selectedRoom?.id]);

  const loadSelectedRoomMembers = useCallback(async (room) => {
    if (!verseId || !room?.id || !isOwner) return;
    if (!room?.is_private) {
      setMembers([]);
      setEligibleMembers([]);
      return;
    }

    setMembersLoading(true);
    try {
      const res = await axios.get(`/verses/${verseId}/rooms/${room.id}/members`);
      setMembers(Array.isArray(res.data?.members) ? res.data.members : []);
      setError("");
    } catch (err) {
      setMembers([]);
      setError(err?.response?.data?.error || "Could not load room members.");
    } finally {
      setMembersLoading(false);
    }
  }, [isOwner, verseId]);

  const loadEligibleMembers = useCallback(async (room, query = "") => {
    if (!verseId || !room?.id || !isOwner || !room?.is_private) return;
    setEligibleLoading(true);
    try {
      const res = await axios.get(`/verses/${verseId}/rooms/${room.id}/eligible-members`, {
        params: { q: query || undefined, limit: 8 },
      });
      setEligibleMembers(Array.isArray(res.data?.members) ? res.data.members : []);
      setError("");
    } catch (err) {
      setEligibleMembers([]);
      setError(err?.response?.data?.error || "Could not load eligible members.");
    } finally {
      setEligibleLoading(false);
    }
  }, [isOwner, verseId]);

  useEffect(() => {
    if (!selectedRoom || !isOwner) return;
    void loadSelectedRoomMembers(selectedRoom);
  }, [isOwner, loadSelectedRoomMembers, selectedRoom]);

  useEffect(() => {
    setEligibleQuery("");
    setEligibleMembers([]);
  }, [selectedRoom?.id]);

  useEffect(() => {
    if (!selectedRoom || !selectedRoom?.is_private || !isOwner) return;
    const timer = setTimeout(() => {
      void loadEligibleMembers(selectedRoom, eligibleQuery.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [eligibleQuery, isOwner, loadEligibleMembers, selectedRoom]);

  const createRoom = async () => {
    if (!canCreateRooms || !verseId || !draftName.trim()) return;
    setBusy(true);
    setError("");
    try {
      await axios.post(`/verses/${verseId}/rooms`, {
        name: draftName.trim(),
        topic: draftTopic.trim(),
        is_private: draftPrivate,
      });
      await refreshVerseRooms?.();
      setDraftName("");
      setDraftTopic("");
      setDraftPrivate(false);
    } catch (err) {
      setError(err?.response?.data?.error || "Could not create the room.");
    } finally {
      setBusy(false);
    }
  };

  const archiveRoom = async (roomId) => {
    if (!isOwner || !verseId || !roomId) return;
    setBusy(true);
    setError("");
    try {
      await axios.delete(`/verses/${verseId}/rooms/${roomId}`);
      await refreshVerseRooms?.();
      setSelectedRoomId(null);
    } catch (err) {
      setError(err?.response?.data?.error || "Could not archive the room.");
    } finally {
      setBusy(false);
    }
  };

  const addMember = async (userId) => {
    if (!isOwner || !verseId || !selectedRoom?.id || !selectedRoom?.is_private || !userId) return;
    setBusy(true);
    setError("");
    try {
      await axios.post(`/verses/${verseId}/rooms/${selectedRoom.id}/members`, { user_id: userId });
      await Promise.all([
        loadSelectedRoomMembers(selectedRoom),
        loadEligibleMembers(selectedRoom, eligibleQuery.trim()),
      ]);
    } catch (err) {
      setError(err?.response?.data?.error || "Could not add this member.");
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (userId) => {
    if (!isOwner || !verseId || !selectedRoom?.id || !selectedRoom?.is_private || !userId) return;
    setBusy(true);
    setError("");
    try {
      await axios.delete(`/verses/${verseId}/rooms/${selectedRoom.id}/members/${userId}`);
      await Promise.all([
        loadSelectedRoomMembers(selectedRoom),
        loadEligibleMembers(selectedRoom, eligibleQuery.trim()),
      ]);
    } catch (err) {
      setError(err?.response?.data?.error || "Could not remove this member.");
    } finally {
      setBusy(false);
    }
  };

  const enterRoom = (room) => {
    emitIntent?.({
      type: "ENTER_CHAT_ROOM",
      from: "DiscoverRoomsBlock",
      payload: { room },
    });
  };

  return (
    <div className="v-roomDiscovery">
      <div className="v-roomDiscovery-head">
        <div>
          <h3>Rooms</h3>
          <p>Switch rooms, shape the structure, and manage private access.</p>
        </div>
      </div>

      {error ? <div className="v-roomDiscovery-error">{error}</div> : null}

      <div className="v-roomDiscovery-shell">
        <div className="v-roomDiscovery-list">
          {rooms.map((room) => {
            const isActiveRoute =
              (routeState?.activeRoomId != null && Number(routeState.activeRoomId) === Number(room?.id)) ||
              (routeState?.activeRoomKey && String(routeState.activeRoomKey) === String(room?.name || ""));
            const isSelected = Number(selectedRoom?.id) === Number(room?.id);
            return (
              <div
                key={room.id || room.name}
                className={`v-roomDiscovery-card${isSelected ? " is-selected" : ""}${isActiveRoute ? " is-active" : ""}`}
              >
                <button type="button" className="v-roomDiscovery-main" onClick={() => setSelectedRoomId(Number(room.id))}>
                  <div className="v-roomDiscovery-top">
                    <strong>{room?.name || "room"}</strong>
                    <span>{room?.is_private ? "private" : "public"}</span>
                  </div>
                  <p>{room?.topic || (room?.is_private ? "Private room for invited verse members." : "Open to every member of the verse.")}</p>
                </button>

                <div className="v-roomDiscovery-actions">
                  <button type="button" onClick={() => enterRoom(room)}>
                    Enter
                  </button>
                  {isOwner ? (
                    <button type="button" onClick={() => archiveRoom(room.id)} disabled={busy}>
                      Archive
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}

          {rooms.length === 0 ? <div className="v-roomDiscovery-empty">No rooms are active yet.</div> : null}
        </div>

        <aside className="v-roomDiscovery-detail">
          {selectedRoom ? (
            <>
              <div className="v-roomDiscovery-detailHead">
                <div>
                  <strong>{selectedRoom.name}</strong>
                  <span>{selectedRoom.is_private ? "Private room" : "Public room"}</span>
                </div>
                <button type="button" className="v-roomDiscovery-submit" onClick={() => enterRoom(selectedRoom)}>
                  Enter room
                </button>
              </div>

              <p className="v-roomDiscovery-detailCopy">
                {selectedRoom.topic || (selectedRoom.is_private ? "Only selected verse members can see this room." : "All verse members can access this room." )}
              </p>

              {!selectedRoom.is_private ? (
                <div className="v-roomDiscovery-note">
                  Public rooms do not have an explicit member list. Entry is open to everyone in the verse.
                </div>
              ) : !isOwner ? (
                <div className="v-roomDiscovery-note">
                  Private-room membership is owner-managed.
                </div>
              ) : (
                <>
                  <div className="v-roomDiscovery-membersBlock">
                    <div className="v-roomDiscovery-membersHead">
                      <strong>Current members</strong>
                      <span>{members.length}</span>
                    </div>
                    {membersLoading ? (
                      <div className="v-roomDiscovery-note">Loading members…</div>
                    ) : members.length === 0 ? (
                      <div className="v-roomDiscovery-note">No explicit members yet.</div>
                    ) : (
                      <div className="v-roomDiscovery-memberList">
                        {members.map((member) => (
                          <div key={`${selectedRoom.id}-${member.user_id}`} className="v-roomDiscovery-memberRow">
                            <div>
                              <strong>{memberDisplayName(member)}</strong>
                              <span>{memberHandle(member)}</span>
                            </div>
                            <button type="button" onClick={() => removeMember(member.user_id)} disabled={busy}>
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="v-roomDiscovery-membersBlock">
                    <div className="v-roomDiscovery-membersHead">
                      <strong>Add verse members</strong>
                      <span>{eligibleLoading ? "…" : eligibleMembers.length}</span>
                    </div>
                    <input
                      className="v-roomDiscovery-input"
                      value={eligibleQuery}
                      onChange={(event) => setEligibleQuery(event.target.value)}
                      placeholder="Search verse members"
                    />
                    <div className="v-roomDiscovery-memberList">
                      {eligibleLoading ? (
                        <div className="v-roomDiscovery-note">Searching members…</div>
                      ) : eligibleMembers.length === 0 ? (
                        <div className="v-roomDiscovery-note">No eligible verse members found.</div>
                      ) : (
                        eligibleMembers.map((member) => (
                          <div key={`eligible-${selectedRoom.id}-${member.user_id}`} className="v-roomDiscovery-memberRow">
                            <div>
                              <strong>{memberDisplayName(member)}</strong>
                              <span>{memberHandle(member)}</span>
                            </div>
                            <button type="button" onClick={() => addMember(member.user_id)} disabled={busy}>
                              Add
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="v-roomDiscovery-empty">Select a room to inspect its access state.</div>
          )}
        </aside>
      </div>

      {canCreateRooms ? (
        <div className="v-roomDiscovery-create">
          <div className="v-roomDiscovery-createHead">Create room</div>
          <input
            className="v-roomDiscovery-input"
            value={draftName}
            onChange={(event) => setDraftName(event.target.value.slice(0, 40))}
            placeholder="Room name"
          />
          <textarea
            className="v-roomDiscovery-textarea"
            value={draftTopic}
            onChange={(event) => setDraftTopic(event.target.value.slice(0, 200))}
            placeholder="Topic"
            rows={3}
          />
          <label className="v-roomDiscovery-toggle">
            <input
              type="checkbox"
              checked={draftPrivate}
              onChange={(event) => setDraftPrivate(event.target.checked)}
            />
            <span>Private room</span>
          </label>
          <button type="button" className="v-roomDiscovery-submit" onClick={createRoom} disabled={busy || !draftName.trim()}>
            {busy ? "Saving…" : "Create room"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
