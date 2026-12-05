export function resolveIsolatedTestRedisUrl(
  environment: NodeJS.ProcessEnv = process.env,
): string {
  const redisUrl = environment.TEST_REDIS_URL?.trim();
  if (!redisUrl) {
    throw new Error('TEST_REDIS_URL is required; backend tests never choose a Redis default.');
  }
  if (environment.TEST_REDIS_ISOLATED !== 'true') {
    throw new Error('Set TEST_REDIS_ISOLATED=true only for a disposable Redis instance dedicated to this test run.');
  }

  let target: URL;
  try {
    target = new URL(redisUrl);
  } catch {
    throw new Error('TEST_REDIS_URL must be a valid redis:// or rediss:// URL.');
  }
  if (target.protocol !== 'redis:' && target.protocol !== 'rediss:') {
    throw new Error('TEST_REDIS_URL must use redis:// or rediss://.');
  }
  if (!target.hostname || target.search || target.hash) {
    throw new Error('TEST_REDIS_URL must include a host and must not include a query or fragment.');
  }
  const hostname = target.hostname.toLowerCase();
  const allowedLoopback = hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
  const dockerHostname = /^[a-z0-9][a-z0-9-]*$/.test(hostname) && !hostname.includes('.');
  if (!allowedLoopback && !dockerHostname) {
    throw new Error('TEST_REDIS_URL must use loopback or an explicitly named disposable Docker Redis host.');
  }
  const port = Number(target.port || '6379');
  if (port < 1 || port > 65535) {
    throw new Error('TEST_REDIS_URL must specify a valid Redis port.');
  }
  if (port === 6379) {
    throw new Error('TEST_REDIS_URL must use a dedicated non-default Redis port; port 6379 is refused.');
  }
  if (!/^\/(?:0|[1-9]\d*)$/.test(target.pathname)) {
    throw new Error('TEST_REDIS_URL must explicitly select one Redis database, for example /0.');
  }
  return redisUrl;
}

export function resolveIsolatedTestDatabaseUrl(
  environment: NodeJS.ProcessEnv = process.env,
): string {
  const databaseUrl = environment.TEST_DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('TEST_DATABASE_URL is required; backend tests never choose a database default.');
  }
  if (environment.TEST_DATABASE_ISOLATED !== 'true') {
    throw new Error('Set TEST_DATABASE_ISOLATED=true only for a disposable PostgreSQL instance dedicated to this test run.');
  }

  let target: URL;
  try {
    target = new URL(databaseUrl);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid postgresql:// or postgres:// URL.');
  }
  if (target.protocol !== 'postgres:' && target.protocol !== 'postgresql:') {
    throw new Error('TEST_DATABASE_URL must use postgres:// or postgresql://.');
  }
  if (!target.hostname || !/^\/[A-Za-z0-9_-]+$/.test(target.pathname)) {
    throw new Error('TEST_DATABASE_URL must identify a host and one database name.');
  }
  const port = Number(target.port || '5432');
  if (port < 1 || port > 65535) {
    throw new Error('TEST_DATABASE_URL must specify a valid PostgreSQL port.');
  }
  if (port === 5432 || port === 5433) {
    throw new Error('TEST_DATABASE_URL must use a dedicated non-default port; developer database ports 5432 and 5433 are refused.');
  }
  return databaseUrl;
}
