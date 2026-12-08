// Server worker test: devices are the remote. A desktop extension and the Android web layer request
// screenshots; the worker (server/worker/worker.mjs, real process) renders them through a mock
// Browserless and syncs them back. Everything end-to-end encrypted.
//   node build.mjs && android/build.sh && NODE_PATH=$(npm root -g) node test/worker.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const EXT = path.join(ROOT, 'dist/chrome');
const WWW = path.join(ROOT, 'android/build/assets/www');
const log = (...a) => console.log('•', ...a);
const assert = (c, m) => { if (!c) throw new Error('ASSERT: ' + m); log('ok -', m); };
const waitFor = async (fn, ms = 40000, what = 'condition', every) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return; if (every) await every(); await new Promise(r => setTimeout(r, 500)); } throw new Error('timeout: ' + what); };
const PASS = 'remote control';

// ---- mock Browserless v2 (renders for real, honours deviceScaleFactor) ----
const renderer = await chromium.launch();
const calls = [];
const bl = http.createServer((req, res) => {
  let body = ''; req.on('data', c => { body += c; });
  req.on('end', async () => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname !== '/chromium/screenshot') { res.writeHead(404); return res.end(); }
    const j = JSON.parse(body);
    calls.push({ url: j.url, dsf: j.viewport?.deviceScaleFactor, blockAds: u.searchParams.get('blockAds') });
    if (j.url.endsWith('/broken')) { res.writeHead(500); return res.end('navigation failed at ' + j.url); }
    const page = await renderer.newPage({ viewport: { width: j.viewport.width, height: j.viewport.height }, deviceScaleFactor: j.viewport.deviceScaleFactor || 1 });
    try { await page.goto(j.url); res.writeHead(200, { 'Content-Type': 'image/jpeg' }); res.end(await page.screenshot({ type: 'jpeg' })); }
    catch (e) { res.writeHead(500); res.end(e.message); } finally { await page.close(); }
  });
}).listen(3014);

let hue = 0;
const site = http.createServer((req, res) => {
  const name = req.url.replace(/\W/g, '') || 'home';
  hue = (hue + 77) % 360; // each render differs, so a re-capture produces a new image
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`<!doctype html><title>Page ${name}</title><body style="margin:0;background:hsl(${hue} 60% 40%);color:#fff;font:90px sans-serif">${name}</body>`);
}).listen(8808);
const davDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-wk-'));
const dav = spawn(process.execPath, [path.join(ROOT, 'tools/dev-webdav.mjs'), '8772', davDir]);
await new Promise(r => dav.stdout.once('data', r));
const DAV = 'http://localhost:8772/remote.php/dav/files/test/';
const SYNC = { enabled: true, url: DAV, username: 'test', password: 'test', folder: 'DialDeck', encrypt: true, passphrase: PASS, intervalMin: 10, syncImages: true, snapshotsKeep: 30 };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const app = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(WWW, p === '/' ? 'newtab.html' : p);
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
}).listen(8834);

