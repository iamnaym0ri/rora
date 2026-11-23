import { describe, it, expect, vi } from 'vitest';
vi.mock('../../shared/legal/releaseGuard.mjs', async (importOriginal) => ({ ...(await importOriginal()), assertLegalReleaseReady: vi.fn() }));
import { validateShownLegal, legalCatalog } from '../roraArch/contracts/legalCatalog.js';
import { assertLegalInputBoundary, assertLegalProviderBoundary } from '../intelligenceArch/contract/legalInputBoundary.mjs';
import { numericOperationalSummary } from '../observerArch/contextBuilder.js';

vi.mock('../controlPlaneArch/intelligence.js', () => ({ INTELLIGENCE_TIER: { FAST: 'fast', CRITICAL: 'critical' } }));
vi.mock('../observerArch/config.js', () => ({ observerConfig: () => ({ contextChars: { fast: 1000 } }) }));
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../roraArch/services/accountDeletionService.js', () => ({ runDeletionSweep: vi.fn() }));
import { startAccountLifecycleScheduler } from '../roraArch/services/accountLifecycleScheduler.js';

describe('legal release boundaries', () => {
  it('binds submissions to actual shown bytes and refuses missing or stale identifiers', () => {
    const shown = { idempotencyKey: '11111111-1111-4111-8111-111111111111',
      ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key,id])=>[key,{id,sha256:legalCatalog.documents[id].sha256}])) };
    expect(validateShownLegal({ shownLegal: shown })).toBe(shown);
    expect(()=>validateShownLegal({})).toThrow();
    expect(()=>validateShownLegal({ shownLegal:{...shown,privacy:{...shown.privacy,sha256:'0'.repeat(64)}} })).toThrow(/changed/);
  });
  it('contains queued naming/operational inputs and image parts before provider access', () => {
    // Release 2.2.19g: setup text goes to Anthropic only (Privacy Policy r15).
    expect(()=>assertLegalProviderBoundary('translation','anthropic')).not.toThrow();
    expect(()=>assertLegalProviderBoundary('translation','openai')).toThrow(/notice/);
    for(const workload of ['aesthetic_naming','observability'])expect(()=>assertLegalInputBoundary({workload,content:[{type:'text',text:'PRIVATE CACHED SAMPLE'}]})).toThrow();
    expect(()=>assertLegalInputBoundary({workload:'translation',content:[{type:'image_url',url:'PRIVATE URL'}]})).toThrow();
    expect(()=>assertLegalInputBoundary({workload:'translation',content:[{type:'text',text:'User-requested setup brief'}]})).not.toThrow();
  });
  it('operational AI summary excludes arbitrary strings, IDs and free-form keys', () => {
    const summary = numericOperationalSummary({anomaly:{id:'person',reason:'PRIVATE TEXT',occurrences:3},evidence:[{url:'PRIVATE URL',count:4,'PRIVATE EMAIL':2}]});
    expect(JSON.stringify(summary)).not.toMatch(/PRIVATE|person|EMAIL/);
    expect(summary.anomaly.occurrences).toBe(3);
    expect(summary.evidence[0].count).toBe(4);
  });
  // The scheduler claims a durable lease per job (essential_worker_v1) before it
  // runs anything. This stand-in follows the database function's rules: a claim
  // succeeds only with no live lease and the job due; success or failure makes
  // the job due again 60 seconds later. The earlier version of this test passed
  // `sweep`/`maintenance` without a lease, so every claim failed on the mocked
  // client and the sweep was never reached — a stale test, not a timer fault.
  function durableLeases() {
    const rows = new Map(); const calls = [];
    const lease = vi.fn(async (_fn, { p_name, p_action, p_token }) => {
      calls.push(`${p_action}:${p_name}`);
      const now = Date.now(); const row = rows.get(p_name) || { leaseUntil: 0, nextDueAt: 0, token: null };
      if (p_action === 'claim') {
        if (row.leaseUntil > now || row.nextDueAt > now) return null;
        Object.assign(row, { token: `token-${calls.length}`, leaseUntil: now + 120_000 }); rows.set(p_name, row);
        return { token: row.token };
      }
      if (row.token !== p_token || row.leaseUntil <= now) throw new Error('worker_claim_lost');
      if (p_action === 'renew') { row.leaseUntil = now + 120_000; return {}; }
      Object.assign(row, { token: null, leaseUntil: 0, nextDueAt: now + 60_000, last: p_action });
      return {};
    });
    return { lease, calls, rows };
  }
  const quiet = { info() {}, error() {} };

  it('scheduler defaults to one tick per minute plus a tick at start', () => {
    const spy = vi.spyOn(globalThis, 'setInterval');
    const { lease } = durableLeases();
    const scheduler = startAccountLifecycleScheduler({ enabled: true, jobs: [], lease, log: quiet });
    expect(spy).toHaveBeenCalledWith(expect.any(Function), 60_000);
    scheduler.stop(); spy.mockRestore();
    expect(startAccountLifecycleScheduler({ enabled: false }).enabled).toBe(false);
  });

  it('scheduler claims a lease, runs due jobs in order, avoids overlap, waits for the next due time and stops', async () => {
    vi.useFakeTimers();
    const { lease, calls } = durableLeases();
    let release;
    const sweep = vi.fn(() => new Promise((resolve) => { release = () => resolve({ due: 1, purged: 1, failed: 0, skipped: 0 }); }));
    const learning = vi.fn(async () => ({ completed: 0, failed: 0 }));
    const scheduler = startAccountLifecycleScheduler({ enabled: true, lease, intervalMs: 1000, log: quiet,
      jobs: [{ name: 'account_deletion', run: sweep }, { name: 'learning_cleanup', run: learning }] });
    await vi.advanceTimersByTimeAsync(2000); // the start tick and two interval ticks
    expect(sweep).toHaveBeenCalledTimes(1); // later ticks do not overlap the running one
    expect(learning).toHaveBeenCalledTimes(0); // jobs run in order within a tick
    expect(calls.filter((c) => c === 'claim:essential.account_deletion')).toHaveLength(1);
    release(); await vi.advanceTimersByTimeAsync(0);
    expect(learning).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(expect.arrayContaining(['succeeded:essential.account_deletion', 'succeeded:essential.learning_cleanup']));
    await vi.advanceTimersByTimeAsync(30_000); // ticks every second, but nothing is due for 60 seconds
    expect(sweep).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(31_000); // due again: the next tick claims and runs
    expect(sweep).toHaveBeenCalledTimes(2);
    release(); await vi.advanceTimersByTimeAsync(0);
    scheduler.stop(); await vi.advanceTimersByTimeAsync(180_000);
    expect(sweep).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('a failing or unfinished job is recorded as failed and never stops the independent jobs', async () => {
    vi.useFakeTimers();
    const { lease, calls } = durableLeases();
    const pending = vi.fn(async () => ({ due: 1, purged: 0, failed: 1 }));
    const broken = vi.fn(async () => { throw Object.assign(new Error('x'), { code: 'media_purge_pending' }); });
    const retention = vi.fn(async () => ({ removed: 2 }));
    const scheduler = startAccountLifecycleScheduler({ enabled: true, lease, intervalMs: 1000, log: quiet,
      jobs: [{ name: 'account_deletion', run: pending }, { name: 'blocked_calls', run: broken }, { name: 'legal_expired_records', run: retention }] });
    await vi.advanceTimersByTimeAsync(10);
    expect(retention).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(expect.arrayContaining(['failed:essential.account_deletion', 'failed:essential.blocked_calls', 'succeeded:essential.legal_expired_records']));
    scheduler.stop(); vi.useRealTimers();
  });
});

it('catalog rejects drift between displayed content and hashed bytes, and legacy stamps cannot accept a later release', async () => {
  const { assertLegalCatalog } = await import('../roraArch/contracts/legalCatalog.js');
  const { permitsLegacyLegalSettings } = await import('../roraArch/contracts/legalPolicy.js');
  const bad=structuredClone(legalCatalog);bad.documents[bad.current.terms].content.title='Changed without a new hash';
  expect(()=>assertLegalCatalog(bad)).toThrow(/mismatch/);
  expect(permitsLegacyLegalSettings({terms_id:'terms:new',privacy_id:legalCatalog.current.privacy})).toBe(false);
  expect(permitsLegacyLegalSettings({terms_id:legalCatalog.current.terms,privacy_id:legalCatalog.current.privacy})).toBe(true);
});
