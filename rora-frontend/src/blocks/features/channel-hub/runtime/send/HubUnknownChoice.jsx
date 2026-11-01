const HUB_UNKNOWN_COPY = 'Delivery was not confirmed. The earlier message may still appear. Discarding returns the text to your draft; pick attachments again before sending as a new message.';

export default function HubUnknownChoice({ disabled, onDiscard }) {
  return <div className="verse-dm-failure">
    <p>{HUB_UNKNOWN_COPY}</p>
    <button type="button" style={{ minHeight: 48, minWidth: 48 }} disabled={disabled} onClick={onDiscard}>Discard to draft</button>
  </div>;
}