let worker, workerLog = '', desk, phoneB;
try {
  // ---- desktop: sync on, screenshot mode = worker (default) ----
  desk = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-wkp-')), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let [sw] = desk.serviceWorkers(); if (!sw) sw = await desk.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const p = await desk.newPage();
  await p.goto(`chrome-extension://${id}/newtab.html`);
  await p.waitForSelector('#grid .dial');
  await p.keyboard.press('Escape');
  const dstate = () => p.evaluate(() => chrome.storage.local.get('state').then(r => r.state));
  const dsync = () => p.evaluate(() => chrome.runtime.sendMessage({ cmd: 'sync', force: true }));
  await p.evaluate(c => chrome.storage.local.set({ syncConfig: c }), SYNC);
  assert((await p.evaluate(() => chrome.runtime.sendMessage({ cmd: 'syncConfigChanged' }))).ok, 'desktop syncing (encrypted)');

  // ---- the worker on the "server" ----
  worker = spawn(process.execPath, [path.join(ROOT, 'server/worker/worker.mjs')], { env: { ...process.env, DAV_URL: DAV, DAV_USER: 'test', DAV_PASSWORD: 'test', DAV_FOLDER: 'DialDeck', PASSPHRASE: PASS, BROWSERLESS_URL: 'http://localhost:3014', POLL_SECONDS: '2', RETRY_BASE_MS: '300' } });
  worker.stdout.on('data', d => { workerLog += d; }); worker.stderr.on('data', d => { workerLog += d; });

  const home = Object.values((await dstate()).groups).find(g => g.title === 'Home');
  const windows0 = await sw.evaluate(() => chrome.windows.getAll().then(w => w.length));
  await p.evaluate(g => chrome.runtime.sendMessage({ cmd: 'addDial', url: 'http://localhost:8808/one', groupId: g, mode: 'auto' }), home.id);
  await new Promise(r => setTimeout(r, 1500));
  let one = Object.values((await dstate()).dials).find(d => d.url.endsWith('/one'));
  assert(!one.thumb.image && !one.thumb.failed && calls.length === 0 && (await sw.evaluate(() => chrome.windows.getAll().then(w => w.length))) === windows0, 'desktop only requests: no local capture, no Browserless call from the device');
  await waitFor(async () => (one = Object.values((await dstate()).dials).find(d => d.url.endsWith('/one')))?.thumb?.image, 40000, 'worker screenshot on desktop', dsync);
  assert(one.thumb.src === 'server' && calls.some(c => c.url.endsWith('/one') && c.blockAds === 'true'), 'the server worker rendered it (ads blocked) and the desktop received it by sync');
  const dims = await p.evaluate(h => new Promise(res => { const q = indexedDB.open('dialdeck', 1); q.onsuccess = () => { const t = q.result.transaction('images').objectStore('images').get(h); t.onsuccess = async () => { const bmp = await createImageBitmap(new Blob([t.result.data])); res([bmp.width, bmp.height]); }; }; }), one.thumb.image);
  assert(dims[0] === 560 && dims[1] === 350, `rendered at thumbnail size by the server (${dims.join('×')}), no resizing needed`);
  await p.waitForSelector('.toast:has-text("Screenshot ready")', { timeout: 10000 });
  assert(true, 'desktop confirms: "Screenshot ready"');

  // ---- the phone (remote, away from home: it never talks to Browserless) ----
  phoneB = await chromium.launch();
  const ph = await phoneB.newContext({ ...devices['Pixel 7'] });
  const pp = await ph.newPage();
  pp.on('pageerror', e => console.log('PAGEERROR', e.message));
  const phoneHosts = new Set();
  await pp.exposeFunction('__mockHttp', async (rid, method, url, headersJson, b64) => {
    phoneHosts.add(new URL(url).host);
    let res;
    try {
      const f = await fetch(url, { method, headers: JSON.parse(headersJson || '{}'), body: b64 ? Buffer.from(b64, 'base64') : undefined });
      const headers = {}; f.headers.forEach((v, k) => { headers[k] = v; });
      res = { status: f.status, statusText: f.statusText, url: f.url, headers, body: Buffer.from(await f.arrayBuffer()).toString('base64') };
    } catch (e) { res = { error: e.message }; }
    pp.evaluate(([i, x]) => window.__ddHttpDone(i, x), [rid, res]).catch(() => {});
  });
  await pp.addInitScript(() => {
    let share = null;
    window.__setShare = s => { share = s; };
    window.DDAndroid = { http: (...a) => window.__mockHttp(...a), openUrl() {}, saveFile() {}, shareDone() {}, setBrowser() {}, listBrowsers: () => '[]', getBrowser: () => '{}', takeShare: () => { const s = share; share = null; return s; }, version: () => 'test', toast() {} };
  });
  await pp.goto('http://localhost:8834/newtab.html');
  await pp.waitForSelector('#grid .dial');
  await pp.waitForSelector('.modal-wrap:has-text("Welcome")');
  await pp.evaluate(() => window.ddBack());
  await pp.evaluate(c => chrome.storage.local.set({ syncConfig: c }), SYNC);
  assert((await pp.evaluate(() => chrome.runtime.sendMessage({ cmd: 'syncConfigChanged' }))).ok, 'phone syncing');
  const pstate = () => pp.evaluate(() => chrome.storage.local.get('state').then(r => r.state));
  const psync = () => pp.evaluate(() => chrome.runtime.sendMessage({ cmd: 'sync', force: true }));
  assert(Object.values((await pstate()).dials).find(d => d.url.endsWith('/one'))?.thumb?.image === one.thumb.image, 'phone has the server screenshot');

  // phone shares a page -> request -> worker -> back on the phone, confirmed
  await pp.evaluate(() => { window.__setShare(JSON.stringify({ url: 'http://localhost:8808/two', title: 'Two' })); window.ddCheckShare(); });
  await pp.waitForSelector('.modal-wrap:has-text("Add dial")');
  await pp.click('.modal .seg button:has-text("Screenshot")');
  await pp.click('.modal footer .btn.primary');
  await waitFor(async () => Object.values((await pstate()).dials).find(d => d.url.endsWith('/two'))?.thumb?.image, 40000, 'phone request fulfilled', psync);
  assert(true, 'phone requested a screenshot; the worker made it; it arrived on the phone');
  await pp.waitForSelector('.toast:has-text("Screenshot ready")', { timeout: 10000 });
  assert(true, 'phone confirms: "Screenshot ready"');

  // re-capture from the phone's dial menu
  let two = Object.values((await pstate()).dials).find(d => d.url.endsWith('/two'));
  const oldImg = two.thumb.image, nCalls = calls.filter(c => c.url.endsWith('/two')).length;
  await pp.dispatchEvent(`.dial[data-id="${two.id}"]`, 'contextmenu', { clientX: 100, clientY: 300 });
  await pp.tap('#menu button:has-text("Thumbnail")');
  await pp.tap('#menu button:has-text("Refresh screenshot")');
  await waitFor(async () => (await pstate()).dials[two.id].thumb.request > 0, 5000, 'request flag');
  assert(await pp.isVisible(`.dial[data-id="${two.id}"] .pending`), 'old screenshot stays, with a "waiting for the server" spinner');
  await waitFor(async () => { const t = (await pstate()).dials[two.id].thumb; return t.at > t.request && t.image !== oldImg; }, 40000, 're-capture', psync);
  assert(calls.filter(c => c.url.endsWith('/two')).length === nCalls + 1, 're-capture request: the worker rendered it again and the new image replaced the old one');

  // a page that can't be captured: given up after 3 tries, the spinner stops
  await p.evaluate(g => chrome.runtime.sendMessage({ cmd: 'addDial', url: 'http://localhost:8808/broken', groupId: g, mode: 'auto' }), home.id);
  await waitFor(async () => Object.values((await dstate()).dials).find(d => d.url.endsWith('/broken'))?.thumb?.failed, 40000, 'failure', dsync);
  assert(calls.filter(c => c.url.endsWith('/broken')).length === 3, 'unrenderable page: tried 3 times, then marked failed (no endless spinner)');

  // status in settings
  await p.click('#btn-settings');
  await p.click('#drawer .ptabs button:has-text("Thumbnails")');
  await p.waitForSelector('#drawer .card:has-text("Server worker running")', { timeout: 15000 });
  assert(true, 'Settings shows the worker status: ' + (await p.textContent('#drawer .card:has-text("Server worker running")')).replace(/\s+/g, ' ').trim());

  // privacy: nothing on the server or in the worker's log reveals URLs/titles
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = walk(path.join(davDir, 'DialDeck'));
  const leaks = files.filter(f => { const b = fs.readFileSync(f).toString('latin1'); return /localhost:8808|Page one|"Two"/.test(b); });
  assert(files.some(f => f.endsWith('worker.json')) && leaks.length === 0, `no URLs on the server, worker status file encrypted (${files.length} files checked)`);
  assert(!/localhost:8808/.test(workerLog), "the worker's log contains no URLs");
  assert(![...phoneHosts].includes('localhost:3014'), 'the phone never contacted Browserless (it only talked to Nextcloud): ' + [...phoneHosts].join(', '));

  console.log('\nALL WORKER CHECKS PASSED');
} catch (e) {
  console.error('\nWORKER TEST FAILED:', e);
  console.error('--- worker log ---\n' + workerLog.slice(-2000));
  process.exitCode = 1;
} finally {
  worker?.kill(); await desk?.close(); await phoneB?.close(); await renderer.close();
  dav.kill(); site.close(); app.close(); bl.close();
}
