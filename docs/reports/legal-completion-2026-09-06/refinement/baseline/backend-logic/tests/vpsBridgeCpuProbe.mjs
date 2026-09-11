/**
 * Ask the bridge to pull 40 MiB through tsnet four times and report how much CPU
 * it burned doing it. Answers §6's question — CPU-bound, or waiting? — without
 * needing a pprof endpoint reachable from outside Railway's private network.
 */
const BRIDGE = process.env.BRIDGE_HEALTH_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET || "channel-hub-attachments";
const path = `/storage/v1/object/authenticated/${BUCKET}/__recon/ladder-40MiB.bin`;
(async () => {
  console.log(`CPUPROBE bridge=${BRIDGE} label=${process.env.CPU_PROBE_LABEL || "?"}`);
  const r = await fetch(`${BRIDGE}/recon/fetch?path=${encodeURIComponent(path)}&n=4`,
    { headers: { "x-recon-apikey": KEY }, signal: AbortSignal.timeout(400000) });
  const j = await r.json();
  console.log(`CPUPROBE gomaxprocs=${j.gomaxprocs} numcpu=${j.numcpu} goroutines=${j.goroutines} mtu=${j.mtu}`);
  console.log(`CPUPROBE cpu_user=${j.cpu_user_s?.toFixed(2)}s cpu_sys=${j.cpu_sys_s?.toFixed(2)}s ` +
              `wall=${j.wall_s?.toFixed(2)}s CORES_BUSY=${j.cores_busy?.toFixed(2)}`);
  for (const [i, run] of (j.runs || []).entries()) {
    console.log(`CPUPROBE run${i + 1} ${run.error || `${run.ms}ms ${run.mbit_s.toFixed(1)} Mbit/s ttfb ${run.ttfb_ms}ms`}`);
  }
  console.log("CPUPROBE-COMPLETE");
})().catch((e) => console.log("CPUPROBE ERROR", e.message));
