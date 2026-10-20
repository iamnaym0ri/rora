// DISCOVERY LOOP — shared presentational kit (icons + small marks + media
// resolver). One <Ico name="…"/> mapper and a handful of tiny marks keep the
// Signal Room components readable and 1:1 with the design vocabulary. All icons
// come from lucide-react (the app's icon set).

import {
  Radio, Radar, Antenna, Disc3, Waves, Signal, Sparkle, Sparkles, Zap, Flame,
  Star, Pin, Hash, Play, Clock, Eye, Heart, MessageCircle, Bookmark, Send as Share2,
  Flag, Plus, X, ArrowLeft, ExternalLink, Paperclip, Maximize2, ChevronDown,
  ChevronRight, Compass, Image as ImageIcon, Video, Film, Type, Link2, Layers,
  Shuffle, Quote, File as FileIcon, FileText, FolderOpen, Globe, Users, Lock,
  Settings2, Check, EyeOff,
} from "lucide-react";
import { DL_MEDIA_META, DL_SOURCE_META } from "./discoveryLoopPost.js";

const ICONS = {
  radio: Radio, radar: Radar, antenna: Antenna, disc: Disc3, waves: Waves,
  signal: Signal, sparkle: Sparkle, sparkles: Sparkles, zap: Zap, flame: Flame,
  star: Star, pin: Pin, hash: Hash, play: Play, clock: Clock, eye: Eye,
  heart: Heart, comment: MessageCircle, bookmark: Bookmark, share: Share2,
  flag: Flag, plus: Plus, x: X, arrowL: ArrowLeft, external: ExternalLink,
  paperclip: Paperclip, maximize: Maximize2, chevD: ChevronDown, chevR: ChevronRight,
  compass: Compass, image: ImageIcon, video: Video, film: Film, type: Type,
  link: Link2, layers: Layers, shuffle: Shuffle, quote: Quote, file: FileIcon,
  pdf: FileText, folder: FolderOpen, globe: Globe, users: Users, lock: Lock,
  settings: Settings2, check: Check, eyeOff: EyeOff,
};

export function Ico({ name, size = 16, ...rest }) {
  const Cmp = ICONS[name] || Sparkle;
  return <Cmp size={size} strokeWidth={1.9} {...rest} />;
}

// media-type badge (IMAGE / VIDEO / GIF / …) rubber-stamped on a tile/well
export function MediaBadge({ type = "image", className = "dl-badge" }) {
  const m = DL_MEDIA_META[type] || DL_MEDIA_META.other;
  return (
    <span className={className} data-media={type}>
      <Ico name={m.icon} size={11} />
      <span className="lbl">{m.label}</span>
    </span>
  );
}

// source provenance mark (Original / Link / Remix / …)
export function SourceMark({ type = "original", label, className = "dl-source" }) {
  const m = DL_SOURCE_META[type] || DL_SOURCE_META.other;
  return (
    <span className={className}>
      <Ico name={m.icon} size={11} />
      <span className="lbl">{label || m.label}</span>
    </span>
  );
}

// owner-facing visibility indicator
const VIS_META = {
  public:     { icon: "globe", label: "Public", cls: "" },
  members:    { icon: "users", label: "Members", cls: "members" },
  followers:  { icon: "users", label: "Members", cls: "members" },
  private:    { icon: "lock",  label: "Private", cls: "private" },
  owner_only: { icon: "lock",  label: "Private", cls: "private" },
};
export function Vis({ kind = "public", size = 11 }) {
  const m = VIS_META[String(kind || "public").toLowerCase()] || VIS_META.public;
  return (
    <span className={`dl-vis ${m.cls}`}>
      <Ico name={m.icon} size={size} />{m.label}
    </span>
  );
}

// segmented control (source type / visibility pickers in the composer)
export function Seg({ value, onChange, options, sm }) {
  return (
    <div className={`dl-seg ${sm ? "sm" : ""}`}>
      {options.map((o) => {
        const key = typeof o === "string" ? o : o.key;
        const lbl = typeof o === "string" ? o : o.label;
        return (
          <button key={key} type="button" className={value === key ? "on" : ""} onClick={() => onChange(key)}>
            {o.icon ? <Ico name={o.icon} size={13} /> : null}{lbl}
          </button>
        );
      })}
    </div>
  );
}

// short visible-counter row (likes · comments · saves · views). Visible signals
// only — never a private/internal score.
export function Signals({ counts = {}, size = 12 }) {
  const c = counts || {};
  const cell = (icon, n) => (Number(n) > 0
    ? <span className="s"><Ico name={icon} size={size} />{formatCount(n)}</span>
    : null);
  const any = [c.likes, c.comments, c.saves, c.shares, c.views].some((n) => Number(n) > 0);
  return (
    <span className="dl-sig">
      {cell("heart", c.likes)}
      {cell("comment", c.comments)}
      {cell("bookmark", c.saves)}
      {cell("share", c.shares)}
      {cell("eye", c.views)}
      {!any ? <span className="s quiet"><Ico name="waves" size={size} />No signals yet</span> : null}
    </span>
  );
}

export function formatCount(n) {
  const v = Number(n) || 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 ? 1 : 0)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(v % 1_000 ? 1 : 0)}k`;
  return String(v);
}

// resolve a relative media path against the API base (absolute/blob/data pass
// through). Kept here so components don't each re-read the Vite env.
const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
export function resolveMediaUrl(url) {
  if (!url) return "";
  const v = String(url);
  if (/^https?:\/\//i.test(v) || v.startsWith("blob:") || v.startsWith("data:")) return v;
  if (!API_BASE) return v;
  return v.startsWith("/") ? `${API_BASE}${v}` : `${API_BASE}/${v}`;
}
