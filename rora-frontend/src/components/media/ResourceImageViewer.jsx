import axios from '../../axios.jsx';
import useCommandRead from '../../commands/pages/useCommandRead.js';
import { externalHttp } from '../../platform/urlPolicy.js';
import { contentPolicyId } from './contentPolicy.js';
import ImageViewer from './ImageViewer.jsx';

function readResourceImage(data) {
  const url = externalHttp(data?.access?.url);
  const type = data?.access?.mimeType;
  if (!url || typeof type !== 'string' || !/^image\//i.test(type)) throw Error('Image unavailable');
  return { url, type };
}

export default function ResourceImageViewer({ verseId, resourceId, name, onClose }) {
  const read = useCommandRead(`resource-image:${verseId}:${resourceId}`, async ({ signal }) => {
    const { data } = await axios.get(`/verses/${encodeURIComponent(verseId)}/resources/${encodeURIComponent(resourceId)}/access`,
      { signal, timeout: 15000, roraLocalVerseRead: true });
    return readResourceImage(data);
  }, Boolean(contentPolicyId(verseId) && resourceId));
  const ready = read.state === 'ready';
  return <ImageViewer key={`${verseId}:${resourceId}`} verseId={verseId} name={name} onClose={onClose}
    src={ready ? read.data.url : ''} type={ready ? read.data.type : 'image'}
    notice={read.state === 'loading' ? 'Opening image…' : 'This image is unavailable.'}
    onRetry={read.state === 'error' && !read.reading ? read.load : undefined} />;
}
