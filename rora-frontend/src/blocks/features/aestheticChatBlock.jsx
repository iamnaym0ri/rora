import ChatBlock from "./chatBlock.jsx";

/**
 * AestheticChatBlock (grunge)
 * Lobby of rooms + quick preview.
 * Clicking a room navigates to full chat.
 */
export default function AestheticChatBlock({ vibeKey = "grunge-global", data, ui, behavior }) {
  const seedRooms = [
    { key: "grunge-global", label: "Global", desc: "Anything grunge. Raw + real.", active: 128 },
    { key: "soft-grunge", label: "Soft Grunge", desc: "Muted palettes, gentle edge.", active: 44 },
    { key: "industrial", label: "Industrial", desc: "Concrete, steel, black denim.", active: 63 },
    { key: "underground", label: "Underground", desc: "Night lights + chaos energy.", active: 52 },
    { key: "fits", label: "Fits", desc: "Outfits, silhouettes, layers.", active: 31 },
    { key: "music", label: "Music", desc: "Bands, playlists, live sets.", active: 27 },
  ];

  return (
    <ChatBlock
      mode="lobby"
      data={{
        ...data,
        channelKey: vibeKey,       // default room
        rooms: data?.rooms || seedRooms,
      }}
      ui={{
        title: ui?.title || "Vibe Chat",
        subtitle: "Pick a room → enter the lounge",
      }}
      behavior={{
        ...behavior,
        channelKey: vibeKey,
        autoFetch: behavior?.autoFetch ?? false, // keep false until backend exists
      }}
    />
  );
}
