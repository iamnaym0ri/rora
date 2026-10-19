// Local review adapter: isolated cluster, loopback only, ephemeral port.
// Docker is not installed on this iMac; the six source assertions stay unchanged.
import EmbeddedPostgres from 'embedded-postgres';
import pg from 'pg';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
export async function startDisposablePostgres() {
  const port = await new Promise((resolve,reject) => {
    const server=net.createServer(); server.on('error',reject);
    server.listen(0,'127.0.0.1',()=>{const p=server.address().port; server.close(()=>resolve(p));});
  });
  const databaseDir=await mkdtemp(join(tmpdir(),'rora-b5-review-d8-'));
  const instance=new EmbeddedPostgres({databaseDir,port,user:'postgres',password:'disposable-review-only',
    persistent:false,postgresFlags:['-c','listen_addresses=127.0.0.1'],onLog:()=>{},onError:()=>{}});
  try { await instance.initialise(); await instance.start(); }
  catch(err) { await instance.stop().catch(()=>{}); throw err; }
  const connectionString=`postgres://postgres:disposable-review-only@127.0.0.1:${port}/postgres`;
  return {connectionString,
    async query(sql,params) { const client=new pg.Client({connectionString}); await client.connect();
      try { return await client.query(sql,params); } finally { await client.end(); } },
    async stop() { try { await instance.stop(); } finally { await rm(databaseDir,{recursive:true,force:true}); } }
  };
}
