// Small drawings, each with one thing a game does, checked pixel by pixel: which of them does this graphics card do wrong?
const N = 16, W = 256, H = 8, out = {};
const adapter = await navigator.gpu.requestAdapter(); const feats = [...adapter.features];
const device = await adapter.requestDevice({ requiredFeatures: feats.filter(f => !/experimental/.test(f)), requiredLimits: { maxBufferSize: adapter.limits.maxBufferSize, maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize } });
const problems = []; device.onuncapturederror = e => problems.push(e.error.message.slice(0, 160));
const U = GPUBufferUsage, texture = device.createTexture({ size: [W, H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const code = (pos, more = '') => `${more}
struct O { @builtin(position) p: vec4f, @location(0) @interpolate(flat) c: f32 }
@fragment fn f(o: O) -> @location(0) vec4f { return vec4f(o.c / 255.0, 1.0, 0.0, 1.0); }
${pos}`;
// Square number i of 16 in a row: four corners, each with its own number as a colour.
const corner = (i, k) => [(i + (k & 1)) / N * 2 - 1, (k >> 1) * 2 - 1];
const check = async (name, draw) => {
  const before = problems.length, e = device.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: texture.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
  let only; try { only = draw(p); } catch (x) { out[name] = 'ERROR ' + x.message.slice(0, 120); return; }
  p.end(); const read = device.createBuffer({ size: W * 4 * H, usage: U.COPY_DST | U.MAP_READ }); e.copyTextureToBuffer({ texture }, { buffer: read, bytesPerRow: W * 4 }, [W, H]); device.queue.submit([e.finish()]);
  await read.mapAsync(GPUMapMode.READ); const d = new Uint8Array(read.getMappedRange()); let bad = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.floor(x / (W / N)), want = !only || only.includes(i), o = (y * W + x) * 4; if (want ? d[o] !== i * 10 + 5 || d[o + 1] !== 255 : d[o + 1] !== 0) bad++; }
  out[name] = (bad ? `WRONG ${(bad / (W * H) * 100).toFixed(0)} %` : 'right') + (problems.length > before ? ' ! ' + problems[before] : '');
};
const buffer = (data, usage, size = data.byteLength, at = 0) => { const b = device.createBuffer({ size: Math.ceil(size / 4) * 4, usage: usage | U.COPY_DST | U.COPY_SRC }); device.queue.writeBuffer(b, at, data); return b; };
const pipe = (src, buffers, topology = 'triangle-list') => { const m = device.createShaderModule({ code: src }); return device.createRenderPipeline({ layout: 'auto', vertex: { module: m, buffers }, fragment: { module: m, targets: [{ format: 'rgba8unorm' }] }, primitive: { topology } }); };
// plain: position f32x2 and colour f32, with room to spare up to each stride
const verts = stride => { const a = new Float32Array(N * 4 * stride / 4); for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) a.set([...corner(i, k), i * 10 + 5], (i * 4 + k) * stride / 4); return a; };
const vs = code('@vertex fn v(@location(0) p: vec2f, @location(1) c: f32) -> O { return O(vec4f(p, 0, 1), c); }');
const plain = stride => pipe(vs, [{ arrayStride: stride, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }, { shaderLocation: 1, offset: 8, format: 'float32' }] }]);
const Q = [0, 1, 2, 2, 1, 3], all = [...Array(N).keys()];
const abs = new Uint32Array(all.flatMap(i => Q.map(q => i * 4 + q))), rel = new Uint32Array(all.flatMap(() => Q)), rel16 = new Uint16Array(rel), abs16 = new Uint16Array(abs);
const vb = buffer(verts(12), U.VERTEX), p12 = plain(12), ib = (a) => buffer(a, U.INDEX);
const iAbs = ib(abs), iRel = ib(rel), iRel16 = ib(rel16), iAbs16 = ib(abs16);
const go = (i, format, draw, pl = p12, v = vb, off = 0) => p => { p.setPipeline(pl); p.setVertexBuffer(0, v, off); p.setIndexBuffer(i, format); draw(p); };
await check('one draw of everything', go(iAbs, 'uint32', p => p.drawIndexed(96)));
await check('firstIndex', go(iAbs, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6))));
await check('baseVertex', go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, 0, i * 4))));
await check('firstIndex and baseVertex', go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4))));
await check('16 bit: firstIndex', go(iAbs16, 'uint16', p => all.forEach(i => p.drawIndexed(6, 1, i * 6))));
await check('16 bit: baseVertex', go(iRel16, 'uint16', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4))));
await check('draw with firstVertex', p => { p.setPipeline(pipe(vs, [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }, { shaderLocation: 1, offset: 8, format: 'float32' }] }], 'triangle-strip')); p.setVertexBuffer(0, vb); all.forEach(i => p.draw(4, 1, i * 4)); });
// indirect
const args = all.flatMap(i => [6, 1, i * 6, i * 4, 0]), ind = buffer(new Uint32Array(args), U.INDIRECT | U.STORAGE);
await check('indirect', go(iRel, 'uint32', p => all.forEach(i => p.drawIndexedIndirect(ind, i * 20))));
await check('indirect, 16 bit', go(iRel16, 'uint16', p => all.forEach(i => p.drawIndexedIndirect(ind, i * 20))));
const made = device.createBuffer({ size: args.length * 4, usage: U.INDIRECT | U.STORAGE | U.COPY_DST });
{ const c = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: '@group(0) @binding(0) var<storage,read_write> a: array<u32>; @compute @workgroup_size(1) fn m(@builtin(global_invocation_id) g: vec3u) { let i = g.x; a[i*5] = 6; a[i*5+1] = 1; a[i*5+2] = i*6; a[i*5+3] = i*4; a[i*5+4] = 0; }' }) } });
  const e = device.createCommandEncoder(), q = e.beginComputePass(); q.setPipeline(c); q.setBindGroup(0, device.createBindGroup({ layout: c.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: made } }] })); q.dispatchWorkgroups(N); q.end(); device.queue.submit([e.finish()]); }
