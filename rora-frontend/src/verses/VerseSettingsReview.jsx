import InfoLink from '../pages/legal/InfoLink.jsx';

const labels = { displayName: 'Display name', username: 'Username', bio: 'Biography', links: 'Links' };
export default function VerseSettingsReview({ model }) {
  const { review, pending, busy, saveError } = model;
  if (!pending && !review.items.length && !review.error && !saveError) return null;
  return <section aria-label="Your settings changes waiting for review" role="status" style={{ padding: '12px', border: '1px solid currentColor', borderRadius: '8px', marginBlock: '12px', overflowWrap: 'anywhere' }}>
    {saveError ? <p>{saveError}</p> : null}
    {review.error ? <p>{review.error}</p> : null}
    {pending && !review.items.length ? <p>Your submitted changes are kept on this device. Their outcome needs to be checked.</p> : null}
    {pending?.omitted?.length ? <p>Image changes must be selected again after this submission is resolved.</p> : null}
    {review.items.map(item => <div key={item.heldId} data-held-id={item.heldId}>
      <strong>Your profile change is waiting for review</strong>
      <p>{item.deliveryUnconfirmed ? 'The outcome has not been confirmed.' : 'Your profile has not been updated by this review.'}</p>
      <p>Waiting for review: {item.heldFields.map(field => labels[field.split('.').at(-1)]).join(', ')}.</p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.text}</p>
    </div>)}
    <p><InfoLink to="/community-guidelines">Community guidelines</InfoLink></p>
    {pending || review.items.length || review.error ? <button type="button" onClick={model.check} disabled={busy || review.loading}>Check settings status</button> : null}
  </section>;
}
