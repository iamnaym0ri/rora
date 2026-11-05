import { afterEach, describe, expect, test, vi } from 'vitest';
const store = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock('../shared/db.js', () => ({ supabase: store }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
import { callStateQuery, callHistoryQuery, validateCallQuery } from '../roraArch/schemas/callReadSchema.js';
import { createCallSchema } from '../roraArch/schemas/createCallSchema.js';
import { lifecycleResult, transitionCall, createLifecycleCall, startCallLifecycleScheduler } from '../roraArch/services/callLifecycle.js';
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });
describe('call state/history validation and truthful unavailable receipts', () => {
 test.each(['0','-1','1 OR 1=1','9223372036854775808','1.5',''])('rejects session id %s', sessionId => expect(callStateQuery.safeParse({sessionId}).success).toBe(false));
 test('accepts bigint id as text, opaque keyset, bounded pagination and correct target context', () => {
  expect(callStateQuery.parse({sessionId:'9223372036854775807'}).sessionId).toBe('9223372036854775807');
  expect(callHistoryQuery.parse({threadId:'42',before:'MTI',limit:'50'})).toMatchObject({scope:'main',limit:50,before:'MTI'});
  for (const q of [{threadId:'42',limit:51},{threadId:'42',before:'MA'},{threadId:'42',before:'MTI='},{threadId:'v',scope:'verse'},{threadId:'42',verseKey:'aesthetics'}]) expect(callHistoryQuery.safeParse(q).success).toBe(false);
  expect(callHistoryQuery.safeParse({threadId:'v',scope:'verse',verseKey:'aesthetics'}).success).toBe(true);
 });
 test('Express query getter remains untouched; invalid query stops handler', () => {
  const req = { get query() { return {sessionId:'12'}; } }, next = vi.fn(), res = {status:vi.fn().mockReturnThis(), json:vi.fn(),setHeader:vi.fn()};
  validateCallQuery(callStateQuery)(req,res,next);expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','private, no-store');expect(req.callQuery).toEqual({sessionId:'12'});expect(next).toHaveBeenCalledOnce();
  validateCallQuery(callStateQuery)({query:{sessionId:'invalid'}},res,next);expect(res.status).toHaveBeenCalledWith(400);expect(next).toHaveBeenCalledOnce();
 });
 test('create accepts optional UUID and keeps unkeyed old-client schema compatible', () => {
  expect(createCallSchema.safeParse({scope:'main',threadId:'42'}).success).toBe(true);
  expect(createCallSchema.safeParse({scope:'main',threadId:'42',operationId:'not-a-key'}).success).toBe(false);
 });
 test('RPC absence/errors never become an ended or not-received receipt', async () => {
  store.rpc.mockResolvedValueOnce({error:{code:'unavailable'}}).mockResolvedValueOnce({data:null});
  await expect(transitionCall('12')).rejects.toMatchObject({status:503,code:'call_state_unavailable'});
  await expect(transitionCall('12')).rejects.toMatchObject({status:503});
  expect(()=>lifecycleResult({session:{lifecycle_version:2}})).toThrow('Call state unavailable');
  expect(lifecycleResult({session:null})).toEqual({session:null});
 });
 test('RPC failure has no legacy create fallback; key collision remains a conflict', async () => {
  const a={scope:'main',threadId:'42',identity:{identityValue:1},operationId:'fixture'};
  store.rpc.mockResolvedValueOnce({error:{code:'db'}}).mockResolvedValueOnce({data:{conflict:true}});
  await expect(createLifecycleCall(a)).rejects.toMatchObject({status:503});
  expect(await createLifecycleCall(a)).toEqual({conflict:true});expect(store.from).not.toHaveBeenCalled();
 });
 test('scheduler survives suspension/restart, skips overlapping work and retries failure', async () => {
  vi.useFakeTimers();let finish;const pending=new Promise(resolve=>{finish=resolve;});
  const run=vi.fn().mockReturnValueOnce(pending).mockRejectedValueOnce(Error('synthetic')).mockResolvedValue({});const log={warn:vi.fn()};
  const s=startCallLifecycleScheduler({run,log});await vi.advanceTimersByTimeAsync(3000);expect(run).toHaveBeenCalledTimes(1);
  finish();await Promise.resolve();await vi.advanceTimersByTimeAsync(1000);expect(log.warn).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1000);expect(run).toHaveBeenCalledTimes(3);s.stop();await vi.advanceTimersByTimeAsync(2000);expect(run).toHaveBeenCalledTimes(3);
  const restarted=startCallLifecycleScheduler({run,log});expect(run).toHaveBeenCalledTimes(4);restarted.stop();
 });
});
