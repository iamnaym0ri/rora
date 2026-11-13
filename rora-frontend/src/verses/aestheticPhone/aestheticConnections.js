// Release 2.2.18 (owner item 19): "Clicking followers or following should nav to a page where it shows each user per
// row and each row deep linking to their profile, study instagram ... plus any other useful functionalities".
// Pure pieces of the followers / following page, kept free of React and axios so node tests can pin them.

const text = (value) => String(value ?? "").trim();

/** One row as the page shows it. `followerIds` (the viewer's own followers) lets "Follows you" show on own lists. */
export function connectionRow(raw, { followerIds = null, viewerId = null } = {}) {
  const id = text(raw?.id);
  const username = text(raw?.username);
  return {
    id,
    username,
    displayName: text(raw?.displayName || raw?.name) || username || "Member",
    pfp: text(raw?.pfp) || null,
    isFollowing: Boolean(raw?.isFollowing),
    requestPending: Boolean(raw?.requestPending),
    followsYou: Boolean(raw?.followsYou) || Boolean(followerIds && followerIds.has(id)),
    isViewer: Boolean(viewerId) && id === text(viewerId),
  };
}

/**
 * The rows of one tab, in Instagram's order of usefulness: on someone else's list, the people you already follow come
 * first (the server's alphabetical order is kept within each group); your own lists keep the server's order.
 */
export function connectionRows(list, { own = false, followerIds = null, viewerId = null } = {}) {
  const rows = (Array.isArray(list) ? list : []).map((raw) => connectionRow(raw, { followerIds, viewerId })).filter((row) => row.id);
  if (own) return rows;
  const known = rows.filter((row) => row.isFollowing && !row.isViewer);
  const viewer = rows.filter((row) => row.isViewer);
  const rest = rows.filter((row) => !row.isFollowing && !row.isViewer);
  return [...viewer, ...known, ...rest];
}

/** Search over the loaded list: username or display name, any case, ignoring a leading "@". */
export function filterConnections(rows, query) {
  const needle = text(query).replace(/^@+/, "").toLowerCase();
  if (!needle) return rows;
  return rows.filter((row) => row.username.toLowerCase().includes(needle) || row.displayName.toLowerCase().includes(needle));
}

/** The row's button: none for you, Remove on your own followers, otherwise Follow / Following / Requested. */
export function connectionAction(row, { own = false, tab = "followers" } = {}) {
  if (!row || row.isViewer) return null;
  if (own && tab === "followers") return { kind: "remove", label: "Remove" };
  if (row.requestPending) return { kind: "toggle", label: "Requested", state: "pending" };
  if (row.isFollowing) return { kind: "toggle", label: "Following", state: "following" };
  return { kind: "toggle", label: row.followsYou ? "Follow back" : "Follow", state: "follow" };
}
