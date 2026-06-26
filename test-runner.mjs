import { spawn, execSync } from 'node:child_process';
import { request } from 'node:http';

const PORT = 8793;
const NPX = 'C:\\Program Files\\nodejs\\npx.cmd';
const PROJECT = 'C:\\workspaces\\opencode-projects\\cloudflare-plaud-proxy';
const BASE = `http://localhost:${PORT}`;

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function httpGet(url, method = 'GET', headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const opts = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname,
      method,
      headers: { ...headers },
      timeout: 10000,
    };
    if (body) opts.headers['Content-Type'] = 'application/json';
    const req = request(opts, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    if (body) req.write(body);
    req.end();
  });
}

function test(name, expected, result) {
  if (result.status === expected) {
    console.log(`  PASS: ${name}`);
    return true;
  }
  console.log(`  FAIL: ${name} (expected ${expected}, got ${result.status})`);
  console.log(`    Body: ${result.body}`);
  return false;
}

async function main() {
  console.log(`Starting wrangler dev on port ${PORT}...`);

  const wrangler = spawn('cmd.exe', ['/c', NPX, 'wrangler', 'dev', '--port', String(PORT)], {
    cwd: PROJECT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: 'true' },
  });

  let stdout = '';
  wrangler.stdout.on('data', d => stdout += d.toString());

  let ready = false;
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    if (stdout.includes('Ready on http')) {
      ready = true;
      console.log(`Server ready after ${i + 1}s`);
      break;
    }
  }

  if (!ready) {
    console.log('Server failed to start. stdout so far:');
    console.log(stdout);
    wrangler.kill();
    process.exit(1);
  }

  await sleep(1000); // extra settling time

  let passed = 0;
  let failed = 0;
  const check = (n, e, r) => { if (test(n, e, r)) passed++; else failed++; };

  console.log('\n=== Running tests ===');

  // 1. Health
  check('GET /api/health', 200, await httpGet(`${BASE}/api/health`));

  // 2. Unknown
  check('GET /api/unknown (404)', 404, await httpGet(`${BASE}/api/unknown`));

  // 3. POST no auth
  check('POST no auth (401)', 401, await httpGet(`${BASE}/api/proxy/files/upload/generate-presigned-urls`, 'POST'));

  // 4. POST bad auth
  check('POST bad auth (401)', 401, await httpGet(
    `${BASE}/api/proxy/files/upload/generate-presigned-urls`,
    'POST', { 'X-API-Key': 'wrong-key' }
  ));

  // 5. GET transcription no auth
  check('GET transcription no auth (401)', 401, await httpGet(
    `${BASE}/api/proxy/ai/transcriptions/task_exec_123`, 'GET'
  ));

  // 6. POST presigned valid auth -> reaches real Plaud API, returns 401 with test creds
  check('POST presigned valid auth (upstream responds)', 401, await httpGet(
    `${BASE}/api/proxy/files/upload/generate-presigned-urls`,
    'POST', { 'X-API-Key': 'test-proxy-key-123' },
    JSON.stringify({ filesize: 10485760, filetype: 'mp3' })
  ));

  // 7. POST transcription valid auth
  check('POST transcription valid auth (upstream responds)', 401, await httpGet(
    `${BASE}/api/proxy/ai/transcriptions/`,
    'POST', { 'X-API-Key': 'test-proxy-key-123' },
    JSON.stringify({ file_url: 'https://example.com/t.mp3', params: { transcribe: { language: 'auto' } } })
  ));

  // 8. GET transcription valid auth
  check('GET transcription valid auth (upstream responds)', 401, await httpGet(
    `${BASE}/api/proxy/ai/transcriptions/task_exec_123`,
    'GET', { 'X-API-Key': 'test-proxy-key-123' }
  ));

  // 9. GET on POST-only endpoint -> 405
  check('GET presigned (405)', 405, await httpGet(
    `${BASE}/api/proxy/files/upload/generate-presigned-urls`,
    'GET', { 'X-API-Key': 'test-proxy-key-123' }
  ));

  // 10. OPTIONS (CORS)
  check('OPTIONS CORS preflight', 204, await httpGet(
    `${BASE}/api/proxy/files/upload/generate-presigned-urls`,
    'OPTIONS'
  ));

  console.log(`\n=== Results ===`);
  console.log(`Passed: ${passed}  Failed: ${failed}`);

  try { wrangler.kill(); } catch {}
  // Force-kill any orphan workerd processes
  try { execSync('taskkill /F /IM workerd.exe 2>nul', { stdio: 'ignore' }); } catch {}
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => {
  console.error('Fatal:', e);
  process.exit(1);
});
