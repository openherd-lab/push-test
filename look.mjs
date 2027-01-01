// Opens the published game in Chrome on this Mac, says which graphics card it got, takes pictures and counts frames.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const wait = s => new Promise(r => setTimeout(r, s * 1000));
const d = mkdtempSync(tmpdir() + '/look-'); mkdirSync('out', { recursive: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--user-data-dir=' + d, '--no-first-run', '--mute-audio',
  '--use-mock-keychain', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--remote-debugging-port=0', '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
let port; for (let i = 0; i < 120 && !port; i++) { await wait(.5); try { port = readFileSync(d + '/DevToolsActivePort', 'utf8').split('\n')[0]; } catch {} }
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let n = 0; const open = new Map(), log = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { open.get(m.id)?.(m.result ?? m.error); open.delete(m.id); } else if (m.method === 'Runtime.consoleAPICalled' || m.method === 'Log.entryAdded') log.push(JSON.stringify(m.params).slice(0, 400)); };
const call = (method, params = {}) => new Promise(r => { open.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async expression => (await call('Runtime.evaluate', { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true })).result?.value;
const say = (...a) => { console.log(...a); log.push(a.map(String).join(' ')); };
await call('Runtime.enable'); await call('Log.enable'); await call('Page.enable');
const site = 'https://long-detour.github.io/game/';
await call('Page.navigate', { url: site + 'robots.txt' }); await wait(2);
say('card', JSON.stringify(await js(`const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}); if(!a) return 'no adapter'; const i=a.info; return {vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,fallback:i.isFallbackAdapter,features:[...a.features].join(' '),texture:a.limits.maxTextureDimension2D,storage:a.limits.maxStorageBufferBindingSize}`)));
for (const [name, query] of [['day', '?at=3200&auto&quality=high&scale=1'], ['woods', '?at=60&auto&quality=high&scale=1'], ['normal', '?at=60&auto&quality=normal']]) {
  const t = Date.now(); await call('Page.navigate', { url: site + query }); await wait(1);
  await js(`const e=performance.now()+90000; while(performance.now()<e){const l=document.getElementById('loading'); if(!l||l.className.includes('done')) return; await new Promise(r=>setTimeout(r,200));}`);
  say(name, 'ready after', (Date.now() - t) / 1000, 's', await js(`return document.getElementById('loading')?.innerText ?? ''`)); await wait(3);
  say(name, JSON.stringify(await js(`const f=[]; let a=performance.now(); const e=a+6000; while(a<e){await new Promise(requestAnimationFrame); const b=performance.now(); f.push(b-a); a=b;} f.sort((x,y)=>x-y); return {frames:f.length,fps:+(f.length/6).toFixed(1),middle:+f[f.length>>1].toFixed(1),slowest_of_100:+f[Math.floor(f.length*.99)].toFixed(1)}`)));
  const s = await call('Page.captureScreenshot', { format: 'png' }); if (s?.data) writeFileSync(`out/${name}.png`, Buffer.from(s.data, 'base64'));
}
writeFileSync('out/log.txt', log.join('\n')); chrome.kill('SIGKILL'); process.exit(0);
