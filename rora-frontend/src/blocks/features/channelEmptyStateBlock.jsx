// PHASE 11UX — Channel Hub: empty-state messaging for channels.
// `ui.kind` selects the variant (no_messages, no_channels, no_rooms,
// restricted_read, restricted_write, announcement_only, etc.). The
// block stays presentational; the recipe's nine empty states are
// expressed by passing different kind/title combinations from the
// compiler/route.
const COPY = {
  no_messages:        { title: "No messages yet", body: "Be the first to say something." },
  no_channels:        { title: "No channels here yet", body: "Owners can add channels from the control room." },
  no_rooms:           { title: "No rooms yet", body: "Add a room to start the conversation." },
  restricted_read:    { title: "You don't have access here", body: "Only certain members can read this channel." },
  restricted_write:   { title: "You can't post here", body: "Read-only for your role." },
  announcement_only:  { title: "Announcements only", body: "Only the owner can post in this channel." },
  loading:            { title: "Loading…", body: "" },
  generic:            { title: "Nothing to show", body: "" },
};

export default function ChannelEmptyStateBlock({ ui }) {
  const kind = ui?.kind || "generic";
  const copy = COPY[kind] || COPY.generic;
  return (
    <div className="v-channel-empty">
      <div className="v-channel-empty-title">{ui?.title || copy.title}</div>
      {(ui?.body || copy.body) && (
        <div className="v-channel-empty-body">{ui?.body || copy.body}</div>
      )}
    </div>
  );
}
