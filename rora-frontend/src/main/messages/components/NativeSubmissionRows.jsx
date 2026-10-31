import CommentDelivery from '../../../components/discussion/CommentDelivery.jsx';
import { reportCommentFailure } from '../../../components/discussion/reportCommentFailure.js';
import { nativeAttachmentRefusal, nativeMediaRemoved } from '../lib/nativeAttachmentActions.js';
import { unusableFileMessage } from '../../../platform/mediaRefusal.js';
import MediaRemoval from './MediaRemoval.jsx';

// A saved native DM is rendered in the conversation, using the journal's exact
// order. Blob previews exist only for this mount; reselecting never changes the
// durable text, fingerprint or operation ID.
export default function NativeSubmissionRows({ entries, live, onRetry, onCheck }) {
  const rows = new Map(entries.map(entry => [entry.scope, entry]));
  for (const [scope, local] of Object.entries(live)) {
    if (!rows.has(scope)) rows.set(scope, { scope, row: local.row });
  }
  return [...rows.values()].map(entry => {
    const { row, scope } = entry, local = live[scope];
    const pending = local?.preparing || ['pending', 'sending'].includes(row.state);
    const confirmed = row.state === 'confirmed';
    const fileRefusal = !confirmed && nativeAttachmentRefusal(row);
    const removed = nativeMediaRemoved(row);
    const files = local?.files || [];
    const descriptors = row.snapshot?.files || [];
    return <article key={scope} className={`main-chat-row is-self${pending ? ' is-pending' : confirmed ? '' : ' is-failed'}`} data-native-submission={row.id}>
      <div className="main-chat-row-body">
        <div className="main-chat-row-meta"><span>You</span></div>
        {!fileRefusal && <div className="main-chat-media is-grouped-media" data-media-count={descriptors.length || files.length}>
          {(descriptors.length ? descriptors : files).map((file, index) => {
            const url = files[index]?.previewUrl;
            return <div key={index} className="main-chat-attachment-video">
              {url ? String(file.type).startsWith('video/') ? <video src={url} playsInline controls preload="metadata" /> : <img src={url} alt={`Attachment ${index + 1}`} />
                : <span className="main-chat-media-placeholder">{String(file.type).startsWith('video/') ? 'Video' : 'Image'} {index + 1}</span>}
            </div>;
          })}
        </div>}
        {!removed && row.snapshot?.fields?.text ? <p className="main-chat-text">{row.snapshot.fields.text}</p> : null}
        {removed ? <MediaRemoval /> : fileRefusal ? <div role="status">
          <p>{unusableFileMessage(fileRefusal)}</p>
          {row.state === 'unknown' ? <>
            <p>Delivery is not confirmed. Your original text is kept.</p>
            <button className="main-inline-btn" type="button" onClick={() => onCheck(entry)}>Check delivery</button>
          </> : null}
        </div> : confirmed ? <button className="main-inline-btn" type="button" onClick={() => onCheck(entry)}>Refresh delivered message</button> : <CommentDelivery pending={pending}
          message={pending ? null : row.state === 'unknown' ? 'Delivery not confirmed' : 'Not sent'}
          retry={!row.stopped ? () => onRetry(entry) : undefined} report={() => reportCommentFailure(row, 'messages.native')} />}
        {!fileRefusal && !pending && !confirmed && !files.length ? <small>Reselect the same files to retry. Your original text and order are kept.</small> : null}
      </div>
    </article>;
  });
}
