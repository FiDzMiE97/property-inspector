// Kamera: strim langsung, zum, lampu, dan pusing automatik bila telefon dikunci menegak.
const K = { stream: null, track: null, zoom: 1, hw: false, torch: false, tilt: 0, starting: null, want: false };
const MAXPX = 3000;

function camStart() {
  K.want = true;
  return K.starting ||= (async () => {
    const v = document.getElementById('vid');
    if (K.track?.readyState === 'live') return;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCam' });
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } } });
    if (!K.want) { s.getTracks().forEach(t => t.stop()); return; }
    K.stream = s; K.track = s.getVideoTracks()[0]; v.srcObject = s;
    K.track.onended = () => { K.track = null; if (K.want && !document.hidden) camOpen(); };
    await v.play().catch(() => {});
    const c = K.track.getCapabilities?.() || {};
    K.caps = c; K.hw = !!(c.zoom && c.zoom.max > c.zoom.min); K.torch = false; K.zoom = 1;
    await camZoom(1);
  })().finally(() => K.starting = null);
}
function camStop() {
  K.want = false; K.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
  K.stream = K.track = null; document.getElementById('vid').srcObject = null;
}
function zoomSteps() {
  if (!K.hw) return [1, 2, 3];
  const { min, max } = K.caps.zoom, a = [1, 2, 3].filter(z => z >= min && z <= max);
  if (min < 1) a.unshift(Math.round(min * 10) / 10); return a.length ? a : [min];
}
async function camZoom(z) {
  if (K.hw) { const { min, max } = K.caps.zoom; z = Math.min(max, Math.max(min, z)); try { await K.track.applyConstraints({ advanced: [{ zoom: z }] }); } catch { K.hw = false; } }
  if (!K.hw) z = Math.min(5, Math.max(1, z));
  K.zoom = z; document.getElementById('vid').style.transform = K.hw ? '' : `scale(${z})`;
}
// Hanya satu arahan zum dihantar pada satu masa supaya kamera tidak tersekat semasa cubit atau slider bergerak.
const minZoom = () => K.hw ? K.caps.zoom.min : 1, maxZoom = () => K.hw ? Math.min(K.caps.zoom.max, 10) : 5;
let zNext = null, zRun = false;
async function zoomSoon(z, done) {
  zNext = Math.max(minZoom(), Math.min(maxZoom(), z)); if (zRun) return; zRun = true;
  while (zNext != null) { const n = zNext; zNext = null; await camZoom(n); done(); } zRun = false;
}
function camPinch(el, onzoom) {
  const pt = new Map(); let d0 = 0, z0 = 1;
  const dist = () => { const [a, b] = [...pt.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  el.addEventListener('pointerdown', e => { if (e.target.closest('button,#zs')) return; pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pt.size === 2) { d0 = dist(); z0 = K.zoom; } });
  el.addEventListener('pointermove', e => { if (!pt.has(e.pointerId)) return; pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pt.size === 2 && d0 > 0) zoomSoon(z0 * dist() / d0, onzoom); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, e => { pt.delete(e.pointerId); d0 = 0; });
}
async function camTorch() { try { await K.track.applyConstraints({ advanced: [{ torch: !K.torch }] }); K.torch = !K.torch; } catch {} }

addEventListener('devicemotion', e => {
  const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
  const upright = (screen.orientation?.angle || 0) === 0; let t = K.tilt;
  if (!upright) t = 0;
  else if (Math.abs(g.x) > 7 && Math.abs(g.y) < 4) t = g.x > 0 ? -90 : 90;
  else if (Math.abs(g.y) > 6) t = 0;
  if (t !== K.tilt) { K.tilt = t; document.getElementById('tilt').hidden = !t; }
});

function drawTo(src, sw, sh, crop, rot, max) {
  const cw = sw / crop, ch = sh / crop, k = Math.min(1, max / Math.max(cw, ch)), w = Math.round(cw * k), h = Math.round(ch * k);
  const c = document.createElement('canvas'), turn = rot % 180 !== 0; c.width = turn ? h : w; c.height = turn ? w : h;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180);
  x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, -w / 2, -h / 2, w, h); return c;
}
function camFrame(max = MAXPX) {
  const v = document.getElementById('vid'); if (!v.videoWidth || v.readyState < 2) return null;
  return drawTo(v, v.videoWidth, v.videoHeight, K.hw ? 1 : K.zoom, K.tilt, max);
}
const toBlob = (c, q = .88) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Gambar gagal diproses')), 'image/jpeg', q));
const smallOf = c => drawTo(c, c.width, c.height, 1, 0, 320);
async function fileCanvas(file) {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), c = drawTo(b, b.width, b.height, 1, 0, MAXPX); b.close(); return c;
}
// Masa asal gambar daripada EXIF; kalau tiada, guna tarikh fail.
async function shotTime(file) {
  try {
    const d = new DataView(await file.slice(0, 131072).arrayBuffer());
    if (d.getUint16(0) === 0xFFD8) for (let o = 2; o < d.byteLength - 10;) {
      const m = d.getUint16(o), n = d.getUint16(o + 2);
      if (m === 0xFFE1 && d.getUint32(o + 4) === 0x45786966) {
        const s = new TextDecoder('latin1').decode(new Uint8Array(d.buffer, o, Math.min(n + 2, d.byteLength - o)));
        const all = [...s.matchAll(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/g)].map(a => +new Date(+a[1], a[2] - 1, +a[3], +a[4], +a[5], +a[6])).filter(t => t > 0);
        if (all.length) return Math.min(...all);
      }
      if ((m & 0xFF00) !== 0xFF00 || m === 0xFFDA) break; o += 2 + n;
    }
  } catch {}
  return file.lastModified || Date.now();
}
