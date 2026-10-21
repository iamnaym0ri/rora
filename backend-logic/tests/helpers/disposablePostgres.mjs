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
export async function startDisposablePostgres(label = "proof", { bootstrapUser = "postgres", dataTmpfsMb = 256, preload = [], image = IMAGE } = {}) {
  // `image` defaults to the data plane's own image. A small proof that needs
  // no Supabase extension may name a cached stock PostgreSQL of the same
  // major (e.g. "postgres:17") on a host without the Supabase image.
  if (!/^[a-z0-9./_:-]+$/.test(image)) throw new Error("invalid image name");
  // `bootstrapUser` mirrors the cluster being rehearsed: the production data
  // plane's bootstrap superuser is `supabase_admin`, and a roles dump from it
  // alters `postgres` into a non-superuser — which the bootstrap role of a
  // plain container refuses.
  if (!/^[a-z_][a-z0-9_]*$/.test(bootstrapUser)) throw new Error("invalid bootstrap user");
  // A full production dump creates extensions that must be preloaded
  // (pg_net, pg_stat_statements); a small proof needs none of them.
  if (!preload.every((name) => /^[a-z_]+$/.test(name))) throw new Error("invalid preload library name");
  const preloadFlag = preload.length ? ` -c shared_preload_libraries='${preload.join(",")}'` : "";
  const name = `rora-${label}-${process.pid}-${Date.now().toString(36)}`;
  docker(["network", "create", "--internal", name]);
  try {
    docker([
      "run", "-d", "--name", name, "--network", name, "--label", "rora.restore=quarantine",
      "--memory=1024m", "--cpus=2", "--tmpfs", `/tmp:rw,size=${Math.max(64, Number(dataTmpfsMb) | 0)}m,mode=1777`, "--user", "postgres",
      "--entrypoint", "/bin/sh", image, "-c",
      `initdb -D /tmp/proof -U ${bootstrapUser} -A trust >/dev/null && echo 'host all all 0.0.0.0/0 trust' >> /tmp/proof/pg_hba.conf && exec postgres -D /tmp/proof -c listen_addresses='*'${preloadFlag}`,
    ]);
  } catch (err) {
    docker(["network", "rm", name]);
    throw err;
  }
  const host = JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[name].IPAddress;
  let ready = false;
  for (let i = 0; i < 60 && !ready; i += 1) {
    try { docker(["exec", name, "pg_isready", "-U", bootstrapUser]); ready = true; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  const stop = () => { try { docker(["rm", "-f", name]); } finally { try { docker(["network", "rm", name]); } catch { /* gone */ } } };
  if (!ready) { stop(); throw new Error("disposable_postgres_not_ready"); }
  const connectionString = `postgres://${bootstrapUser}@${host}:5432/postgres`;
  return {
    name, host, port: 5432, connectionString, bootstrapUser, stop,
    async query(sql, params = []) {
      const client = new pg.Client({ connectionString });
      await client.connect();
      try { return await client.query(sql, params); } finally { await client.end(); }
    },
  };
}
