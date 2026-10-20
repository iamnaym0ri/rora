// COLLECTION ATLAS — shared presentational kit (icons + small marks).
//
// The design spec renders every glyph through a single <Ico name="…"/> mapper and
// a handful of tiny marks (grid reference, source stamp, visibility). Keeping them
// in one place mirrors the spec 1:1 and keeps the view components readable. All
// icons come from lucide-react (the app's icon set).

import {
  Compass, Star, Pin, Map as MapIcon, LayoutGrid, Archive, Plus, Send as Share2,
  PencilLine, X, Check, Clock, ArrowLeft, ExternalLink, Paperclip, MapPin,
  Image as ImageIcon, Layers, Ruler, Quote, Lock, Users, Globe, Type, Link2,
  File as FileIcon, FileText, FolderOpen, Bookmark, Crosshair, Maximize2, Inbox,
  Shield, Route, ChevronDown, ChevronRight,
} from "lucide-react";
import { ATLAS_SOURCE_META } from "./collectionAtlasEntry.js";

const ICONS = {
  compass: Compass, star: Star, pin: Pin, map: MapIcon, grid: LayoutGrid,
  drawer: Archive, plus: Plus, share: Share2, edit: PencilLine, x: X, check: Check,
  clock: Clock, arrowL: ArrowLeft, external: ExternalLink, paperclip: Paperclip,
  mapPin: MapPin, image: ImageIcon, layers: Layers, ruler: Ruler, quote: Quote,
  lock: Lock, users: Users, globe: Globe, type: Type, link: Link2, file: FileIcon,
  pdf: FileText, folder: FolderOpen, bookmark: Bookmark, crosshair: Crosshair,
  maximize: Maximize2, inbox: Inbox, shield: Shield, route: Route,
  chevD: ChevronDown, chevR: ChevronRight,
};

export function Ico({ name, size = 16, ...rest }) {
  const Cmp = ICONS[name] || FileIcon;
  return <Cmp size={size} strokeWidth={1.8} {...rest} />;
}

// a plate's cartographic coordinate (e.g. "A·1")
export function GridRef({ children, className = "gridref" }) {
  if (!children) return null;
  return <span className={className}>{children}</span>;
}

// the rubber-stamped provenance mark on a plate / ledger
export function Stamp({ type = "note", label, className = "ca-stamp" }) {
  const m = ATLAS_SOURCE_META[type] || ATLAS_SOURCE_META.other;
  return (
    <span className={className}>
      <Ico name={m.icon} size={10} />
      <span className="lbl">{label || m.label}</span>
    </span>
  );
}

// owner-facing visibility indicator
const VIS_META = {
  public:  { icon: "globe", label: "Public", cls: "" },
  members: { icon: "users", label: "Members", cls: "members" },
  followers: { icon: "users", label: "Members", cls: "members" },
  private: { icon: "lock", label: "Private", cls: "private" },
  owner_only: { icon: "lock", label: "Private", cls: "private" },
};
export function Vis({ kind = "public", size = 12 }) {
  const m = VIS_META[String(kind || "public").toLowerCase()] || VIS_META.public;
  return (
    <span className={`ca-vis ${m.cls}`}>
      <Ico name={m.icon} size={size} />{m.label}
    </span>
  );
}

// segmented control (source type / visibility pickers in the composer)
export function Seg({ value, onChange, options, sm }) {
  return (
    <div className={`ca-seg ${sm ? "sm" : ""}`}>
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
