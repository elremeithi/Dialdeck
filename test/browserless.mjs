// Screenshot-server test: a mock Browserless v2 (token check, strict option validation, and it really
// renders the page with headless Chromium) serves the desktop extension and the Android web layer.
//   node build.mjs && android/build.sh && NODE_PATH=$(npm root -g) node test/browserless.mjs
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
const waitFor = async (fn, ms = 30000, what = 'condition') => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return; await new Promise(r => setTimeout(r, 300)); } throw new Error('timeout: ' + what); };

// ---- mock Browserless v2 ----
const TOKEN = 'secret-token';
const ALLOWED = new Set(['url', 'options', 'viewport', 'gotoOptions', 'waitForTimeout', 'bestAttempt', 'rejectRequestPattern', 'addStyleTag']);
let strict = false; // simulate a server that rejects the ad-blocking options (HTTP 400)
const calls = [];
let legacyOnly = false; // simulate an image that only has /screenshot
const renderer = await chromium.launch();
const bl = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', async () => {
    const okPath = legacyOnly ? u.pathname === '/screenshot' : (u.pathname === '/chromium/screenshot' || u.pathname === '/screenshot');
    if (!okPath || req.method !== 'POST') { res.writeHead(404); return res.end('Not Found'); }
    if (u.searchParams.get('token') !== TOKEN) { res.writeHead(401); return res.end('Unauthorized'); }
    let j;
    try { j = JSON.parse(body); } catch { res.writeHead(400); return res.end('bad json'); }
    const unknown = Object.keys(j).filter(k => !ALLOWED.has(k) || (strict && ['rejectRequestPattern', 'addStyleTag'].includes(k)));
    if (strict && u.searchParams.has('blockAds')) unknown.push('blockAds');
    if (unknown.length) { res.writeHead(400); return res.end('Unknown properties: ' + unknown.join(',')); }
    calls.push({ path: u.pathname, url: j.url, viewport: j.viewport, blockAds: u.searchParams.get('blockAds'), patterns: j.rejectRequestPattern?.length || 0, css: !!j.addStyleTag });
    if (j.url.startsWith('https://example.com')) j.url = 'http://localhost:8807/example'; // no internet in the test sandbox
    const page = await renderer.newPage({ viewport: { width: j.viewport?.width || 800, height: j.viewport?.height || 600 } });
    try {
      await page.goto(j.url, { waitUntil: 'load', timeout: 15000 });
      const img = await page.screenshot({ type: 'jpeg', quality: j.options?.quality || 80 });
      res.writeHead(200, { 'Content-Type': 'image/jpeg' }); res.end(img);
    } catch (e) { res.writeHead(500); res.end(String(e.message)); } finally { await page.close(); }
  });
}).listen(3013);
const BL = 'http://localhost:3013';

// ---- websites, WebDAV, app assets ----
const site = http.createServer((req, res) => {
  const name = req.url.replace(/\W/g, '') || 'home';
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(`<!doctype html><title>Page ${name}</title><body style="margin:0;background:#c33;color:#fff;font:80px sans-serif;display:grid;place-items:center;height:100vh">${name}</body>`);
}).listen(8807);
const davDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-bl-'));
const dav = spawn(process.execPath, [path.join(ROOT, 'tools/dev-webdav.mjs'), '8771', davDir]);
await new Promise(r => dav.stdout.once('data', r));
const SYNC = { enabled: true, url: 'http://localhost:8771/remote.php/dav/files/test/', username: 'test', password: 'test', folder: 'DialDeck', encrypt: true, passphrase: 'pp', intervalMin: 10, syncImages: true, snapshotsKeep: 30 };
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const app = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(WWW, p === '/' ? 'newtab.html' : p);
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
}).listen(8833);

