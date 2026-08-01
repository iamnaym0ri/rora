// Variant Layer — Design Studio DS-R3 — recipe-owned Switchboard specimens.
//
// These are the recipe's own preview primitives. They receive a safe, already
// resolved preview view model — surface values, a frame, a state and synthetic
// content — and render a deterministic specimen from it.
//
// They import no transport, no auth, no Supabase or Axios client, no Command
// handler, no Config Core writer, no realtime channel, no account model and no
// Resource URL. Structured paint reaches CSS only through the recipe-owned
// projection, which is the single place a paint value is ever serialized.

import {
  paintToCss,
  SWITCHBOARD_ELEVATION_SHADOWS,
  SWITCHBOARD_FONT_STACKS,
} from "../../../../../shared/designStudio/recipes/switchboard/switchboardTokenProjection.mjs";

export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

export function fontStack(key) {
  return SWITCHBOARD_FONT_STACKS[key] || SWITCHBOARD_FONT_STACKS.ibmPlexSans;
}

export function elevation(key) {
  return SWITCHBOARD_ELEVATION_SHADOWS[key] || "none";
}

export function paint(value) {
  return typeof value === "string" ? value : paintToCss(value);
}

export function radius(value, delta = 0) {
  const numeric = typeof value === "number" ? value : 0;
  return `${Math.max(0, numeric + delta)}px`;
}

function unreadTextColor(background) {
  // A badge's own label must stay legible on whatever accent the user picked.
  const hex = String(background || "#000000").replace("#", "");
  const [r, g, b] = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16) || 0);
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? "#14100C" : "#FFFFFF";
}

// ── Channel node ────────────────────────────────────────────────────────────

export function SbChannelCard({ node, floor, channel, selected = false, dense = false }) {
  const surface = selected ? paint(node.nodeSelectedSurface) : node.nodeBackground;
  const border = selected ? node.nodeSelectedEdge : node.nodeBorderColor;
  const unread = dense ? Math.max(1, channel.unread) : channel.unread;
  return (
    <div
      className="dsp-card"
      style={{
        background: surface,
        border: `1px solid ${border}`,
        borderRadius: radius(node.nodeRadius),
        boxShadow: elevation(node.nodeElevation),
        opacity: channel.restricted ? 0.85 : 1,
      }}
    >
      <div className="dsp-card-head">
        <span
          className="dsp-card-glyph"
          aria-hidden="true"
          style={{ color: channel.restricted ? node.topicColor : node.unreadAccent }}
        >
          {channel.glyph}
        </span>
        <span
          className="dsp-card-name"
          style={{
            color: node.titleColor,
            fontFamily: fontStack(node.titleFontFamily),
            fontSize: `${node.titleSize}px`,
            fontWeight: node.titleWeight,
          }}
        >
          {channel.name}
        </span>
        <span className="dsp-card-stamp" style={{ color: node.topicColor, fontFamily: MONO }}>
          {channel.stamp}
        </span>
        {unread > 0 && (
          <span
            className="dsp-card-unread"
            style={{
              background: node.unreadAccent,
              color: unreadTextColor(node.unreadAccent),
              fontFamily: MONO,
            }}
          >
            {unread}
          </span>
        )}
      </div>
      <div className="dsp-card-topic" style={{ color: node.topicColor }}>
        {channel.author && <b style={{ color: node.titleColor }}>{channel.author} </b>}
        {channel.topic}
      </div>
      {channel.present > 0 && (
        <div className="dsp-card-present" style={{ color: node.unreadAccent, fontFamily: MONO }}>
          {channel.present} HERE
        </div>
      )}
      {floor && <span className="dsp-card-rule" style={{ background: floor.floorHairline }} />}
    </div>
  );
}

export function SbFloor({ surfaces, content, state = "default", compact = false }) {
  const floor = surfaces.floor;
  const node = surfaces.channel_node;
  const rooms = compact ? content.rooms.slice(0, 1) : content.rooms;
  return (
    <div
      className="dsp-floor"
      style={{ background: paint(floor.floorSurface), fontFamily: fontStack(node.titleFontFamily) }}
    >
      {rooms.map((room, index) => {
        if (!room) return null;
        return (
          <div key={room.name} className="dsp-floor-room">
            <div className="dsp-floor-head">
              <span style={{ color: floor.roomHeadingColor, fontFamily: MONO }}>
                {room.name.toUpperCase()}
              </span>
              <span style={{ color: floor.roomHeadingColor, fontFamily: MONO }}>
                {room.channels.length} CH
              </span>
            </div>
            <span className="dsp-floor-rule" style={{ background: floor.floorHairline }} />
            {room.channels
              .filter((channel) => state === "private" || !channel.restricted)
              .map((channel, position) => (
                <SbChannelCard
                  key={channel.id}
                  node={node}
                  floor={null}
                  channel={channel}
                  dense={state === "dense" || state === "unread"}
                  selected={state === "selected" && index === 0 && position === 0}
                />
              ))}
          </div>
        );
      })}
    </div>
  );
}

