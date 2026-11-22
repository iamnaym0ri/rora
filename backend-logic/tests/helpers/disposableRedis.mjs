// A disposable Redis for proofs: an internal network, no persistence, destroyed at the end. Mirrors
// disposablePostgres.mjs. `pause()` / `unpause()` freeze the server (a hung Redis); `stop()` always removes the
// container and its network.

import { execFileSync } from "node:child_process";

const IMAGE = "redis:7.4-alpine";

function docker(args) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
}

export async function startDisposableRedis(label = "proof", { image = IMAGE } = {}) {
  if (!/^[a-z0-9./_:-]+$/.test(image)) throw new Error("invalid image name");
  const name = `rora-${label}-redis-${process.pid}-${Date.now().toString(36)}`;
  docker(["network", "create", "--internal", name]);
  try {
    docker(["run", "-d", "--name", name, "--network", name, "--memory=256m", image, "redis-server", "--save", "", "--appendonly", "no"]);
  } catch (err) {
    docker(["network", "rm", name]);
    throw err;
  }
  const host = JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[name].IPAddress;
  let ready = false;
  for (let i = 0; i < 60 && !ready; i += 1) {
    try { ready = docker(["exec", name, "redis-cli", "ping"]).trim() === "PONG"; } catch { /* starting */ }
    if (!ready) await new Promise((r) => setTimeout(r, 250));
  }
  const stop = () => { try { docker(["rm", "-f", name]); } finally { try { docker(["network", "rm", name]); } catch { /* gone */ } } };
  if (!ready) { stop(); throw new Error("disposable_redis_not_ready"); }
  return {
    name, host, port: 6379, url: `redis://${host}:6379`, stop,
    pause: () => docker(["pause", name]),
    unpause: () => docker(["unpause", name]),
  };
}
