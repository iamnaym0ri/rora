export default function SettingsSectionCard({
  sectionKey,
  id,
  title,
  description,
  innerRef,
  children,
}) {
  return (
    <section
      id={id}
      ref={innerRef}
      data-settings-section={sectionKey}
      className="main-settings-card"
      aria-labelledby={`${id}-title`}
    >
      <div className="main-settings-card-head">
        <h2 id={`${id}-title`} className="main-settings-card-title">
          {title}
        </h2>
        {description ? <p className="main-settings-card-description">{description}</p> : null}
      </div>

      <div className="main-settings-card-body">{children}</div>
    </section>
  );
}
