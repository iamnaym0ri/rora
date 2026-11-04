// Test subprocess preload. Never load the operator's .env into a relay test.
const path = require('node:path');
const root = path.resolve(__dirname, '../../../../../..');
const dotenv = require(path.join(root, 'backend-logic/node_modules/dotenv'));
dotenv.config = dotenv.configDotenv = () => ({ parsed: {} });
const fs = require('node:fs');
const read = fs.readFileSync;
fs.readFileSync = function(file, ...args) {
  if ((typeof file === 'string' || file instanceof URL) && /^\.env(?:\.|$)/.test(path.basename(String(file)))) {
    throw Error('Test isolation refused an environment file read');
  }
  return read.call(this, file, ...args);
};
