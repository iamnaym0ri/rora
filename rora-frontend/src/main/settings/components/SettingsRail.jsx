export default function SettingsRail({ sections, activeSection, onSelect }) {
  return (
    <nav className="main-settings-rail" aria-label="Settings sections">
      {sections.map((section) => (
        <button
          key={section.key}
          type="button"
          className={`main-settings-rail-btn${activeSection === section.key ? " is-active" : ""}`}
          onClick={() => onSelect(section.key)}
        >
          {section.label}
        </button>
      ))}
    </nav>
  );
}
