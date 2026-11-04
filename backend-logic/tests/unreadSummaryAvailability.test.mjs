import { beforeEach, expect, test, vi } from 'vitest';
const f = vi.hoisted(() => ({ direct: 4, lookInto: 7,
  main: vi.fn(), look: vi.fn(), warns: vi.fn() }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ countUnreadThreads: f.main }));
vi.mock('../roraArch/services/lookIntoService.js', () => ({ countUnreadLookInto: f.look }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: f.warns, error() {}, info() {}, debug() {} } }));
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
const { getUnreadSummary } = await import('../roraArch/services/messagingService.js');
const invoke = async () => {
  const res = { statusCode: 200, headers: {}, status(n) { this.statusCode = n; return this; },
    json(body) { this.body = body; return this; }, set(k,v) { this.headers[k] = v; } };
  await getUnreadSummary({ user: { id: 501 } }, res); return res;
};
beforeEach(() => {
  f.direct=4; f.lookInto=7; vi.clearAllMocks();
  f.main.mockImplementation(async () => { if (f.direct instanceof Error) throw f.direct; return f.direct; });
  f.look.mockImplementation(async () => { if (f.lookInto instanceof Error) throw f.lookInto; return f.lookInto; });
});
test('actual handler preserves numeric fields and marks both successful rails fresh', async () => {
  f.direct='4'; const res=await invoke();
  expect(res.statusCode).toBe(200);
  expect(res.body).toEqual({ direct:4, lookInto:7, total:11, available:{direct:true,lookInto:true}, lookIntoScope:'direct_messages_and_listed_channels', measuredAt:expect.any(String) });
  expect(Number.isFinite(Date.parse(res.body.measuredAt))).toBe(true);
  expect(res.headers['Cache-Control']).toBe('private, no-store');
  expect(f.main).toHaveBeenCalledExactlyOnceWith(501); expect(f.look).toHaveBeenCalledExactlyOnceWith(501);
});
test.each(['direct','lookInto','both'])('a failed %s read never becomes an available zero; other rail survives',async rail=>{
  if(rail!=='lookInto') f.direct=Error('fixture direct read');
  if(rail!=='direct') f.lookInto=Error('fixture look read');
  const res=await invoke(); expect(res.statusCode).toBe(200);
  const direct=rail==='lookInto', lookInto=rail==='direct';
  expect(res.body).toMatchObject({ direct:direct?4:0,lookInto:lookInto?7:0,total:direct?4:lookInto?7:0,available:{direct,lookInto} });
  expect(f.warns).toHaveBeenCalledTimes(rail==='both'?2:1);
});
test('true zero remains available',async()=>{
  f.direct=0; f.lookInto='0'; expect((await invoke()).body).toMatchObject({direct:0,lookInto:0,total:0,available:{direct:true,lookInto:true}});
});
test.each([null,undefined,'',false,-1,1.5,NaN,Infinity,{},[],['7'],'-1','1.5','9007199254740992'])('malformed rail %# is unavailable and does not erase the other rail',async value=>{
  f.lookInto=value; expect((await invoke()).body).toMatchObject({direct:4,lookInto:0,total:4,available:{direct:true,lookInto:false}});
});
test('independent rail reads overlap rather than waiting sequentially',async()=>{
  let finishMain,finishLook;
  f.main.mockImplementation(()=>new Promise(resolve=>{finishMain=resolve;}));
  f.look.mockImplementation(()=>new Promise(resolve=>{finishLook=resolve;}));
  const pending=invoke(); await new Promise(resolve=>setImmediate(resolve));
  expect(finishMain).toBeTypeOf('function'); expect(finishLook).toBeTypeOf('function');
  finishLook(8); finishMain(9); expect((await pending).body.total).toBe(17);
});
test('unsafe combined total fails instead of publishing a rounded count',async()=>{
  f.direct=Number.MAX_SAFE_INTEGER; f.lookInto=1;
  const res=await invoke(); expect(res.statusCode).toBe(500); expect(res.body).not.toHaveProperty('total');
});
