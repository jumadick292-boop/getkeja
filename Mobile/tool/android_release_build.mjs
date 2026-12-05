import { isIP } from 'node:net';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER_PATTERN = /\b(?:placeholder|your[-_. ]?(?:api|url|host)|example\.(?:com|org|net|example)|changeme)\b/i;
const NON_PRODUCTION_LABEL = /(?:^|[-_])(?:dev|development|staging|stage|test|testing|sandbox|demo|qa|uat|preprod|nonprod)(?:\d+)?(?:$|[-_])/i;

/** Validate the release-only endpoint without printing the configured value. */
export function validateProductionApiUrl(value) {
  const configured = typeof value === 'string' ? value.trim() : '';
  if (!configured) {
    throw new Error('PRODUCTION_API_BASE_URL is missing. Set it in GitHub repository Variables before releasing.');
  }
  if (PLACEHOLDER_PATTERN.test(configured)) {
    throw new Error('PRODUCTION_API_BASE_URL contains a placeholder value. Set the real production API URL.');
  }

  let url;
  try {
    url = new URL(configured);
  } catch {
    throw new Error('PRODUCTION_API_BASE_URL must be a valid absolute HTTPS URL.');
  }

  if (url.protocol !== 'https:' || !url.hostname) {
    throw new Error('PRODUCTION_API_BASE_URL must use HTTPS and include a hostname.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('PRODUCTION_API_BASE_URL cannot contain credentials, query parameters, or a fragment.');
  }

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const ipVersion = isIP(hostname);
  const isLoopback = hostname === 'localhost' || hostname.endsWith('.localhost') ||
    hostname === '::' || hostname === '::1' ||
    (ipVersion === 4 && (hostname.startsWith('127.') || hostname === '0.0.0.0'));
  if (isLoopback) {
    throw new Error('PRODUCTION_API_BASE_URL cannot point to localhost or a loopback address.');
  }
  if (hostname.endsWith('.local') || hostname.endsWith('.test') || hostname.endsWith('.invalid')) {
    throw new Error('PRODUCTION_API_BASE_URL cannot use a local or test-only domain.');
  }
  if (hostname.split('.').some((label) => NON_PRODUCTION_LABEL.test(label))) {
    throw new Error('PRODUCTION_API_BASE_URL hostname identifies a development, staging, test, or demo environment.');
  }
  return url.toString().replace(/\/$/, '');
}

export function releaseBuildCommands(apiBaseUrl) {
  const define = `--dart-define=API_BASE_URL=${apiBaseUrl}`;
  return [
    ['build', 'apk', '--release', define],
    ['build', 'appbundle', '--release', define],
  ];
}

export function buildAndroidRelease(apiBaseUrl, runFlutter = runFlutterCommand) {
  const validatedUrl = validateProductionApiUrl(apiBaseUrl);
  for (const args of releaseBuildCommands(validatedUrl)) {
    const result = runFlutter(args);
    if (result?.status !== 0) {
      throw new Error(`Flutter Android release command failed (${args[1]}).`);
    }
  }
}

function runFlutterCommand(args) {
  const result = spawnSync('flutter', args, { stdio: 'inherit' });
  return { status: result.status ?? 1 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    if (process.argv[2] === '--validate-only') {
      validateProductionApiUrl(process.env.API_BASE_URL);
    } else {
      buildAndroidRelease(process.env.API_BASE_URL);
    }
  } catch (error) {
    console.error(`Android release configuration/build failed: ${error.message}`);
    process.exitCode = 1;
  }
}
