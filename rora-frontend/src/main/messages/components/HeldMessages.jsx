import InfoLink from '../../../pages/legal/InfoLink.jsx';
import { HELD_TEXT_COPY, HELD_TEXT_UNKNOWN_COPY } from '../../../platform/heldText.js';
import '../../../components/discussion/heldComments.css';

export default function HeldMessages({ model }) {
  if (!model || (!model.items.length && !model.error)) return null;
  return <section className="rora-held-comments" aria-label="Your messages waiting for review">
    {model.items.map(item => <article key={item.heldId} data-held-id={item.heldId}>
      <strong>{item.kind === 'edit' ? 'Your edit is waiting for review' : 'Your message is waiting for review'}</strong>
      <p className="rora-held-text">{item.text}</p>
      <p>{item.deliveryUnconfirmed ? HELD_TEXT_UNKNOWN_COPY : <>{HELD_TEXT_COPY}{item.kind === 'edit' ? ' The current message is unchanged.' : ''}</>}</p>
      <InfoLink to="/community-guidelines">Community guidelines</InfoLink>
    </article>)}
    {model.error ? <p role="status">{model.error} Existing review information may be out of date.</p> : null}
    <button type="button" disabled={model.loading} onClick={() => void model.refresh()}>{model.loading ? 'Checking review status…' : 'Check review status'}</button>
  </section>;
}
