import { describe, it, expect } from 'vitest';
import { sendLookIntoMessageSchema } from '../roraArch/schemas/sendLookIntoMessageSchema.js';
import { stagedLookIntoMessageBodySchema } from '../roraArch/reliability/lookIntoOperationIdentity.js';

const body = { verseKey: 'aesthetic_club', threadId: '99445566-0000-4000-8000-000000000001', text: '[sweep-test] fixture',
  gif: { type: 'gif', provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif', width: null, height: null } };
describe('W-10: picker null dimensions mean unknown, not invalid JSON GIF', () => {
  it('JSON and multipart both preserve text and nullable dimensions', () => {
    const json = sendLookIntoMessageSchema.parse(body);
    const multipart = sendLookIntoMessageSchema.parse({ ...body, gif: JSON.stringify(body.gif) });
    expect(json.text).toBe(body.text);
    expect(json.gif).toEqual(JSON.parse(multipart.gif));
  });
  it('the staged JSON lane accepts the same picker output', () => {
    const result = stagedLookIntoMessageBodySchema.parse({ ...body, stagedAttachments: [{ slot: 0,
      source: { name: 'shape.png', type: 'image/png', size: 100, sha256: 'a'.repeat(64) } }] });
    expect(result.gif).toEqual(body.gif);
    expect(result.text).toBe(body.text);
  });
  it.each([0, -1, 1.5, '100', {}, []])('still rejects a malformed dimension: %j', width => {
    expect(sendLookIntoMessageSchema.safeParse({ ...body, gif: { ...body.gif, width } }).success).toBe(false);
  });
});
