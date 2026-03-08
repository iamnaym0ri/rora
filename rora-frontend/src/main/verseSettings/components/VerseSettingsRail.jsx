export default function VerseSettingsRail({ sections, activeSection, onSelect }) {
  return (
    <nav className="main-verse-root-rail" aria-label="Verse settings sections">
      {sections.map((section) => (
        <button
          key={section.key}
          type="button"
          className={`main-verse-root-rail-btn${activeSection === section.key ? " is-active" : ""}`}
          onClick={() => onSelect(section.key)}
        >
          {section.label}
        </button>
      ))}
    </nav>
  );
}
