import {
  Award,
  Ban,
  Bell,
  Crown,
  KeyRound,
  LifeBuoy,
  Link2,
  MonitorCog,
  Newspaper,
  Scale,
  Settings2,
  ShieldCheck,
  SunMoon,
  UserRound,
  UserRoundX,
} from "lucide-react";

const SECTION_ICONS = {
  account: UserRound,
  appearance: SunMoon,
  privacy: ShieldCheck,
  // Release 2.2.19 (owner item 19): moved here from Verse Settings; Verses and Platform Intelligence moved there.
  blockedUsers: Ban,
  notifications: Bell,
  social: Newspaper,
  platform: MonitorCog,
  backerBadge: Award,
  backerPrivileges: Crown,
  support: LifeBuoy,
  legal: Scale,
  connectedAccounts: Link2,
  session: KeyRound,
  danger: UserRoundX,
};

export default function SettingsRail({ sections, activeSection, onSelect }) {
  return (
    <nav className="main-settings-rail" aria-label="Settings sections">
      {sections.map((section) => {
        const SectionIcon = SECTION_ICONS[section.key] || Settings2;
        return (
          <button
            key={section.key}
            type="button"
            className={`main-settings-rail-btn${activeSection === section.key ? " is-active" : ""}`}
            onClick={() => onSelect(section.key)}
          >
            <span className="main-settings-rail-icon" aria-hidden="true"><SectionIcon size={17} strokeWidth={1.8} /></span>
            <span className="main-settings-rail-label">{section.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
