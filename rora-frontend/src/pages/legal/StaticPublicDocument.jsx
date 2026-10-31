// The build renders the same page props and section bodies as the app. This
// reading surface has only ordinary links: no account, consent or JS controls.
export default function StaticPublicDocument({ title, updated, sections, documentNotice }) {
  return <main className="public-document">
    <header>
      <a href="/">Rora</a>
      <nav aria-label="Policies and support">
        <a href="/terms">Terms of Service</a><a href="/privacy">Privacy Policy</a>
        <a href="/community-guidelines">Community guidelines</a><a href="/child-safety">Child safety standards</a>
        <a href="/contact">Contact us</a><a href="/delete-account">Delete your account</a>
        <a href="/legal/history">Legal history</a><a href="/legal/upcoming">Upcoming documents</a>
      </nav>
      <h1>{title}</h1>
      {updated && <p>Last updated {updated}</p>}
      {documentNotice && <div>{documentNotice}</div>}
    </header>
    <nav aria-label={`${title} contents`}><ul>{sections.map(section => <li key={section.id}>
      <a href={`#${section.id}`}>{section.title}</a>
    </li>)}</ul></nav>
    {sections.map(section => <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
      <h2 id={`${section.id}-title`}>{section.title}</h2>{section.body}
    </section>)}
    <footer><a href="/contact">Contact and reporting</a> · <a href="/community-guidelines">Community guidelines</a> · <a href="/child-safety">Child safety standards</a> · <a href="/takedown-request">Request intimate image removal</a></footer>
  </main>;
}
