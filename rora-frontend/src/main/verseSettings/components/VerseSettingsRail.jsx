import {
  BellRing,
  BrainCircuit,
  LifeBuoy,
  LibraryBig,
  Settings2,
  Sparkles,
  Star,
  UsersRound,
} from "lucide-react";

const SECTION_ICONS = {
  data: BrainCircuit,
  recommendations: Sparkles,
  "verse-lifecycle": LibraryBig,
  "support-access": LifeBuoy,
  "joined-manager": UsersRound,
  shortcuts: Star,
  "owner-notifications": BellRing,
};

export default function VerseSettingsRail({ sections, activeSection, onSelect }) {
  return (
    <nav className="main-verse-root-rail" aria-label="Verse settings sections">
      {sections.map((section) => {
        const SectionIcon = SECTION_ICONS[section.key] || Settings2;
        return (
          <button
            key={section.key}
            type="button"
            className={`main-verse-root-rail-btn${activeSection === section.key ? " is-active" : ""}`}
            onClick={() => onSelect(section.key)}
          >
            <span className="main-verse-root-rail-icon" aria-hidden="true"><SectionIcon size={17} strokeWidth={1.8} /></span>
            <span className="main-verse-root-rail-label">{section.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
