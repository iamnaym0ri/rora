// Release 2.2.17, owner item 17: "Remove rooms from aesthetic verse entirely please, the message section is just for
// DMs in the aesthetic verse, no rooms or aesthetic rooms, turn that code off meaning that dm or rooms picker gets
// removed."
//
// One switch for the Aesthetic phone. With it off, no route can open a room: the Messages tab has no DMs/Rooms
// picker, no room list and no swipe between them, a room intent (OPEN_CHAT_ROOM / ENTER_CHAT_ROOM, for example an
// old notification) opens the DM inbox instead, and the shell never treats a stale room route as an open detail (it
// would otherwise make the content inert with nothing on top of it). The room code stays in place, switched off.
export const AESTHETIC_ROOMS_ENABLED = false;

/** True when routeState describes an open room (only possible while rooms are on). */
export function isAestheticRoomRoute(routeState) {
  if (!AESTHETIC_ROOMS_ENABLED) return false;
  if (routeState?.chatMode === "room") return true;
  if (Number(routeState?.activeRoomId || 0) > 0) return true;
  const key = String(routeState?.activeRoomKey || "").trim();
  return key.length > 0 && key !== "__pm__";
}
