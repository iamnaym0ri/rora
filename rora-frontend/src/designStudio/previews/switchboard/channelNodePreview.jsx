// Variant Layer — Design Studio DS-R3 — recipe-owned channel-node specimen.
//
// The isolated card specimen. It sits on its own Floor because that is where a
// channel card actually renders, and because the contract declares the unread
// accent's contrast against the Floor surface — showing the card on neutral
// Studio chrome would misrepresent the check the inspector reports.

import { SbChannelCard, MONO, paint } from "./switchboardPreviewPrimitives.jsx";

export const loaderKey = "loader.synthetic.switchboard.preview.channel_node.v1";

export function Preview({ surfaces, content, state, frame }) {
  const floor = surfaces.floor;
  const node = surfaces.channel_node;
  const slim = frame === "phone_320";
  const channels = content.rooms[0].channels
    .concat(content.rooms[1].channels)
    .filter((channel) => (state === "private" ? true : !channel.restricted))
    .slice(0, slim ? 2 : 3);
  return (
    <div className="dsp-nodespec" style={{ background: paint(floor.floorSurface) }}>
      <div className="dsp-nodespec-head" style={{ color: floor.roomHeadingColor, fontFamily: MONO }}>
        COMMONS · {channels.length} CH
      </div>
      {state === "empty" ? (
        <p className="dsp-nodespec-empty" style={{ color: node.topicColor }}>
          No channels in this room yet.
        </p>
      ) : channels.map((channel, index) => (
        <SbChannelCard
          key={channel.id}
          node={node}
          floor={null}
          channel={channel}
          dense={state === "dense" || state === "unread"}
          selected={(state === "selected" || state === "default") && index === 0}
        />
      ))}
    </div>
  );
}
