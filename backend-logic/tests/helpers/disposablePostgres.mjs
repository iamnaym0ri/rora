// A disposable PostgreSQL 17.6 for proofs — unpublished, internal network,
// trust auth inside the container only, destroyed at the end. The same image
// the data plane runs, so a proof exercises the real dialect.
//
// Used the way `tests/recoveryArchive.pgproof.mjs` does; extracted so other
// proofs share one shape rather than each carrying its own docker incantation.

import { execFileSync } from "node:child_process";
import pg from "pg";

const IMAGE = "public.ecr.aws/supabase/postgres:17.6.1.165";

function docker(args, input) {
  return execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], input, maxBuffer: 64 * 1024 * 1024 });
}

/**
 * Start a container and return `{ host, port, connectionString, query, stop }`.
 * `stop()` always removes the container and its network.
 */
export async function startDisposablePostgres(label = "proof") {
  const name = `rora-${label}-${process.pid}-${Date.now().toString(36)}`;
  docker(["network", "create", "--internal", name]);
  try {
    docker([
      "run", "-d", "--name", name, "--network", name, "--label", "rora.restore=quarantine",
      "--memory=512m", "--cpus=1", "--tmpfs", "/tmp:rw,size=256m,mode=1777", "--user", "postgres",
      "--entrypoint", "/bin/sh", IMAGE, "-c",
      "initdb -D /tmp/proof -U postgres -A trust >/dev/null && echo 'host all all 0.0.0.0/0 trust' >> /tmp/proof/pg_hba.conf && exec postgres -D /tmp/proof -c listen_addresses='*'",
    ]);
  } catch (err) {
    docker(["network", "rm", name]);
    throw err;
  }
  const host = JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[name].IPAddress;
  let ready = false;
  for (let i = 0; i < 60 && !ready; i += 1) {
    try { docker(["exec", name, "pg_isready", "-U", "postgres"]); ready = true; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  const stop = () => { try { docker(["rm", "-f", name]); } finally { try { docker(["network", "rm", name]); } catch { /* gone */ } } };
  if (!ready) { stop(); throw new Error("disposable_postgres_not_ready"); }
  const connectionString = `postgres://postgres@${host}:5432/postgres`;
  return {
    name, host, port: 5432, connectionString, stop,
    async query(sql, params = []) {
      const client = new pg.Client({ connectionString });
      await client.connect();
      try { return await client.query(sql, params); } finally { await client.end(); }
    },
  };
}
