// Local reproduction harness: the real MainInboxOverlay and
// main.css under React, with a stand-in for useMainInbox's section switch: a
// section never shown shows its loading rows until the probe lands its answer
// (window.land), a section shown before comes back at once. No network.
import "../../../../rora-frontend/src/main/main.css";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import MainInboxOverlay from "../../../../rora-frontend/src/main/components/MainInboxOverlay.jsx";

const now = Date.now();
const row = (filter, n) => ({
  id: `${filter}-${n}`,
  itemKind: "event",
  event_type: "friend_request_accepted",
  bucket: "social",
  status: "unread",
  created_at: new Date(now - n * 60000).toISOString(),
  actor_username: `person${n}`,
  message: `@person${n} accepted your request`,
});
const ROWS = {
  all: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => row("all", n)),
  unread: [0, 1, 2].map((n) => row("unread", n)),
  requests: [row("requests", 0)],
  content: [],
  mentions: [],
  social: [row("social", 0)],
};

window.pending = {};
window.land = (filter) => {
  const answer = window.pending[filter];
  if (!answer) return false;
  delete window.pending[filter];
  flushSync(answer);
  return true;
};

function Harness() {
  const [filter, setFilter] = useState("all");
  const [events, setEvents] = useState(ROWS.all);
  const [loading, setLoading] = useState(false);
  const memory = useRef(new Map([["all", ROWS.all]]));
  const current = useRef(filter);
  current.current = filter;
  useEffect(() => {
    const remembered = memory.current.get(filter);
    if (remembered) {
      setEvents(remembered);
      setLoading(false);
      return;
    }
    setLoading(true);
    window.pending[filter] = () => {
      memory.current.set(filter, ROWS[filter]);
      if (current.current !== filter) return;
      setEvents(ROWS[filter]);
      setLoading(false);
    };
  }, [filter]);
  return (
    <div className="main-shell-root is-phone">
      <MainInboxOverlay
        open
        mobileMode
        anchorRef={{ current: null }}
        onClose={() => {}}
        filter={filter}
        onFilterChange={setFilter}
        unreadCount={3}
        events={events}
        loading={loading}
        onRefresh={() => {}}
        onLoadMore={() => {}}
        onMarkAllRead={() => {}}
      />
    </div>
  );
}

createRoot(document.getElementById("root")).render(<Harness />);
