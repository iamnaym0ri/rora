'use strict';

const REQUIRED_DATABASE_ENV = 'DATABASE_URL';

function createRegressionDatabaseConfig(env = process.env) {
  const connectionString = String(env?.[REQUIRED_DATABASE_ENV] || '').trim();
  if (!connectionString) {
    const error = new Error(
      `${REQUIRED_DATABASE_ENV} is required; the regression script did not run.`,
    );
    error.code = 'REGRESSION_DATABASE_URL_REQUIRED';
    throw error;
  }

  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    const error = new Error(
      `${REQUIRED_DATABASE_ENV} must be a valid PostgreSQL connection URL; the regression script did not run.`,
    );
    error.code = 'REGRESSION_DATABASE_URL_INVALID';
    throw error;
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    const error = new Error(
      `${REQUIRED_DATABASE_ENV} must use the postgres or postgresql scheme; the regression script did not run.`,
    );
    error.code = 'REGRESSION_DATABASE_URL_INVALID';
    throw error;
  }

  return {
    connectionString,
    ssl: { rejectUnauthorized: false },
  };
}

function redactRegressionDatabaseError(error, connectionString) {
  let message = String(error?.message || 'Database regression failed.');
  const sensitiveParts = new Set();

  if (connectionString) {
    sensitiveParts.add(connectionString);
    try {
      const parsed = new URL(connectionString);
      for (const value of [parsed.username, parsed.password, parsed.hostname, parsed.host]) {
        if (!value) continue;
        sensitiveParts.add(value);
        try {
          sensitiveParts.add(decodeURIComponent(value));
        } catch {
          // Keep the encoded value in the redaction set.
        }
      }
    } catch {
      // The configuration validator normally prevents this branch.
    }
  }

  message = message.replace(
    /postgres(?:ql)?:\/\/[^\s"'`]+/gi,
    '[REDACTED_DATABASE_URL]',
  );

  for (const value of [...sensitiveParts].filter(Boolean).sort((a, b) => b.length - a.length)) {
    message = message.split(value).join('[REDACTED]');
  }

  return message;
}

module.exports = {
  REQUIRED_DATABASE_ENV,
  createRegressionDatabaseConfig,
  redactRegressionDatabaseError,
};
