export default function VerseSettingsSectionCard({
  id,
  sectionKey,
  title,
  description,
  innerRef,
  children,
}) {
  return (
    <section
      id={id}
      ref={innerRef}
      data-verse-settings-section={sectionKey}
      className="main-verse-root-card"
      aria-labelledby={`${id}-title`}
    >
      <div className="main-verse-root-card-head">
        <h2 id={`${id}-title`} className="main-verse-root-card-title">
          {title}
        </h2>
        {description ? <p className="main-verse-root-card-description">{description}</p> : null}
      </div>
      <div className="main-verse-root-card-body">{children}</div>
    </section>
  );
}
