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
// What the card says it can do, without the things in HIDE: the game then goes another way.
const hide = (process.env.HIDE ?? 'none').split(' ');
if (hide[0] !== 'none') await call('Page.addScriptToEvaluateOnNewDocument', { source: `
  { const hide = ${JSON.stringify(hide)}, gone = f => hide[0] === 'all' ? f !== 'core-features-and-limits' : hide.includes(f);
    const P = GPUSupportedFeatures.prototype, has = P.has, each = P.forEach, values = P.values;
    P.has = function (f) { return !gone(f) && has.call(this, f); };
    P.forEach = function (g, t) { each.call(this, (v, k) => { if (!gone(v)) g.call(t, v, k, this); }); };
    P.values = P.keys = P[Symbol.iterator] = function* () { for (const v of values.call(this)) if (!gone(v)) yield v; }; }` });
say('hidden', hide.join(' '));
if (process.env.FIX === '1') await call('Page.addScriptToEvaluateOnNewDocument', { source: `
  { const strides = new WeakMap(), state = new WeakMap(), D = GPUDevice.prototype, P = GPURenderPassEncoder.prototype, of = p => state.get(p) ?? (state.set(p, { b: [] }), state.get(p));
    for (const name of ['createRenderPipeline', 'createRenderPipelineAsync']) { const was = D[name]; D[name] = function (d) { const keep = x => (strides.set(x, [...(d.vertex.buffers ?? [])].map(b => b?.arrayStride ?? 0)), x), r = was.call(this, d); return r.then ? r.then(keep) : keep(r); }; }
    const sp = P.setPipeline, sv = P.setVertexBuffer, di = P.drawIndexed; window.moved = 0;
    P.setPipeline = function (p) { of(this).p = p; return sp.call(this, p); };
    P.setVertexBuffer = function (i, b, o = 0, n) { of(this).b[i] = [b, o, n]; return n === undefined ? sv.call(this, i, b, o) : sv.call(this, i, b, o, n); };
    P.drawIndexed = function (n, c = 1, f = 0, base = 0, first = 0) { if (base < 1) return di.call(this, n, c, f, base, first);
      const s = of(this), st = strides.get(s.p) ?? []; window.moved++;
      st.forEach((w, i) => { const v = s.b[i]; if (v && w) sv.call(this, i, v[0], v[1] + base * w); }); di.call(this, n, c, f, 0, first);
      st.forEach((w, i) => { const v = s.b[i]; if (v && w) v[2] === undefined ? sv.call(this, i, v[0], v[1]) : sv.call(this, i, ...v); }); }; }` });

const site = 'https://long-detour.github.io/game/';
await call('Page.navigate', { url: site + 'robots.txt' }); await wait(2);
say('card', JSON.stringify(await js(`const a=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'}); if(!a) return 'no adapter'; const i=a.info; return {vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,fallback:i.isFallbackAdapter,features:[...a.features].join(' '),texture:a.limits.maxTextureDimension2D,storage:a.limits.maxStorageBufferBindingSize}`)));
for (const [name, query] of [['day', '?at=3200&quality=high&scale=1'], ['drive', '?at=60&auto&quality=normal']]) {
  const t = Date.now(); await call('Page.navigate', { url: site + query }); await wait(1);
  await js(`const e=performance.now()+90000; while(performance.now()<e){const l=document.getElementById('loading'); if(!l||l.className.includes('done')) return; await new Promise(r=>setTimeout(r,200));}`);
  say(name, 'ready after', (Date.now() - t) / 1000, 's', await js(`return document.getElementById('loading')?.innerText ?? ''`)); await wait(3);
  say(name, JSON.stringify(await js(`const f=[]; let a=performance.now(); const e=a+6000; while(a<e){await new Promise(requestAnimationFrame); const b=performance.now(); f.push(b-a); a=b;} f.sort((x,y)=>x-y); return {frames:f.length,fps:+(f.length/6).toFixed(1),middle:+f[f.length>>1].toFixed(1),slowest_of_100:+f[Math.floor(f.length*.99)].toFixed(1)}`)));
  const s = await call('Page.captureScreenshot', { format: 'png' }); if (s?.data) writeFileSync(`out/${name}.png`, Buffer.from(s.data, 'base64'));
}
writeFileSync('out/log.txt', log.join('\n')); chrome.kill('SIGKILL'); process.exit(0);
