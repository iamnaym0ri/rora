"""Generate only isolated reviewer cases; leave exact product source untouched.

The authorized-member/model harness is from the exact reviewed server suite.
Original six reviewer cases are retained; additional domain endpoints exercise
the actual getChatMessages handler, not a copied validator.
"""
import subprocess
import sys
from pathlib import Path

source = '3ea20bb25922dc3d65add57c69979db2ea2953bb'
repo = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
text = subprocess.check_output([
    'git', 'show', f'{source}:backend-logic/tests/verseB6ChannelHistoryAndGrants.test.mjs'
], cwd=repo, text=True)
harness = text.split('describe("CH-HIST-1:')[0]
for prefix in ['verseArch/', 'moderationArch/']:
    harness = harness.replace(f'"../{prefix}', f'"../backend-logic/{prefix}')
cases = r'''
const originalInvalid = [
  "2026-02-30T00:00:00.123456+00:00",
  "2026-04-31T00:00:00.123456Z",
  "0000-01-01T00:00:00.123456Z",
];
const originalValid = [
  "2024-02-29T00:00:00.123456+00:00",
  "2000-02-29T00:00:00.000001Z",
  "2026-03-01T00:00:00.999999+05:30",
];
const extraInvalid = [
  "1900-02-29T00:00:00Z", "2100-02-29T00:00:00Z", "2026-02-29T00:00:00Z",
  "2026-01-01T24:00:00Z", "2026-01-01T00:60:00Z", "2026-01-01T00:00:60Z",
  "2026-00-01T00:00:00Z", "2026-13-01T00:00:00Z", "2026-01-00T00:00:00Z",
  "2026-01-01T00:00:00+14:01", "2026-01-01T00:00:00-14:01",
  "2026-01-01T00:00:00+15:00", "2026-01-01T00:00:00-15:00",
  "2026-01-01T00:00:00+05:60", "10000-01-01T00:00:00Z",
];
const extraValid = [
  "0001-01-01T00:00:00Z", "9999-12-31T23:59:59.999999Z",
  "2026-01-01T00:00:00.000001-14:00", "2026-01-01T00:00:00+14:00",
  "2100-02-28T00:00:00Z", "2400-02-29T23:59:59.999999Z",
  "2026-01-01T00:00:00.1+13:45", "2026-12-31T23:59:59.999999-12:00",
];
for (const [label, values, valid] of [
  ['original invalid', originalInvalid, false], ['original valid', originalValid, true],
  ['boundary invalid', extraInvalid, false], ['boundary valid', extraValid, true],
]) {
  test.each(values)(`reviewer ${label}: %s`, async (t) => {
    const id = uuid(1);
    const cursor = Buffer.from(JSON.stringify({v:1,t,i:id,r:101,c:1001})).toString('base64url');
    mocks.model.getRoomMessagesByRoomId.mockClear();
    const response = await read(11, {cursor});
    const reads = mocks.model.getRoomMessagesByRoomId.mock.calls;
    process.stdout.write(JSON.stringify({probe:label,input:t,status:response.statusCode,
      code:response.body?.code,historyReads:reads.length,keyset:reads[0]?.[0]?.keyset})+'\n');
    expect(response.statusCode).toBe(valid ? 200 : 400);
    if (valid) {
      expect(reads).toHaveLength(1);
      expect(reads[0][0].keyset).toEqual({createdAt:t,id});
    } else {
      expect(response.body.code).toBe('CHAT_CURSOR_INVALID');
      expect(reads).toHaveLength(0);
    }
  });
}
'''
for arg in sys.argv[1:]:
    target = Path(arg).resolve() / 'review-probes/calendar-review.test.mjs'
    target.write_text(harness + cases)
    print(target)