await check('indirect, written by a compute shader', go(iRel, 'uint32', p => all.forEach(i => p.drawIndexedIndirect(made, i * 20))));
// by instance, as Bevy does: the instance number picks the place from a storage buffer
const inst = pipe(code('@group(0) @binding(0) var<storage,read> s: array<vec4f>; @vertex fn v(@builtin(vertex_index) k: u32, @builtin(instance_index) n: u32) -> O { let i = s[n].x; return O(vec4f((i + f32(k & 1u)) / 16.0 * 2.0 - 1.0, f32((k >> 1u) & 1u) * 2.0 - 1.0, 0, 1), i * 10.0 + 5.0); }'), []);
const places = buffer(new Float32Array(all.flatMap(i => [i, 0, 0, 0])), U.STORAGE), group = device.createBindGroup({ layout: inst.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: places } }] });
const q1 = ib(new Uint32Array(Q));
await check('many instances', p => { p.setPipeline(inst); p.setBindGroup(0, group); p.setIndexBuffer(q1, 'uint32'); p.drawIndexed(6, N); });
await check('firstInstance', p => { p.setPipeline(inst); p.setBindGroup(0, group); p.setIndexBuffer(q1, 'uint32'); all.forEach(i => p.drawIndexed(6, 1, 0, 0, i)); });
if (feats.includes('indirect-first-instance')) { const b = buffer(new Uint32Array(all.flatMap(i => [6, 1, 0, 0, i])), U.INDIRECT); await check('indirect firstInstance', p => { p.setPipeline(inst); p.setBindGroup(0, group); p.setIndexBuffer(q1, 'uint32'); all.forEach(i => p.drawIndexedIndirect(b, i * 20)); }); }
// vertex_index together with baseVertex: must be index + baseVertex
const vix = pipe(code('@vertex fn v(@builtin(vertex_index) n: u32) -> O { let i = f32(n / 4u); let k = n % 4u; return O(vec4f((i + f32(k & 1u)) / 16.0 * 2.0 - 1.0, f32(k >> 1u) * 2.0 - 1.0, 0, 1), i * 10.0 + 5.0); }'), []);
await check('vertex_index with baseVertex', p => { p.setPipeline(vix); p.setIndexBuffer(iRel, 'uint32'); all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4)); });
await check('vertex_index with baseVertex, indirect', p => { p.setPipeline(vix); p.setIndexBuffer(iRel, 'uint32'); all.forEach(i => p.drawIndexedIndirect(ind, i * 20)); });
// strides
for (const s of [16, 20, 24, 28, 32, 36, 40, 44, 48, 64]) await check('stride ' + s, go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4)), plain(s), buffer(verts(s), U.VERTEX)));
// packed vertices
const packed = async (name, format, bytes, write, unpack) => { const st = bytes + 4, a = new DataView(new ArrayBuffer(N * 4 * st)); for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { write(a, (i * 4 + k) * st, corner(i, k)); a.setFloat32((i * 4 + k) * st + bytes, i * 10 + 5, true); }
  await check(name, go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4)), pipe(code(`@vertex fn v(@location(0) q: ${unpack[0]}, @location(1) c: f32) -> O { return O(vec4f(${unpack[1]}, 0, 1), c); }`), [{ arrayStride: st, attributes: [{ shaderLocation: 0, offset: 0, format }, { shaderLocation: 1, offset: bytes, format: 'float32' }] }]), buffer(a.buffer, U.VERTEX))); };
