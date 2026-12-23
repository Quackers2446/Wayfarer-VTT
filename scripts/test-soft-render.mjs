/**
 * Real-DOM check for the soft render path: patchGameScreen must update chrome
 * while keeping the board, canvas, chat slot, and voice slot mounted.
 *
 * Uses a locally installed Chrome. Skips (exit 0) when no browser is found so
 * the Node-only suites still run on machines without one.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const chrome = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  spawnSync('which', ['google-chrome'], { encoding: 'utf8' }).stdout?.trim(),
  spawnSync('which', ['chromium'], { encoding: 'utf8' }).stdout?.trim(),
].find((path) => path && spawnSync(path, ['--version'], { timeout: 10_000 }).status === 0);

if (!chrome) {
  console.log('Skipping soft-render browser check: no Chrome/Chromium found.');
  process.exit(0);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!file.startsWith(root)) throw new Error('outside root');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('not found');
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const profile = await mkdtemp(join(tmpdir(), 'wayfarer-perf-chrome-'));

try {
  const child = spawn(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--user-data-dir=' + profile,
    '--virtual-time-budget=5000', '--dump-dom',
    `http://127.0.0.1:${port}/scripts/soft-render-harness.html`,
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 45_000);
  const code = await new Promise((resolve) => child.on('close', resolve));
  clearTimeout(timer);

  const title = /<title>([^<]*)<\/title>/.exec(stdout)?.[1] ?? '';
  assert.equal(code, 0, `Chrome exited ${code}: ${stderr.slice(0, 500)}`);
  assert.equal(title, 'SOFT_RENDER_OK', title || stdout.slice(0, 500));
  console.log('Soft render keeps the board, canvas, chat, and voice mounted while the chrome updates.');
} finally {
  server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:2});
}
