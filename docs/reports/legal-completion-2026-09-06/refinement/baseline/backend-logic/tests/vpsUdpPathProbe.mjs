/**
 * UDP path characterisation, Railway -> OVH.
 *
 * WireGuard (and therefore every direct Tailscale path) is UDP. The raw TCP test
 * reached ~1 Gbit/s on the same pair of hosts while the tunnel reached ~30 Mbit/s
 * with both endpoints idle, so the natural next question is whether UDP is treated
 * differently from TCP on this path.
 *
 * It also characterises the MTU boundary from §10 directly: each datagram size is
 * blasted separately, so "packets above size X do not arrive" is measured rather
 * than inferred from an HTTP transfer that hangs.
 */
import dgram from "node:dgram";
const HOST = process.env.UDP_BENCH_HOST, PORT = Number(process.env.UDP_BENCH_PORT || 19999);
if (!HOST) { console.log("UDP no UDP_BENCH_HOST"); process.exit(0); }

const SIZES = [1000, 1100, 1200, 1280, 1400, 1472];
const PER_SIZE = 4000;

const sock = dgram.createSocket("udp4");
const send = (buf) => new Promise((res) => sock.send(buf, PORT, HOST, () => res()));

(async () => {
  await new Promise((r) => sock.bind(r));
  for (const size of SIZES) {
    const buf = Buffer.alloc(size, 0x41);
    buf.writeUInt16BE(size, 0);
    const t0 = performance.now();
    for (let i = 0; i < PER_SIZE; i++) {
      buf.writeUInt32BE(i, 2);
      await send(buf);
    }
    const ms = performance.now() - t0;
    const bytes = size * PER_SIZE;
    console.log(`UDP size=${String(size).padEnd(5)} sent=${PER_SIZE} ${ms.toFixed(0)}ms ` +
                `offered=${((bytes * 8) / (ms / 1000) / 1e6).toFixed(1)} Mbit/s`);
    await new Promise((r) => setTimeout(r, 1500));   // let the receiver drain and report
  }
  sock.close();
  console.log("UDP-COMPLETE");
})();
