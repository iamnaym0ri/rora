import fs from 'node:fs';
import bcrypt from '../../../backend-logic/node_modules/bcrypt/bcrypt.js';
import { saveUser } from '../../../backend-logic/roraArch/models/identityModel.js';
import { supabase } from '../../../backend-logic/shared/db.js';
import { logger } from '../../../backend-logic/shared/logger.js';
if (process.env.RORA_DEPLOYMENT_TIER !== 'staging' || process.env.SUPABASE_URL !== 'http://gateway:8000' || new URL(process.env.DATABASE_URL).hostname !== 'db') throw new Error('Only the isolated Compose trial may be seeded');
const { error: emergencyError } = await supabase.from('platform_emergency_state').upsert({ id: 1, state: 'normal' }, { onConflict: 'id', ignoreDuplicates: true });
if (emergencyError) throw new Error('Local emergency-state initialization failed');
const { error: bucketError } = await supabase.storage.createBucket('rora-media', { public: false });
if (bucketError && !String(bucketError.message).includes('already exists')) throw new Error('Local private storage initialization failed');
const accounts = JSON.parse(fs.readFileSync(new URL('./.local/accounts.json', import.meta.url)));
const catalog = JSON.parse(fs.readFileSync(new URL('../../../shared/legal/catalog.json', import.meta.url)));
// Current public legal document bytes only. No change in effective selection.
for (const doc of Object.values(catalog.documents)) {
  const { error } = await supabase.from('legal_documents').upsert({ id: doc.id, kind: doc.kind, version: doc.version, sha256: doc.sha256, content_text: doc.contentText }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw Object.assign(new Error('Local legal catalog seed failed'), { code: error.code });
}
const { error: currentError } = await supabase.from('legal_current_documents').upsert({ singleton: true, terms_id: catalog.current.terms, privacy_id: catalog.current.privacy });
if (currentError) throw Object.assign(new Error('Local current legal selection failed'), { code: currentError.code });
for (const account of accounts) {
  const { data: existing, error: lookupError } = await supabase.from('rora').select('id').eq('username', account.username).maybeSingle();
  if (lookupError) throw new Error('Fixture lookup failed');
  const user = existing || await saveUser(account.username, await bcrypt.hash(account.password, 10), account.name, `${account.username}@example.test`, '1995-01-01');
  const { error } = await supabase.from('rora').update({ email_verified: true, created_via: 'password' }).eq('id', user.id);
  if (error) throw new Error('Fixture setup failed');
  logger.info({ context: 'mobile.fixture', userId: user.id }, 'Benign local adult fixture ready; legal acceptance will use the ordinary API');
}
