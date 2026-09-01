'use strict';

const assert = require('node:assert/strict');
const {
  REQUIRED_DATABASE_ENV,
  createRegressionDatabaseConfig,
  redactRegressionDatabaseError,
} = require('./regressionDatabaseConfig.cjs');

assert.equal(REQUIRED_DATABASE_ENV, 'DATABASE_URL');

assert.throws(
  () => createRegressionDatabaseConfig({}),
  (error) => (
    error.code === 'REGRESSION_DATABASE_URL_REQUIRED'
    && error.message.includes('DATABASE_URL')
    && error.message.includes('did not run')
  ),
);

assert.throws(
  () => createRegressionDatabaseConfig({ DATABASE_URL: 'https://db.invalid/example' }),
  (error) => error.code === 'REGRESSION_DATABASE_URL_INVALID',
);

const fakeUsername = ['scanner', 'user'].join('_');
const fakePassword = ['scanner', 'password'].join('_');
const fakeHost = ['db', 'invalid'].join('.');
const fakeUrl = [
  'postgresql',
  '://',
  fakeUsername,
  ':',
  fakePassword,
  '@',
  fakeHost,
  ':5432/regression',
].join('');

const config = createRegressionDatabaseConfig({ DATABASE_URL: `  ${fakeUrl}  ` });
assert.equal(config.connectionString, fakeUrl);
assert.deepEqual(config.ssl, { rejectUnauthorized: false });

const redacted = redactRegressionDatabaseError(
  new Error(`connection failed for ${fakeUsername}:${fakePassword} at ${fakeHost}; ${fakeUrl}`),
  fakeUrl,
);
assert.equal(redacted.includes(fakeUsername), false);
assert.equal(redacted.includes(fakePassword), false);
assert.equal(redacted.includes(fakeHost), false);
assert.equal(redacted.includes(fakeUrl), false);
assert.match(redacted, /\[REDACTED/);

process.stdout.write('Regression database configuration tests passed.\n');
