import fs from 'node:fs';
const catalog=JSON.parse(fs.readFileSync(new URL('../../shared/legal/catalog.json',import.meta.url)));
const doc=catalog.documents['privacy:2026-09-12.r7:8724ced99a5003a0'];
if(doc?.sha256!=='8724ced99a5003a03d4d9b3b5e78fccc2814bda67c019871085ebf7c16474f06')throw Error('prepared_policy_changed');
const quote=value=>"'"+value.replaceAll("'","''")+"'";
export const policySql=`DO $$ BEGIN IF EXISTS(SELECT 1 FROM legal_documents WHERE id=${quote(doc.id)} AND (sha256<>${quote(doc.sha256)} OR content_text<>${quote(doc.contentText)})) THEN RAISE EXCEPTION 'immutable_policy_drift'; END IF; END $$;\nINSERT INTO legal_documents(id,kind,version,sha256,content_text) VALUES(${[doc.id,doc.kind,doc.version,doc.sha256,doc.contentText].map(quote).join(',')}) ON CONFLICT DO NOTHING;\n`;
