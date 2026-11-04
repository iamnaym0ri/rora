import MessageDelivery from '../../../../main/messages/components/MessageDelivery.jsx';
import HubUnknownChoice from '../runtime/send/HubUnknownChoice.jsx';

// One local row inside every Hub layout's conversation. It is never inserted
// into canonical history. Receipt acceptance restores its normal appearance;
// canonical reconciliation removes it. Recovery stays with the same controller.
export default function SwitchboardSendPending({ composer = {}, actions = {} }) {
  const { pending, failure, savedMessage, retryControl = {}, delivery } = composer;
  const failed = failure && savedMessage && !savedMessage.waiting;
  if (!pending && !failed) return null;
  const unknown = failure?.ambiguous === true;
  const unavailable = delivery?.key === 'sent_unavailable';
  const text = pending?.text ?? savedMessage?.text;
  const retry = failure?.retryable ? () => actions.retry?.() : undefined;
  const wait = Math.ceil((failure?.retryAfterMs || 0) / 1000);
  return <div className="sbw-msglist"><article className={`sbw-msg sbw-outgoing${pending && !pending.confirmed ? ' is-pending' : ''}`} aria-label="Your message">
    <span className="sbw-msg-gutter" aria-hidden="true" />
    <div className="sbw-msg-body">
      <span className="sbw-msg-author">You</span>
      {text && !unavailable ? <p className="sbw-msg-text">{text}</p> : null}
      {pending?.attachments?.length ? <div className="sbw-outgoing-media">
        {pending.attachments.map((file, i) => <div key={file.id || i}>
          {file.previewUrl ? <img src={file.previewUrl} alt={file.name} /> : <span>{file.name}</span>}
        </div>)}
      </div> : null}
      {failed && (unavailable ? <p role="status">This message is no longer available.</p> : <>
        <MessageDelivery unknown={unknown} retry={retry} check={retry || (savedMessage.canCheck ? () => actions.checkReview?.() : undefined)}
          disabled={wait > 0 || (retry ? !retryControl.available : !savedMessage.canCheck)} message={failure.reason} />
        {wait > 0 && <small>Try again in {wait}s</small>}
        {failure.guidelines && <a href="/community-guidelines" target="_blank" rel="noopener noreferrer">Community guidelines (opens separately)</a>}
      </>)}
      {failed && <div className="sbw-outgoing-actions">
        {savedMessage.canRevise && <button type="button" onClick={() => actions.revise?.()}>Edit saved message</button>}
        {savedMessage.canDiscardUnknown && <HubUnknownChoice onDiscard={() => actions.discardUnknown?.()} />}
        {savedMessage.canDismiss && <button type="button" onClick={() => actions.dismissTerminal?.()}>Dismiss saved message</button>}
        {savedMessage.hasAttachments && !unavailable && <small>Your text is kept. To send a revised message, select its attachments again.</small>}
      </div>}
    </div>
  </article></div>;
}
