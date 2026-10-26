// Review-only launcher replacement; copy to snapshot tests/helpers. No product or assertion change.
import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
const cleanup=[];
const exit=process.exit.bind(process);
process.exit=(code)=>{Promise.allSettled(cleanup).then(()=>exit(code));};
export async function startDisposablePostgres(label='imac-review') {
 const databaseDir=fs.mkdtempSync(path.join(os.tmpdir(),'imac-ad8-'+label+'-'));
 const port=57000+Math.floor(Math.random()*4000);
 const engine=new EmbeddedPostgres({databaseDir,user:'postgres',password:'postgres',port,persistent:false,postgresFlags:['-c','listen_addresses=127.0.0.1']});
 await engine.initialise(); await engine.start();
 const connectionString=`postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
 const client=new pg.Client({connectionString});await client.connect();
 process.stdout.write('IMAC ENGINE '+(await client.query('SELECT version() AS v')).rows[0].v+'\n');await client.end();
 return {connectionString,host:'127.0.0.1',port,stop(){const p=engine.stop();cleanup.push(p);return p;},async query(sql,params=[]){const c=new pg.Client({connectionString});await c.connect();try{return await c.query(sql,params);}finally{await c.end();}}};
}
