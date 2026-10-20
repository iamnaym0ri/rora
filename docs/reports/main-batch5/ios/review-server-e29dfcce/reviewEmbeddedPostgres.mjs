import EmbeddedPostgres from 'embedded-postgres';
import { createServer } from 'node:net';
import { mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
export async function startDisposablePostgres() {
  const probe=createServer(); await new Promise(r=>probe.listen(0,'127.0.0.1',r));
  const port=probe.address().port; await new Promise(r=>probe.close(r));
  const dir=await mkdtemp(resolve('../review-pg-'));
  const db=new EmbeddedPostgres({ databaseDir:dir,user:'postgres',password:'isolated-proof',port,persistent:false,
    postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{} });
  await db.initialise(); await db.start();
  return { connectionString:`postgres://postgres:isolated-proof@127.0.0.1:${port}/postgres`, async query(sql,params=[]) { const c=db.getPgClient(); await c.connect();
    try { return await c.query(sql,params); } finally { await c.end(); } }, stop:()=>db.stop() };
}
