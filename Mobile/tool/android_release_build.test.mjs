import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAndroidRelease,
  releaseBuildCommands,
  validateProductionApiUrl,
} from './android_release_build.mjs';

test('accepts a production HTTPS URL with an optional API path', () => {
  assert.equal(
    validateProductionApiUrl(' https://api.getkeja.com/v1/ '),
    'https://api.getkeja.com/v1',
  );
});

test('rejects missing and malformed configuration', () => {
  assert.throws(() => validateProductionApiUrl(undefined), /PRODUCTION_API_BASE_URL is missing/);
  assert.throws(() => validateProductionApiUrl('not a url'), /valid absolute HTTPS URL/);
});

test('rejects HTTP, local, development, and placeholder URLs', () => {
  for (const url of [
    'http://api.getkeja.com',
    'https://localhost:4000',
    'https://127.0.0.1:4000',
    'https://[::1]:4000',
    'https://api.dev.getkeja.com',
    'https://api.staging.getkeja.com',
    'https://example.com',
    'https://your-api-host.example',
  ]) {
    assert.throws(() => validateProductionApiUrl(url), { name: 'Error' }, url);
  }
});

test('rejects credentials and URL query or fragment data', () => {
  for (const url of [
    'https://user:password@api.getkeja.com',
    'https://api.getkeja.com?token=secret',
    'https://api.getkeja.com#fragment',
  ]) {
    assert.throws(() => validateProductionApiUrl(url), /cannot contain credentials/);
  }
});

test('passes the same API define to APK and AAB builds', () => {
  const url = 'https://api.getkeja.com/v1';
  const commands = releaseBuildCommands(url);
  assert.deepEqual(commands, [
    ['build', 'apk', '--release', `--dart-define=API_BASE_URL=${url}`],
    ['build', 'appbundle', '--release', `--dart-define=API_BASE_URL=${url}`],
  ]);

  const invoked = [];
  buildAndroidRelease(url, (args) => {
    invoked.push(args);
    return { status: 0 };
  });
  assert.deepEqual(invoked, commands);
});

test('does not run either build when configuration is invalid', () => {
  let calls = 0;
  assert.throws(() => buildAndroidRelease('', () => { calls += 1; return { status: 0 }; }));
  assert.equal(calls, 0);
});

test('stops after a failed APK build', () => {
  let calls = 0;
  assert.throws(() => buildAndroidRelease('https://api.getkeja.com', () => {
    calls += 1;
    return { status: 1 };
  }), /Flutter Android release command failed \(apk\)/);
  assert.equal(calls, 1);
});