const r = Math.round;
await packed('unorm16x2', 'unorm16x2', 4, (a, o, c) => c.forEach((v, j) => a.setUint16(o + j * 2, r((v + 1) / 2 * 65535), true)), ['vec2f', 'q * 2.0 - 1.0']);
await packed('unorm16x4', 'unorm16x4', 8, (a, o, c) => c.forEach((v, j) => a.setUint16(o + j * 2, r((v + 1) / 2 * 65535), true)), ['vec4f', 'q.xy * 2.0 - 1.0']);
await packed('snorm16x2', 'snorm16x2', 4, (a, o, c) => c.forEach((v, j) => a.setInt16(o + j * 2, r(v * 32767), true)), ['vec2f', 'q']);
await packed('snorm16x4', 'snorm16x4', 8, (a, o, c) => c.forEach((v, j) => a.setInt16(o + j * 2, r(v * 32767), true)), ['vec4f', 'q.xy']);
await packed('uint16x2', 'uint16x2', 4, (a, o, c) => c.forEach((v, j) => a.setUint16(o + j * 2, r((v + 1) * 8), true)), ['vec2u', 'vec2f(q) / 8.0 - 1.0']);
await packed('float16x2', 'float16x2', 4, (a, o, c) => c.forEach((v, j) => a.setUint16(o + j * 2, half(v), true)), ['vec2f', 'q']);
await packed('float16x4', 'float16x4', 8, (a, o, c) => c.forEach((v, j) => a.setUint16(o + j * 2, half(v), true)), ['vec4f', 'q.xy']);
await packed('uint8x4', 'uint8x4', 4, (a, o, c) => c.forEach((v, j) => a.setUint8(o + j, r((v + 1) * 8))), ['vec4u', 'vec2f(q.xy) / 8.0 - 1.0']);
await packed('uint32', 'uint32', 4, (a, o, c) => a.setUint32(o, r((c[0] + 1) * 8) | r((c[1] + 1) * 8) << 16, true), ['u32', 'vec2f(f32(q & 0xffffu), f32(q >> 16u)) / 8.0 - 1.0']);
function half(v) { if (!v) return 0; const s = v < 0 ? 0x8000 : 0; v = Math.abs(v); const e = Math.floor(Math.log2(v)); return s | (e + 15) << 10 | r((v / 2 ** e - 1) * 1024); }
for (const base of [32764, 65532, 65536, 100000, 131072, 262144, 524288, 1048576]) { const at = base * 12, b = buffer(verts(12), U.VERTEX, at + 800, at);
  await check(`baseVertex from ${base}`, go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, base + i * 4)), p12, b));
  await check(`firstVertex from ${base}`, p => { p.setPipeline(pipe(vs, [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }, { shaderLocation: 1, offset: 8, format: 'float32' }] }], 'triangle-strip')); p.setVertexBuffer(0, b); all.forEach(i => p.draw(4, 1, base + i * 4)); });
  const far = new Uint32Array(abs).map(v => v + base); await check(`large numbers in the index list from ${base}`, go(ib(far), 'uint32', p => p.drawIndexed(96), p12, b)); b.destroy(); }
// far into large buffers, as where a game keeps many meshes together
for (const mb of [16, 64, 128, 250]) { const at = mb * 1048576 - verts(12).byteLength - (mb * 1048576 - verts(12).byteLength) % 12, big = buffer(verts(12), U.VERTEX, mb * 1048576, at);
  await check(`baseVertex at ${mb} MB`, go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, at / 12 + i * 4)), p12, big));
  await check(`buffer offset at ${mb} MB`, go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4)), p12, big, at));
  const two = device.createBuffer({ size: mb * 1048576, usage: U.VERTEX | U.COPY_DST }), e = device.createCommandEncoder(); e.copyBufferToBuffer(big, 0, two, 0, mb * 1048576); device.queue.submit([e.finish()]);
  await check(`copied ${mb} MB, baseVertex`, go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, at / 12 + i * 4)), p12, two)); big.destroy(); two.destroy(); }
{ const mb = 64, at = mb * 1048576 - rel.byteLength, big = buffer(rel, U.INDEX, mb * 1048576, at); await check('firstIndex at 64 MB', go(big, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, at / 4 + i * 6, i * 4)))); }
// two pieces of data about each corner from two buffers, and a large number of draws
const c2 = buffer(new Float32Array(all.flatMap(i => [0, 1, 2, 3].map(() => i * 10 + 5))), U.VERTEX), p2b = buffer(new Float32Array(all.flatMap(i => [0, 1, 2, 3].flatMap(k => corner(i, k)))), U.VERTEX);
await check('two vertex buffers', p => { p.setPipeline(pipe(vs, [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }, { arrayStride: 4, attributes: [{ shaderLocation: 1, offset: 0, format: 'float32' }] }])); p.setVertexBuffer(0, p2b); p.setVertexBuffer(1, c2); p.setIndexBuffer(iRel, 'uint32'); all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4)); });
await check('mapped at creation', (() => { const b = device.createBuffer({ size: vb.size, usage: U.VERTEX, mappedAtCreation: true }); new Float32Array(b.getMappedRange()).set(verts(12)); b.unmap(); return go(iRel, 'uint32', p => all.forEach(i => p.drawIndexed(6, 1, i * 6, i * 4)), p12, b); })());
return { card: adapter.info.description || adapter.info.architecture, out, problems: problems.slice(0, 6) };
