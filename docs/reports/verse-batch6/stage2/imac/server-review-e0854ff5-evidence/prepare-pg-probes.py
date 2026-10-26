from pathlib import Path
r=Path(__file__).resolve().parents[6];e=Path(__file__).resolve().parent;s=r/'.b6-builds/server review e0854ff5/backend-logic'
p=(s/'tests/verseB6S2ResourceIntegrityPgProof.mjs').read_text()
anchor='  await client.query(MIGRATION5);'
before='''
  // Independent migration preservation probe. Establish synthetic runtime SELECT
  // before the snapshot; neither migration nor production authority is altered.
  await client.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='imac_runtime') THEN CREATE ROLE imac_runtime; END IF; END $$;
    GRANT USAGE ON SCHEMA public TO imac_runtime; GRANT SELECT ON verse_resources TO imac_runtime;`);
  const snapshotRows = async () => (await client.query(`SELECT to_jsonb(r)-'client_operation_id'-'client_request_hash' AS data, xmin::text, ctid::text FROM verse_resources r ORDER BY id`)).rows;
  const snapshotCatalog = async () => ({
    rel:(await client.query(`SELECT relrowsecurity,relforcerowsecurity,relacl FROM pg_class WHERE oid='verse_resources'::regclass`)).rows,
    policies:(await client.query(`SELECT * FROM pg_policies WHERE tablename='verse_resources' ORDER BY policyname`)).rows,
    constraints:(await client.query(`SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='verse_resources'::regclass ORDER BY conname`)).rows,
    functions:(await client.query(`SELECT oid::text,proname,prosrc,proacl,prosecdef FROM pg_proc WHERE pronamespace='public'::regnamespace ORDER BY oid`)).rows
  });
  const migrationRowsBefore=await snapshotRows();
  const catalogBefore=await snapshotCatalog();
'''
p=p.replace(anchor,before+anchor,1)
anchor='  const cols = (await client.query('
p=p.replace(anchor,'''  check("IMAC M5 full existing rows/xmin/ctid unchanged after apply twice", JSON.stringify(migrationRowsBefore)===JSON.stringify(await snapshotRows()), `rows=${migrationRowsBefore.length}`);
  check("IMAC M5 table RLS, grants, policies, constraints/FKs and public functions unchanged", JSON.stringify(catalogBefore)===JSON.stringify(await snapshotCatalog()));
  await client.query('SET ROLE imac_runtime');
  const runtimeColumns=await client.query('SELECT client_operation_id,client_request_hash FROM verse_resources LIMIT 1');
  await client.query('RESET ROLE');
  check("IMAC M5 synthetic runtime SELECT inherits table SELECT grant", runtimeColumns.fields.map(f=>f.name).join(',')==='client_operation_id,client_request_hash');
'''+anchor,1)
anchor='} catch (err) {\n  check("proof ran to completion"'
extra='''
  // Two physical DB connections and a storage barrier force both creates past
  // the initial no-row read before either INSERT. Storage and admission doubles.
  const c2=new pg.Client({connectionString:pgdb.connectionString,types:{getTypeParser:(oid,format)=>(oid===20?Number:oid===1184?(v)=>new Date(v).toISOString():pg.types.getTypeParser(oid,format))}});
  await c2.connect();
  const db2=createPgRestSubset(c2,{log});
  const priorUpload=service.__deps.uploadResourceObject, priorDelete=service.__deps.deleteResourceObject, priorAdmission=service.__deps.admitResourceMedia;
  let uploadCount=0;const deletedKeys=[];let releaseUploads;const barrier=new Promise(resolve=>{releaseUploads=resolve;});
  service.__deps.uploadResourceObject=async ({file})=>{
    const n=++uploadCount; if(n===2) releaseUploads(); await barrier;
    return {storage_bucket:'rora-resource-private',storage_object_key:`imac-race/${n}.png`,storage_access_mode:'private',mime_type:file.mimetype,size_bytes:file.buffer.length,original_filename:file.originalname};
  };
  service.__deps.deleteResourceObject=async ({objectKey})=>{deletedKeys.push(objectKey);return {ok:true};};
  service.__deps.admitResourceMedia=async ()=>({view:{admission:{state:'checking'}}});
  try {
    const raceUploadKey='a82b87ec-9b66-4de2-9360-b798330e37cd';
    const file={buffer:Buffer.from('synthetic image bytes'),originalname:'race.png',mimetype:'image/png',size:21};
    const payload={resource_type:'image',title:'Race',visibility:'members'};
    const op=await service.resourceOperationFrom(raceUploadKey,{verseId:VERSE,userId:OWNER,payload,file});
    const answers=await Promise.all([db,db2].map(conn=>service.createResource({verseId:VERSE,userId:OWNER},payload,file,conn,{operation:op.operation})));
    const rows=(await client.query('SELECT id::text,storage_object_key FROM verse_resources WHERE client_operation_id=$1',[raceUploadKey])).rows;
    check("IMAC race separate connections: one row, two answers, loser object only removed",rows.length===1 && answers.every(a=>a.ok&&a.resource.id===rows[0].id) && answers.filter(a=>a.replayed).length===1 && uploadCount===2 && deletedKeys.length===1 && deletedKeys[0]!==rows[0].storage_object_key,JSON.stringify({rows,answers:answers.map(a=>({ok:a.ok,replayed:a.replayed,code:a.code})),uploadCount,deletedKeys}));
  } finally {service.__deps.uploadResourceObject=priorUpload;service.__deps.deleteResourceObject=priorDelete;service.__deps.admitResourceMedia=priorAdmission;await c2.end();}
  const beforeRollback=await snapshotRows();
  await client.query(fs.readFileSync(path.join(sqlDir,'B6S2_2026-10-26_verse_resource_operation_identity.rollback.sql'),'utf8'));
  const dropped=(await client.query(`SELECT column_name FROM information_schema.columns WHERE table_name='verse_resources' AND column_name IN ('client_operation_id','client_request_hash')`)).rows;
  check("IMAC M5 rollback preserves resource rows/xmin/ctid and drops only operation identity",JSON.stringify(beforeRollback)===JSON.stringify(await snapshotRows()) && dropped.length===0 && (await client.query("SELECT to_regclass('verse_resources_client_operation_key') AS idx")).rows[0].idx===null);
'''
assert anchor in p
p=p.replace(anchor,extra+anchor,1)
(e/'independent-pg.mjs').write_text(p);(s/'tests/imacResourceOperationPgProof.mjs').write_text(p)
runner=e/'run-review.py';text=runner.read_text().replace("'pg': [", "'pg-independent': [('independent-pg',['--loader','./tests/helpers/imac-pg-loader.mjs','tests/imacResourceOperationPgProof.mjs'])],\n 'pg': [");runner.write_text(text)
