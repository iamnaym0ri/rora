// Import before service contracts that use default clients. Never load the
// workspace's real credentials or permit mail/model/database HTTP requests.
import dotenv from 'dotenv';
dotenv.config = () => ({ parsed: {} });
process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-test-key';
process.env.EMAIL_SENDER_MODE = 'log';
process.env.RORA_ACCOUNT_LIFECYCLE_SCHEDULER = 'false';
globalThis.fetch = async () => { throw new Error('Network forbidden in isolated service contract'); };