// ── Domain mast ─────────────────────────────────────────────────────────────

export function SbMast({ surfaces, content }) {
  const mast = surfaces.domain_mast;
  const node = surfaces.channel_node;
  return (
    <div className="dsp-mast" style={{ background: paint(mast.mastSurface) }}>
      <span
        className="dsp-mast-badge"
        style={{ borderColor: node.unreadAccent, color: node.unreadAccent }}
        aria-hidden="true"
      >
        {content.verseInitial}
      </span>
      <span className="dsp-mast-identity">
        <span style={{
          color: mast.mastIdentityColor,
          fontFamily: fontStack(mast.mastIdentityFontFamily),
        }}
        >
          {content.verseName}
        </span>
        <span style={{ color: node.topicColor, fontFamily: MONO }}>SELF VERSE · CHANNEL HUB</span>
      </span>
      <span
        className="dsp-mast-present"
        style={{ borderColor: node.nodeBorderColor, color: node.topicColor, fontFamily: MONO }}
      >
        IN <b style={{ color: node.unreadAccent }}>{content.presentCount}</b>
      </span>
    </div>
  );
}

// ── Stage ───────────────────────────────────────────────────────────────────

export function SbStage({ surfaces, content, state = "default" }) {
  const stage = surfaces.stage;
  const node = surfaces.channel_node;
  const messages = state === "dense"
    ? [...content.messages, ...content.messages]
    : content.messages;
  return (
    <div className="dsp-stage" style={{ background: paint(stage.stageSurface) }}>
      <div className="dsp-stage-mast" style={{ background: paint(stage.stageMastSurface) }}>
        <span style={{ color: stage.messageAuthorColor, fontFamily: fontStack(node.titleFontFamily) }}>
          lounge
        </span>
        <span style={{ color: node.topicColor, fontFamily: MONO }}>TONIGHT</span>
      </div>
      {state === "empty" ? (
        <p className="dsp-stage-empty" style={{ color: stage.messageBodyColor }}>
          Nothing here yet.
        </p>
      ) : messages.map((message, index) => (
        <div className="dsp-message" key={`${message.id}-${index}`}>
          <span
            className="dsp-message-avatar"
            style={{
              background: node.unreadAccent,
              borderRadius: radius(node.nodeRadius, -4),
            }}
            aria-hidden="true"
          />
          <span className="dsp-message-body">
            <span className="dsp-message-head">
              <b style={{ color: stage.messageAuthorColor }}>{message.author}</b>
              <span style={{ color: node.topicColor, fontFamily: MONO }}>{message.stamp}</span>
            </span>
            <span style={{ color: stage.messageBodyColor }}>{message.body}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Composer ────────────────────────────────────────────────────────────────

export function SbComposer({ surfaces, state = "default" }) {
  const composer = surfaces.composer;
  const node = surfaces.channel_node;
  const disabled = state === "postingDisabled" || state === "denied";
  return (
    <div
      className="dsp-composer"
      style={{
        background: composer.composerSurface,
        border: `1px solid ${node.nodeBorderColor}`,
        borderRadius: radius(composer.composerRadius),
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <span style={{ color: node.topicColor }}>
        {disabled ? "Posting is closed in this channel" : "Message lounge — everyone here can read it"}
      </span>
      <span className="dsp-composer-row">
        <span
          className="dsp-composer-chip"
          style={{ borderColor: node.nodeBorderColor, color: node.topicColor, fontFamily: MONO }}
        >
          ATTACH
        </span>
        <span
          className="dsp-composer-send"
          style={{
            background: node.unreadAccent,
            color: unreadTextColor(node.unreadAccent),
            fontFamily: MONO,
            borderRadius: radius(composer.composerRadius, -4),
          }}
        >
          SEND
        </span>
      </span>
    </div>
  );
}

// ── Context pane ────────────────────────────────────────────────────────────

export function SbContextPane({ surfaces, content, state = "default" }) {
  const pane = surfaces.context_pane;
  const node = surfaces.channel_node;
  const tabs = ["PEOPLE", "MATERIAL", "REFERENCE"];
  const activeTab = tabs.includes(String(state).toUpperCase())
    ? String(state).toUpperCase()
    : "PEOPLE";
  return (
    <div
      className="dsp-pane"
      style={{ background: pane.contextSurface, border: `1px solid ${node.nodeBorderColor}` }}
    >
      <div className="dsp-pane-tabs" style={{ borderColor: node.nodeBorderColor }}>
        {tabs.map((tab) => (
          <span
            key={tab}
            style={{
              color: tab === activeTab ? node.titleColor : node.topicColor,
              fontFamily: MONO,
              boxShadow: tab === activeTab ? `inset 0 -2px 0 ${node.unreadAccent}` : "none",
            }}
          >
            {tab}
          </span>
        ))}
      </div>
      <div className="dsp-pane-body">
        {content.people.map((person) => (
          <div className="dsp-person" key={person.id}>
            <span
              className="dsp-person-avatar"
              style={{ background: node.unreadAccent, borderRadius: radius(node.nodeRadius, -5) }}
              aria-hidden="true"
            />
            <span>
              <span style={{ color: node.titleColor }}>{person.name}</span>
              <span style={{ color: node.topicColor }}>{person.note}</span>
            </span>
            <span
              className="dsp-person-dot"
              style={{
                background: person.live ? node.unreadAccent : "transparent",
                border: person.live ? "none" : `1.5px solid ${node.topicColor}`,
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Profile card (recipe-owned; only the declared values are mutable) ───────

export function SbProfileCard({ surfaces, content }) {
  const profile = surfaces.profile_card;
  const node = surfaces.channel_node;
  const stage = surfaces.stage;
  const mast = surfaces.domain_mast;
  return (
    <div
      className="dsp-profile"
      style={{
        background: profile.profileCardSurface,
        border: `1px solid ${node.nodeBorderColor}`,
        borderRadius: radius(profile.profileCardRadius),
      }}
    >
      <div className="dsp-profile-head">
        <span
          className="dsp-profile-avatar"
          style={{
            background: node.unreadAccent,
            borderRadius: radius(profile.profileCardRadius, -4),
          }}
          aria-hidden="true"
        />
        <span>
          <span style={{
            color: node.titleColor,
            fontFamily: fontStack(mast.mastIdentityFontFamily),
          }}
          >
            {content.profile.display_name}
          </span>
          <span style={{ color: node.topicColor, fontFamily: MONO }}>{content.profile.role}</span>
        </span>
      </div>
      <p style={{ color: stage.messageBodyColor }}>{content.profile.bio}</p>
      <span className="dsp-profile-meta" style={{ color: node.topicColor, fontFamily: MONO }}>
        SAFE PROFILE PAYLOAD · DISPLAY NAME · AVATAR · BIO
      </span>
    </div>
  );
}

// ── Verse shell + whole composition ─────────────────────────────────────────

export function SbVerseShell({ surfaces, content }) {
  const shell = surfaces.verse_shell;
  const node = surfaces.channel_node;
  return (
    <div className="dsp-shell" style={{ background: paint(shell.shellBackground) }}>
      <SbMast surfaces={surfaces} content={content} />
      <div className="dsp-shell-body">
        <div className="dsp-shell-sunken" style={{ background: shell.shellSunkenSurface }}>
          <span style={{ color: node.topicColor, fontFamily: MONO }}>SUNKEN</span>
        </div>
        <div className="dsp-shell-main">
          <SbStage surfaces={surfaces} content={content} />
        </div>
      </div>
    </div>
  );
}

export function SbComposition({ surfaces, content, mini = false }) {
  const shell = surfaces.verse_shell;
  const node = surfaces.channel_node;
  const floor = surfaces.floor;
  const stage = surfaces.stage;
  const composer = surfaces.composer;
  const mast = surfaces.domain_mast;
  return (
    <div
      className={`dsp-comp${mini ? " mini" : ""}`}
      style={{ background: paint(shell.shellBackground) }}
    >
      <div className="dsp-comp-mast" style={{ background: paint(mast.mastSurface) }}>
        <span
          className="dsp-comp-badge"
          style={{ borderColor: node.unreadAccent }}
          aria-hidden="true"
        />
        {!mini && (
          <span style={{
            color: mast.mastIdentityColor,
            fontFamily: fontStack(mast.mastIdentityFontFamily),
          }}
          >
            {content.verseName}
          </span>
        )}
      </div>
      <div className="dsp-comp-body">
        <div className="dsp-comp-floor" style={{ background: paint(floor.floorSurface) }}>
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="dsp-comp-card"
              style={{
                background: index === 0 ? paint(node.nodeSelectedSurface) : node.nodeBackground,
                border: `1px solid ${index === 0 ? node.nodeSelectedEdge : node.nodeBorderColor}`,
                borderRadius: radius(node.nodeRadius, mini ? -6 : -2),
              }}
            >
              <span style={{ background: node.titleColor }} />
              {!mini && <span style={{ background: node.topicColor }} />}
              {index === 0 && <i style={{ background: node.unreadAccent }} />}
            </div>
          ))}
        </div>
        <div className="dsp-comp-stage" style={{ background: paint(stage.stageSurface) }}>
          <div className="dsp-comp-lines">
            {[0, 1, 2].map((index) => (
              <div key={index} className="dsp-comp-line">
                <span style={{ background: node.unreadAccent }} />
                <span>
                  <i style={{ background: stage.messageAuthorColor }} />
                  <i style={{ background: stage.messageBodyColor, width: `${52 + index * 12}%` }} />
                </span>
              </div>
            ))}
          </div>
          <div
            className="dsp-comp-composer"
            style={{
              background: composer.composerSurface,
              border: `1px solid ${node.nodeBorderColor}`,
              borderRadius: radius(composer.composerRadius, mini ? -7 : -3),
            }}
          >
            <span style={{ background: node.unreadAccent }} />
          </div>
        </div>
      </div>
    </div>
  );
}
