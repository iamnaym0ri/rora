// Review-only PostgreSQL WASM adapter. No network sockets or production config.
// Each simulated database is a separate PGlite engine; no interconnection/concurrency proof.
// Only pgcrypto extension creation is omitted: gen_random_uuid is built in.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const {PGlite}=await import(pathToFileURL(path.join(process.env.IMAC_PGLITE_ROOT,'node_modules/@electric-sql/pglite/dist/index.js')));
const engines=new Map();
class Client {
 constructor({connectionString}){this.name=connectionString.split('/').at(-1);}
 async connect(){if(!engines.has(this.name))engines.set(this.name,new PGlite());this.db=engines.get(this.name);await this.db.waitReady;}
 async query(sql,params){
   if(/^CREATE DATABASE \w+$/.test(sql.trim())){engines.set(sql.trim().split(' ').at(-1),new PGlite());return{rows:[]};}
   sql=sql.replaceAll('CREATE EXTENSION IF NOT EXISTS pgcrypto;','');
   if(params?.length)return this.db.query(sql,params);
   return (await this.db.exec(sql)).at(-1)||{rows:[]};
 }
 async end(){}
}
export default {Client};
export async function startDisposablePostgres(){
 return {connectionString:'pglite:///postgres',stop:async()=>{for(const db of engines.values())await db.close();engines.clear();}};
}
