import { describe, it, expect, vi } from 'vitest';
vi.mock('../../shared/legal/releaseGuard.mjs', () => ({ assertLegalReleaseReady: vi.fn() }));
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
    expect(()=>assertLegalProviderBoundary('translation','openai')).not.toThrow();
    expect(()=>assertLegalProviderBoundary('translation','anthropic')).toThrow(/notice/);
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
  it('scheduler runs maintenance and sweep, avoids overlap and can be stopped', async () => {
    vi.useFakeTimers();
    let release;
    const sweep=vi.fn(()=>new Promise(resolve=>{ release=()=>resolve({due:0,purged:0,failed:0,skipped:0}); }));
    const maintenance=vi.fn(async()=>({}));
    const scheduler=startAccountLifecycleScheduler({enabled:true,sweep,maintenance,intervalMs:1000});
    await vi.advanceTimersByTimeAsync(2000);
    expect(sweep).toHaveBeenCalledTimes(1);expect(maintenance).toHaveBeenCalledTimes(1);
    release();await vi.advanceTimersByTimeAsync(0);
    scheduler.stop();await vi.advanceTimersByTimeAsync(5000);
    expect(sweep).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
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
