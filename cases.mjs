// Opens the published game in Chrome on this Mac, says which graphics card it got, takes pictures and counts frames.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = s => new Promise(r => setTimeout(r, s * 1000));
const d = mkdtempSync(tmpdir() + '/look-'); mkdirSync('out', { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--user-data-dir=' + d, '--no-first-run', '--mute-audio',
  '--use-mock-keychain', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--remote-debugging-port=0', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
let port; for (let i = 0; i < 120 && !port; i++) { await wait(.5); try { port = readFileSync(d + '/DevToolsActivePort', 'utf8').split('\n')[0]; } catch {} }
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let n = 0; const open = new Map(), log = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { open.get(m.id)?.(m.result ?? m.error); open.delete(m.id); } else if (m.method === 'Runtime.consoleAPICalled' || m.method === 'Log.entryAdded') log.push(JSON.stringify(m.params).slice(0, 400)); };
const call = (method, params = {}) => new Promise(r => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async expression => { const r = await call('Runtime.evaluate', { expression: `(async()=>{${expression}\n})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) say('THREW', JSON.stringify(r.exceptionDetails).slice(0, 600)); return r.result?.value; };
const say = (...a) => { console.log(...a); log.push(a.map(String).join(' ')); };
await call('Runtime.enable'); await call('Log.enable'); await call('Page.enable');
// What the card says it can do, without the things in HIDE: the game then goes another way.
const hide = (process.env.HIDE ?? 'none').split(' ');
if (hide[0] !== 'none') await call('Page.addScriptToEvaluateOnNewDocument', { source: `
  { const hide = ${JSON.stringify(hide)}, gone = f => hide[0] === 'all' ? f !== 'core-features-and-limits' : hide.includes(f);
    const P = GPUSupportedFeatures.prototype, has = P.has, each = P.forEach, values = P.values;
    P.has = function (f) { return !gone(f) && has.call(this, f); };
    P.forEach = function (g, t) { each.call(this, (v, k) => { if (!gone(v)) g.call(t, v, k, this); }); };
    P.values = P.keys = P[Symbol.iterator] = function* () { for (const v of values.call(this)) if (!gone(v)) yield v; }; }` });
say('hidden', hide.join(' '));
const site = 'https://long-detour.github.io/game/';
await call('Page.navigate', { url: site + 'robots.txt' }); await wait(2);
say('card', JSON.stringify(await js(`const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}); if(!a) return 'no adapter'; const i=a.info; return {vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,fallback:i.isFallbackAdapter,features:[...a.features].join(' '),texture:a.limits.maxTextureDimension2D,storage:a.limits.maxStorageBufferBindingSize}`)));
const done = await js(readFileSync(new URL('./cases.js', import.meta.url), 'utf8')); writeFileSync('out/cases.json', JSON.stringify(done, null, 1));
say(done ? Object.entries(done.out).map(([k, v]) => v.padEnd(14) + k).join('\n') : 'no answer'); say(JSON.stringify(done?.problems));
writeFileSync('out/log.txt', log.join('\n')); chrome.kill('SIGKILL'); process.exit(0);
