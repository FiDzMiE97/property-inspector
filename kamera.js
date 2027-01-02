// Kamera: strim langsung, zum, lampu, dan pusing automatik bila telefon dikunci menegak.
const K = { stream: null, track: null, zoom: 1, hw: false, torch: false, tilt: 0, starting: null, want: false, set: {}, ev: 0, sw: 1, wide: false, lensa: null };
const MAXPX = 3000;

// Auto cuba yang paling tajam dahulu, mengukur kelajuan preview sebenar, dan turun satu tahap jika bawah LANCAR bingkai sesaat.
// Telefon lemah bermula di tengah. Tahap yang sesuai diingat dalam P.kamA (kamT ialah ingatan cara lama dan tidak dibaca lagi).
const SAIZ = [[2560, 1920], [1920, 1440], [1280, 960]], LANCAR = 18;
const RENDAH = (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4;
const tahap = () => ({ tajam: 0, sederhana: 1, laju: 2 })[P.kam] ?? P.kamA ?? (RENDAH ? 1 : 0);
function kiraFps(ms = 2000) {
  const v = document.getElementById('vid'); if (!v.requestVideoFrameCallback) return Promise.resolve(0);
  return new Promise(ok => { let a = null, z = null, on = true; const f = (t, m) => { if (!on) return; a ||= [t, m.presentedFrames]; z = [t, m.presentedFrames]; v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f);
    setTimeout(() => { on = false; ok(a && z[0] > a[0] ? (z[1] - a[1]) * 1000 / (z[0] - a[0]) : 0); }, ms); });
}
let laras = 0;
async function camLaras() {
  if (tour) return;
  const id = ++laras, tr = K.track, sama = () => id === laras && K.track === tr && !document.hidden, rehat = () => new Promise(r => setTimeout(r, 1200));
  await rehat(); if (!sama()) return; const f = await kiraFps(); if (!sama() || !f) return; K.fps = f;
  if (P.kam || f >= LANCAR || tahap() >= SAIZ.length - 1 || K.cukup) return;
  if (K.zoom !== 1 || K.wide || K.ev || pending || dlg.open) return; // jangan ganggu kerja, cuba lagi bila kamera dibuka semula
  const lama = tahap(); saveP({ kamA: lama + 1 });
  if (await camSemula()) { await rehat(); const g = await kiraFps(); if (!g || !K.track) return; K.fps = g;
    if (g < f * 1.2) { K.cukup = true; saveP({ kamA: lama }); await camSemula(); } // saiz bukan puncanya, contohnya cahaya gelap: kembali ke gambar lebih tajam
    else if (g < LANCAR) camLaras(); }
}
async function camSemula() {
  if (!K.want) return false; K.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); K.stream = K.track = null;
  try { await camStart(); drawZoom(); return true; } catch { camOpen(); return false; }
}
function camStart() {
  if (tour) return kameraLatihan();
  K.want = true; addEventListener('devicemotion', gerak);
  return K.starting ||= (async () => {
    const v = document.getElementById('vid');
    if (K.track?.readyState === 'live') return;
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoCam' });
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(K.wide ? { deviceId: { exact: K.lensa.id } } : { facingMode: { ideal: 'environment' } }), width: { ideal: SAIZ[tahap()][0] }, height: { ideal: SAIZ[tahap()][1] }, frameRate: { ideal: 30 } } });
    if (!K.want) { s.getTracks().forEach(t => t.stop()); return; }
    K.stream = s; K.track = s.getVideoTracks()[0]; v.srcObject = s;
    K.track.onended = () => { K.track = null; if (K.want && !document.hidden) camOpen(); };
    await v.play().catch(() => {});
    if (!K.wide && v.videoWidth) saveP({ kamS: [Math.max(v.videoWidth, v.videoHeight), Math.min(v.videoWidth, v.videoHeight)] }); // saiz sebenar yang diberi telefon
    const c = K.track.getCapabilities?.() || {};
    K.caps = c; K.hw = !!(c.zoom && c.zoom.max > c.zoom.min); K.torch = false; K.zoom = 1; K.set = {}; K.ev = 0; K.sw = 1; v.style.filter = '';
    await camZoom(1);
  })().finally(() => K.starting = null);
}
function camStop() {
  K.want = false; K.wide = false; laras++; removeEventListener('devicemotion', gerak); K.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
  K.stream = K.track = null; document.getElementById('vid').srcObject = null;
}
// Setiap arahan kamera dihantar bersama tetapan yang sudah ada, supaya zum, lampu dan cerah tidak saling membatalkan.
async function setKam(o) { const a = { ...K.set, ...o }; await K.track.applyConstraints({ advanced: [a] }); K.set = a; }
// Nilai zum yang ditunjuk. Lensa lebar bermula pada 0.5.
const zumKini = () => K.zoom * (K.wide ? .5 : 1);
function zoomSteps() {
  const min = K.hw && !K.wide ? K.caps.zoom.min : 1, max = K.wide ? 3 : maxZoom(), a = [1, 3].filter(z => z <= max + .01);
  if (min < 1) a.unshift(Math.round(Math.max(min, .5) * 10) / 10); else if (K.lensa) a.unshift(.5); return a;
}
// Chrome Android tidak memberi zum bawah 1, jadi 0.5 dibuka sebagai kamera belakang yang berasingan jika telefon menunjukkannya.
// P.lensa: '' pilih sendiri, 'x' tutup, atau nombor kamera yang dipilih dalam Tetapan.
async function cariLensa() {
  if (tour) return;
  const kini = K.track?.getSettings?.().deviceId; if (!kini || K.wide) return;
  const d = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'videoinput').map(x => ({ id: x.deviceId, n: /(\d+), facing back/i.exec(x.label)?.[1], ir: /infrared/i.test(x.label) }));
  K.belakang = d.filter(x => x.n && !x.ir && x.id !== kini).sort((a, b) => a.n - b.n);
  K.lensa = P.lensa === 'x' ? null : K.belakang.find(x => x.n === P.lensa) || (P.lensa ? null : K.belakang[0]) || null;
}
async function tukarLensa(lebar) {
  if (K.wide === lebar) return true; const v = document.getElementById('vid');
  laras++; K.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); K.stream = K.track = null; v.srcObject = null; K.wide = lebar;
  try { await camStart(); return true; } catch { if (!K.want) return false; if (lebar) { K.wide = false; K.lensa = null; try { await camStart(); } catch { camOpen(); } } else camOpen(); return false; }
}
async function camZoom(z) {
  if (K.hw) { const { min, max } = K.caps.zoom; z = Math.min(max, Math.max(min, z)); try { await setKam({ zoom: z }); } catch { K.hw = false; } }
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
// Cerah: ev -1 hingga 1. Guna pendedahan kamera jika telefon menyokong, jika tidak gambar dan preview dicerahkan oleh app.
let evNext = null, evRun = false;
async function cerahkan(v) {
  K.ev = Math.max(-1, Math.min(1, v)); if (Math.abs(K.ev) < .05) K.ev = 0;
  evNext = K.ev; if (evRun) return; evRun = true;
  while (evNext != null) {
    const n = evNext, c = K.caps?.exposureCompensation, tr = K.track; evNext = null; let ok = false; if (!tr) break;
    if (c && c.max > 0 && c.min < 0 && !K.evGagal) try { await setKam({ exposureCompensation: n * Math.min(3, n < 0 ? -c.min : c.max) }); ok = true; } catch { if (tr === K.track) K.evGagal = true; }
    if (tr !== K.track) break;
    K.sw = ok || !n ? 1 : 2 ** (n * 1.3); document.getElementById('vid').style.filter = K.sw === 1 ? '' : `brightness(${K.sw.toFixed(2)})`;
  }
  evRun = false;
}
// FOKUS: tekan pada gambar. Chrome mahu titik ikut sensor yang melintang, jadi titik skrin dipusing dahulu (sensor belakang biasa dipasang 90 darjah).
const titikSensor = (x, y, a) => a === 90 ? [x, y] : a === 270 ? [1 - x, 1 - y] : a === 180 ? [1 - y, x] : [y, 1 - x];
async function fokusDi(x, y) {
  if (tour || !K.track || !navigator.mediaDevices.getSupportedConstraints?.().pointsOfInterest) return false;
  if (!K.hw) { x = (x - .5) / K.zoom + .5; y = (y - .5) / K.zoom + .5; }
  const [sx, sy] = titikSensor(x, y, screen.orientation?.angle || 0), f = K.caps?.focusMode?.includes('continuous') ? { focusMode: 'continuous' } : {};
  try { await K.track.applyConstraints({ advanced: [{ ...K.set, ...f, pointsOfInterest: [{ x: sx, y: sy }] }] }); return true; } catch { return false; }
}
async function camTorch() { try { await setKam({ torch: !K.torch }); K.torch = !K.torch; } catch {} }

// Sensor kedudukan hanya dibaca semasa kamera terbuka, dan paling kerap 5 kali sesaat.
let gerakT = 0;
function gerak(e) {
  if (e.timeStamp - gerakT < 200) return; gerakT = e.timeStamp;
  const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
  const upright = (screen.orientation?.angle || 0) === 0; let t = K.tilt;
  if (!upright) t = 0;
  else if (Math.abs(g.x) > 7 && Math.abs(g.y) < 4) t = g.x > 0 ? -90 : 90;
  else if (Math.abs(g.y) > 6) t = 0;
  if (t !== K.tilt) { K.tilt = t; const c = document.getElementById('cam'); c.style.setProperty('--rot', -t + 'deg'); document.body.classList.toggle('miring', !!t); document.body.style.setProperty('--rot', -t + 'deg'); }
}

function drawTo(src, sw, sh, crop, rot, max, cerah = 1) {
  const cw = sw / crop, ch = sh / crop, k = Math.min(1, max / Math.max(cw, ch)), w = Math.round(cw * k), h = Math.round(ch * k);
  const c = document.createElement('canvas'), turn = rot % 180 !== 0; c.width = turn ? h : w; c.height = turn ? w : h;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; if (cerah !== 1) x.filter = `brightness(${cerah})`; x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180);
  x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, -w / 2, -h / 2, w, h); return c;
}
function camFrame(max = MAXPX) {
  const v = document.getElementById('vid'); if (!v.videoWidth || v.readyState < 2) return null;
  return drawTo(v, v.videoWidth, v.videoHeight, K.hw ? 1 : K.zoom, K.tilt, max, K.sw);
}
// Gambar diputar, dikecilkan dan dimampatkan dalam Worker supaya skrin dan preview tidak tersekat semasa snap.
// grab() hanya menyalin bingkai semasa. Jika Worker tidak boleh digunakan, cara kanvas biasa mengambil alih.
const KW = { w: null, ok: false, n: 0, wait: new Map() };
function kerjaGambar() {
  const lukis = (src, sw, sh, crop, rot, max, cerah = 1) => {
    const cw = sw / crop, ch = sh / crop, k = Math.min(1, max / Math.max(cw, ch)), w = Math.round(cw * k), h = Math.round(ch * k), t = rot % 180 !== 0, c = new OffscreenCanvas(t ? h : w, t ? w : h), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; if (cerah !== 1) x.filter = `brightness(${cerah})`; x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180); x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, -w / 2, -h / 2, w, h); return c;
  };
  onmessage = async e => {
    const { id, src, crop, rot, max, cerah } = e.data;
    try {
      const c = lukis(src, src.displayWidth || src.width, src.displayHeight || src.height, crop, rot, max, cerah); src.close(); const s = lukis(c, c.width, c.height, 1, 0, 320);
      const th = await s.convertToBlob({ type: 'image/jpeg', quality: .75 }); postMessage({ id, th });
      const full = await c.convertToBlob({ type: 'image/jpeg', quality: .88 }); postMessage({ id, full, w: c.width, h: c.height });
    } catch (x) { postMessage({ id, err: String(x?.message || x) }); }
  };
}
function hantar(src, crop, rot, max, onthumb, cerah = 1) {
  return new Promise((ok, no) => { const id = ++KW.n; KW.wait.set(id, { ok, no, onthumb, th: null }); KW.w.postMessage({ id, src, crop, rot, max, cerah }, [src]); });
}
async function kerjaMula() {
  if (KW.w || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return;
  try {
    KW.w = new Worker(URL.createObjectURL(new Blob([`(${kerjaGambar})()`], { type: 'text/javascript' })));
    const mati = () => { KW.ok = false; for (const q of KW.wait.values()) q.no(new Error('Gambar gagal diproses')); KW.wait.clear(); };
    KW.w.onerror = mati;
    KW.w.onmessage = e => { const d = e.data, q = KW.wait.get(d.id); if (!q) return; if (d.err) { KW.wait.delete(d.id); q.no(new Error(d.err)); } else if (d.th) { q.th = d.th; q.onthumb?.(d.th); } else { KW.wait.delete(d.id); q.ok({ full: d.full, th: q.th, w: d.w, h: d.h }); } };
    const c = document.createElement('canvas'); c.width = 8; c.height = 6; c.getContext('2d').fillRect(0, 0, 8, 6); // cuba sekali dahulu sebelum dipercayai dengan gambar sebenar
    const r = await hantar(await createImageBitmap(c), 1, 90, 100); KW.ok = r.w === 6 && r.h === 8 && r.full.size > 0 && r.th.size > 0;
  } catch { KW.ok = false; }
}
function grab() {
  const v = document.getElementById('vid'); if (!K.track || !v.videoWidth || v.readyState < 2) return null;
  if (!KW.ok) return camFrame();
  // VideoFrame tidak menyalin piksel, jadi paling laju. Hanya diguna jika pelayar faham putaran kamera dan saiznya sepadan,
  // dan tiada gambar lain dalam giliran kerana bingkai yang ditahan boleh menyekat preview.
  let bm = null;
  if (!KW.wait.size && typeof VideoFrame === 'function' && 'rotation' in VideoFrame.prototype) try { bm = new VideoFrame(v); if (bm.displayWidth !== v.videoWidth || bm.displayHeight !== v.videoHeight) { bm.close(); bm = null; } } catch { bm = null; }
  return { bm: bm || createImageBitmap(v), w: v.videoWidth, h: v.videoHeight, crop: K.hw ? 1 : K.zoom, rot: K.tilt, cerah: K.sw };
}
// Pulangan: gambar penuh, gambar kecil dan saiznya. onthumb dipanggil sebaik gambar kecil siap.
async function encode(src, onthumb) {
  if (src.bm) return hantar(await src.bm, src.crop, src.rot, MAXPX, onthumb, src.cerah);
  const w = src.width, h = src.height, th = await toBlob(smallOf(src), .75); onthumb(th); const full = await toBlob(src); src.width = 0; return { full, th, w, h };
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