let desk, phoneB;
try {
  desk = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'dd-blp-')), { headless: true, channel: 'chromium', args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  let [sw] = desk.serviceWorkers(); if (!sw) sw = await desk.waitForEvent('serviceworker');
  const id = sw.url().split('/')[2];
  const p = await desk.newPage();
  await p.goto(`chrome-extension://${id}/newtab.html`);
  await p.waitForSelector('#grid .dial');
  const dstate = () => p.evaluate(() => chrome.storage.local.get('state').then(r => r.state));
  const setS = o => p.evaluate(o => chrome.storage.local.get('state').then(({ state }) => { for (const [k, v] of Object.entries(o)) { state.settings[k] = v; state.settings._ts[k] = Date.now(); } return chrome.storage.local.set({ state }); }), o);

  // Settings → Test button: wrong token, then right token
  await p.keyboard.press('Escape');
  await p.click('#btn-settings');
  await p.click('#drawer .ptabs button:has-text("Thumbnails")');
  assert(await p.isVisible('#drawer .seg button.on:has-text("DialDeck server worker")'), 'default mode: the DialDeck server worker');
  await p.click('#drawer .seg button:has-text("Browserless, from this device")'); // this test covers direct mode
  await p.waitForSelector('#drawer input[placeholder="http://SERVER-IP:3000"]');
  await p.fill('#drawer input[placeholder="http://SERVER-IP:3000"]', 'localhost:3013');
  await p.fill('#drawer input[placeholder^="Token"]', 'wrong');
  await p.click('#drawer button:has-text("Test")');
  await p.waitForSelector('#drawer .hint:has-text("Failed")', { timeout: 30000 });
  assert(/401.*token/i.test(await p.textContent('#drawer .hint:has-text("Failed")')), 'Test with a wrong token explains the problem: ' + (await p.textContent('#drawer .hint:has-text("Failed")')).slice(0, 70));
  await p.fill('#drawer input[placeholder^="Token"]', TOKEN);
  await p.dispatchEvent('#drawer input[placeholder^="Token"]', 'change');
  await p.click('#drawer button:has-text("Test")');
  await p.waitForSelector('#drawer .hint img[alt="test screenshot"]', { timeout: 45000 }).catch(async e => { console.log('HINT:', await p.textContent('#drawer .hint:has-text("Failed"), #drawer .hint:has-text("Taking")').catch(() => '?')); throw e; });
  assert(true, 'Test button shows a live preview from the server: ' + (await p.textContent('#drawer .hint:has(img)')).trim());
  await waitFor(async () => (await dstate()).settings.screenshotMode === 'direct' && (await dstate()).settings.screenshotServer === 'http://localhost:3013', 5000, 'settings saved');
  assert(true, 'direct mode selected; server address saved (normalised to http://localhost:3013)');
  await p.keyboard.press('Escape');

  // A new screenshot dial: rendered by the server, no capture window in the browser
  const home = Object.values((await dstate()).groups).find(g => g.title === 'Home');
  const windowsBefore = await sw.evaluate(() => chrome.windows.getAll().then(w => w.length));
  const n0 = calls.length;
  await p.evaluate(g => chrome.runtime.sendMessage({ cmd: 'addDial', url: 'http://localhost:8807/one', groupId: g, mode: 'auto' }), home.id);
  await waitFor(async () => Object.values((await dstate()).dials).some(d => d.url.endsWith('/one') && d.thumb?.image), 45000, 'server thumbnail');
  const one = Object.values((await dstate()).dials).find(d => d.url.endsWith('/one'));
  const call = calls.slice(n0).find(c => c.url === 'http://localhost:8807/one');
  assert(one.thumb.src === 'server' && call && call.viewport.width === 1280 && call.viewport.height === 800, `screenshot made by the server (${call?.path}, ${call?.viewport.width}x${call?.viewport.height}), marked src=server`);
  assert(call.blockAds === 'true' && call.patterns > 10 && call.css, `ads blocked: blockAds=true, ${call.patterns} ad/tracker host patterns, banner-hiding CSS`);
  assert((await sw.evaluate(() => chrome.windows.getAll().then(w => w.length))) === windowsBefore, 'no capture window opened in the browser');

  // Sync to the phone: it gets the cached thumbnail without asking the server again
  await p.evaluate(c => chrome.storage.local.set({ syncConfig: c }), SYNC);
  assert((await p.evaluate(() => chrome.runtime.sendMessage({ cmd: 'syncConfigChanged' }))).ok, 'desktop synced');
  phoneB = await chromium.launch();
  const phone = await phoneB.newContext({ ...devices['Pixel 7'] });
  const pp = await phone.newPage();
  pp.on('pageerror', e => console.log('PAGEERROR', e.message));
  await pp.exposeFunction('__mockHttp', async (rid, method, url, headersJson, b64) => {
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
  await pp.goto('http://localhost:8833/newtab.html');
  await pp.waitForSelector('#grid .dial');
  await pp.waitForSelector('.modal-wrap:has-text("Welcome")');
  await pp.evaluate(() => window.ddBack()); // close the first-launch welcome dialog
  await pp.evaluate(c => chrome.storage.local.set({ syncConfig: c, screenshotToken: 'secret-token' }), SYNC);
  const nBefore = calls.length;
  assert((await pp.evaluate(() => chrome.runtime.sendMessage({ cmd: 'syncConfigChanged' }))).ok, 'phone synced');
  const pstate = () => pp.evaluate(() => chrome.storage.local.get('state').then(r => r.state));
  const pOne = Object.values((await pstate()).dials).find(d => d.url.endsWith('/one'));
  assert(pOne?.thumb?.image === one.thumb.image && calls.length === nBefore, 'phone received the cached server screenshot through sync (no second render)');
  assert((await pstate()).settings.screenshotServer === 'http://localhost:3013', 'server address arrived on the phone through the (encrypted) settings');

  // The phone itself takes screenshots through the server now
  await pp.evaluate(() => { window.__setShare(JSON.stringify({ url: 'http://localhost:8807/two', title: 'Two' })); window.ddCheckShare(); });
  await pp.waitForSelector('.modal-wrap:has-text("Add dial")');
  await pp.click('.modal .seg button:has-text("Screenshot")');
  await pp.click('.modal footer .btn.primary');
  await waitFor(async () => Object.values((await pstate()).dials).some(d => d.url.endsWith('/two') && d.thumb?.image && d.thumb.src === 'server'), 45000, 'phone screenshot');
  assert(true, 'Android app takes screenshots through the server (it has no capture of its own)');
  await pp.evaluate(() => chrome.runtime.sendMessage({ cmd: 'sync', force: true }));
  await p.evaluate(() => chrome.runtime.sendMessage({ cmd: 'sync', force: true }));
  await waitFor(async () => Object.values((await dstate()).dials).some(d => d.url.endsWith('/two') && d.thumb?.image), 15000, 'two on desktop');
  assert(true, "…and that screenshot synced to the desktop");

  // A server that rejects the ad-blocking options still works (falls back to a plain request)
  strict = true;
  await p.evaluate(g => chrome.runtime.sendMessage({ cmd: 'addDial', url: 'http://localhost:8807/strict', groupId: g, mode: 'auto' }), home.id);
  await waitFor(async () => Object.values((await dstate()).dials).some(d => d.url.endsWith('/strict') && d.thumb?.src === 'server'), 45000, 'strict server');
  assert(calls.at(-1).blockAds === null && !calls.at(-1).css, 'server rejecting ad-blocking options: falls back to a plain screenshot request');
  strict = false;

  // Older images with only /screenshot
  legacyOnly = true;
  await p.evaluate(g => chrome.runtime.sendMessage({ cmd: 'addDial', url: 'http://localhost:8807/three', groupId: g, mode: 'auto' }), home.id);
  await waitFor(async () => Object.values((await dstate()).dials).some(d => d.url.endsWith('/three') && d.thumb?.src === 'server'), 45000, 'legacy path');
  assert(calls.at(-1).path === '/screenshot', 'falls back to /screenshot when /chromium/screenshot is missing');
  legacyOnly = false;

  // Server down: desktop falls back to its own capture
  bl.close(); bl.closeAllConnections?.();
  await p.evaluate(g => chrome.runtime.sendMessage({ cmd: 'addDial', url: 'http://localhost:8807/four', groupId: g, mode: 'auto' }), home.id);
  await waitFor(async () => Object.values((await dstate()).dials).some(d => d.url.endsWith('/four') && d.thumb?.image), 60000, 'fallback capture');
  assert(Object.values((await dstate()).dials).find(d => d.url.endsWith('/four')).thumb.src === 'local', 'server unreachable: desktop falls back to capturing in the browser');

  console.log('\nALL SCREENSHOT-SERVER CHECKS PASSED');
} catch (e) {
  console.error('\nSCREENSHOT-SERVER TEST FAILED:', e);
  process.exitCode = 1;
} finally {
  await desk?.close(); await phoneB?.close(); await renderer.close();
  dav.kill(); site.close(); app.close(); bl.close();
}
