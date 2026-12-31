// ZIP (tanpa mampat, JPEG memang sudah mampat), PDF, sandaran dan pulihkan. Tiada pustaka luar.
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c; } return t; })();
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const clean = s => String(s).normalize('NFC').replace(/[\\/:*?"<>|#%&'\x00-\x1f]+/g, '-').replace(/\s+/g, ' ').replace(/^[. -]+|[. -]+$/g, '').slice(0, 60) || 'Tanpa nama';
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const enc = new TextEncoder();

class Zip {
  constructor() { this.parts = []; this.cd = []; this.off = 0; this.n = 0; }
  async add(name, blob, t = Date.now()) {
    if (!(blob instanceof Blob)) blob = new Blob([blob]);
    const crc = crc32(new Uint8Array(await blob.arrayBuffer())), nm = enc.encode(name), d = new Date(t);
    const tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = Math.max(0, d.getFullYear() - 1980) << 9 | d.getMonth() + 1 << 5 | d.getDate();
    const mid = v => { v.setUint16(0, 20, true); v.setUint16(2, 0x800, true); v.setUint16(4, 0, true); v.setUint16(6, tm, true); v.setUint16(8, dt, true); v.setUint32(10, crc, true); v.setUint32(14, blob.size, true); v.setUint32(18, blob.size, true); v.setUint16(22, nm.length, true); };
    const L = new ArrayBuffer(30), lv = new DataView(L); lv.setUint32(0, 0x04034b50, true); mid(new DataView(L, 4));
    const C = new ArrayBuffer(46), cv = new DataView(C); cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); mid(new DataView(C, 6)); cv.setUint32(38, name.endsWith('/') ? 0x10 : 0, true); cv.setUint32(42, this.off, true);
    this.parts.push(L, nm, blob); this.cd.push(C, nm); this.off += 30 + nm.length + blob.size; this.n++;
    if (this.off > 3.9e9 || this.n > 65000) throw new Error('Terlalu besar untuk satu ZIP. Pilih lebih sedikit lorong.');
  }
  dir(name) { return this.add(name, ''); } // folder ditulis berasingan kerana ada app fail yang memerlukannya
  done() {
    const cl = this.cd.reduce((a, x) => a + (x.byteLength), 0), E = new ArrayBuffer(22), v = new DataView(E);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, this.n, true); v.setUint16(10, this.n, true); v.setUint32(12, cl, true); v.setUint32(16, this.off, true);
    return new Blob([...this.parts, ...this.cd, E], { type: 'application/zip' });
  }
}
async function unzip(file) {
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()), tv = new DataView(tail.buffer); let e = tail.length - 22;
  while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return salvage(file);
  const n = tv.getUint16(e + 10, true), size = tv.getUint32(e + 12, true), start = tv.getUint32(e + 16, true);
  const b = new Uint8Array(await file.slice(start, start + size).arrayBuffer()), d = new DataView(b.buffer), out = new Map(), td = new TextDecoder();
  for (let i = 0, o = 0; i < n; i++) {
    const nl = d.getUint16(o + 28, true), name = td.decode(b.subarray(o + 46, o + 46 + nl)), sz = d.getUint32(o + 20, true), off = d.getUint32(o + 42, true), crc = d.getUint32(o + 16, true), stored = d.getUint16(o + 10, true) === 0;
    out.set(name, { crc, async blob(type) {
      if (!stored) throw new Error('ZIP ini telah dimampat semula. Guna fail sandaran asal.');
      const h = new DataView(await file.slice(off, off + 30).arrayBuffer()), s = off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const buf = await file.slice(s, s + sz).arrayBuffer();
      if (buf.byteLength !== sz || crc32(new Uint8Array(buf)) !== crc) throw new Error('Fail sandaran tidak lengkap atau rosak.');
      return new Blob([buf], { type });
    } });
    o += 46 + nl + d.getUint16(o + 30, true) + d.getUint16(o + 32, true);
  }
  return out;
}

// Fail terpotong (muat turun tak habis): baca satu demi satu dari awal dan ambil apa yang lengkap.
async function salvage(file) {
  const out = new Map(); let o = 0;
  while (o + 30 < file.size) {
    const h = new DataView(await file.slice(o, o + 30).arrayBuffer()); if (h.getUint32(0, true) !== 0x04034b50) break;
    const crc = h.getUint32(14, true), sz = h.getUint32(18, true), nl = h.getUint16(26, true), s = o + 30 + nl + h.getUint16(28, true); if (s + sz > file.size) break;
    const name = await file.slice(o + 30, o + 30 + nl).text();
    out.set(name, { async blob(type) { const b = await file.slice(s, s + sz).arrayBuffer(); if (crc32(new Uint8Array(b)) !== crc) throw new Error('Fail rosak.'); return new Blob([b], { type }); } }); o = s + sz;
  }
  if (!out.size) throw new Error('Fail ini rosak atau bukan ZIP.');
  return out;
}

/* ---------- ZIP satu taman ---------- */
const csv = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
// Sesetengah app fail di telefon RAM kecil tumbang bila membuka ZIP besar, jadi ZIP dipecahkan antara rumah.
// Setiap bahagian ialah ZIP lengkap yang boleh dibuka sendiri. Pulangan: senarai ZIP, atau null jika dibatalkan.
const PARTMAX = 100e6;
async function lightJpeg(b) {
  const bm = await createImageBitmap(b), c = drawTo(bm, bm.width, bm.height, 1, 0, 1600); bm.close();
  const out = await toBlob(c, .75); c.width = 0; return out;
}
const namaFail = (h, p, cnt) => { const k = clean(houseName(h)).replace(/ /g, '-') + (p.label ? '_' + p.label : ''), c = k.toLowerCase(); cnt[c] = (cnt[c] || 0) + 1; return `${k}_${cnt[c]}.jpg`; };
const failBukti = (h, i, n) => `${clean(houseName(h)).replace(/ /g, '-')}_belakang tiada akses${n > 1 ? '_' + (i + 1) : ''}.jpg`;
async function salinanBukti(h, simpan) { // dikecilkan kerana satu gambar disalin ke banyak rumah
  const out = [], ps = buktiOf(h); for (let i = 0; i < ps.length; i++) { await ps[i].saving; let b = simpan.get(ps[i].id); if (!b) { b = await get('full', ps[i].id); if (!b) continue; simpan.set(ps[i].id, b = await lightJpeg(b)); } out.push([failBukti(h, i, ps.length), b, ps[i].t]); } return out;
}
const folderRumah = h => (/^\d/.test(houseName(h)) ? 'No ' : '') + clean(houseName(h));
const unik = (set, n) => { let x = n; for (let i = 2; set.has(x.toLowerCase()); i++) x = `${n} - ${i}`; set.add(x.toLowerCase()); return x; };
// Satu taman sekali gus: Taman / Lorong / Rumah.
async function makeZip(lanes, tick, stop, light) {
  const root = clean(S.proj.name), out = [], dirs = new Set(), bukti = new Map(); let z, rows, has = false, dalam;
  const open = async () => { z = new Zip(); dalam = new Set(); rows = [['Lorong', 'Rumah', 'Jumlah gambar', ...LABELS, 'Status belakang', 'Catatan'].map(csv).join(',')]; await z.dir(`${root}/`); };
  const shut = async () => { await z.add(`${root}/senarai rumah${out.length ? ' ' + (out.length + 1) : ''}.csv`, '\ufeff' + rows.join('\r\n')); out.push(z.done()); };
  await open();
  for (const l of [lanes].flat()) {
    const dir = unik(dirs, clean(laneName(l))), used = new Set();
    for (const h of filled(l.id)) {
      const ps = ikutSisi(photosOf(h.id)), cnt = {}, files = [], sub = unik(used, folderRumah(h)); // nombor yang berulang dapat folder berasingan
      for (const p of ps) {
        if (stop()) return null;
        await p.saving; let b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca di ' + houseName(h));
        if (light) b = await lightJpeg(b); files.push([namaFail(h, p, cnt), b, p.t]);
      }
      const asal = files.length; files.push(...await salinanBukti(h, bukti));
      if (has && z.off + files.reduce((a, f) => a + f[1].size, 0) > PARTMAX) { await shut(); await open(); }
      if (!dalam.has(dir)) { dalam.add(dir); await z.dir(`${root}/${dir}/`); }
      const at = `${root}/${dir}/${sub}/`; await z.dir(at); has = true;
      for (const [i, [n, b, t]] of files.entries()) { if (stop()) return null; await z.add(at + n, b, t); if (i < asal) tick(); }
      rows.push([laneName(l), houseName(h), ps.length, ...LABELS.map(x => ps.filter(p => p.label === x).length), statusB(h), h.note].map(csv).join(','));
    }
  }
  await shut(); return out;
}

// Gambar terus tanpa ZIP, untuk telefon yang app failnya tidak dapat membuka ZIP.
async function directFiles(lanes, tick, stop) {
  const out = [], dirs = new Set(), bukti = new Map();
  for (const l of lanes) { const dir = unik(dirs, clean(laneName(l))), subs = new Set(); for (const h of filled(l.id)) { const sub = unik(subs, folderRumah(h)), cnt = {}; for (const p of ikutSisi(photosOf(h.id))) {
    if (stop()) return null;
    await p.saving; const b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca di ' + houseName(h));
    const name = namaFail(h, p, cnt); out.push({ f: new File([b], `${dir}_${sub === folderRumah(h) ? '' : sub + '_'}${name}`, { type: 'image/jpeg', lastModified: p.t }), h: `${laneName(l)}, ${houseName(h)}`, dir, sub, name }); tick();
  } for (const [name, b, t] of await salinanBukti(h, bukti)) out.push({ f: new File([b], `${dir}_${sub === folderRumah(h) ? '' : sub + '_'}${name}`, { type: 'image/jpeg', lastModified: t }), h: `${laneName(l)}, ${houseName(h)}`, dir, sub, name }); } }
  return out;
}
// Tulis terus ke folder pilihan staff: Projek / Lorong / Rumah.
// Setiap folder projek menyimpan senarai (DATAF) gambar yang sudah ditulis, jadi eksport seterusnya menulis gambar baru sahaja dan boleh disambung jika terputus.
// Fail yang tiada dalam senarai dianggap milik pengguna dan tidak pernah ditulis ganti.
const DATAF = 'data-inspector.json', SERENTAK = RENDAH ? 2 : 4;
const versiFoto = p => `${p.w}x${p.h}-${p.thumb?.size || 0}`; // berubah bila gambar dipusing
// Nama fail kekal sama bagi gambar yang sudah disimpan, walaupun gambar lain dibuang. Gambar baru dapat nombor seterusnya.
// niat ialah senarai nama yang sedang ditulis semasa app tertutup mengejut. Nama itu diguna semula supaya tiada fail berganda.
function rancangFolder(lanes, f, niat = {}) {
  const out = [], dirs = new Set(), ada = new Map(), di = (d, r) => { const k = `${d}/${r}`.toLowerCase(); let s = ada.get(k); if (!s) ada.set(k, s = new Set()); return s; };
  for (const x of [...Object.values(f), ...Object.values(niat)]) di(x.d, x.r).add(x.n.toLowerCase());
  for (const l of lanes) {
    const d = unik(dirs, clean(laneName(l))), subs = new Set();
    for (const h of filled(l.id)) {
      const r = unik(subs, folderRumah(h)), guna = di(d, r), dasar = clean(houseName(h)).replace(/ /g, '-'), bs = buktiOf(h);
      const xs = [...ikutSisi(photosOf(h.id)).map(p => ({ p, key: `${h.id}:${p.id}`, asas: dasar + (p.label ? '_' + p.label : ''), v: versiFoto(p) })), ...bs.map(p => ({ p, key: `${h.id}:b:${p.id}`, asas: dasar + '_belakang tiada akses', v: 'b' + versiFoto(p), bukti: true }))];
      const cocok = (x, o) => o && o.d === d && o.r === r && o.n.startsWith(x.asas + '_') && /^\d+\.jpg$/.test(o.n.slice(x.asas.length + 1));
      for (const x of xs) { if (cocok(x, f[x.key])) x.n = f[x.key].n; else if (cocok(x, niat[x.key])) { x.n = niat[x.key].n; x.sambung = true; } }
      for (const x of xs) out.push(Object.assign(x, { d, r, l: l.id, guna }));
    }
  }
  return out;
}
const namaSeterusnya = x => { for (let i = 1; ; i++) { const n = `${x.asas}_${i}.jpg`; if (!x.guna.has(n.toLowerCase())) { x.guna.add(n.toLowerCase()); return n; } } };
async function serentak(xs, n, fn) { let i = 0, salah = null; await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length && !salah) try { await fn(xs[i++]); } catch (e) { salah ||= e; } })); if (salah) throw salah; }
async function bacaData(dir) { try { return JSON.parse(await (await (await dir.getFileHandle(DATAF)).getFile()).text()); } catch { return null; } }
async function folderProjek(top) {
  const pid = S.proj.id, want = clean(S.proj.name); let d = await bacaData(top); if (d?.pid === pid) return { root: top, d };
  for (let i = 1, name = want; ; i++, name = `${want} - ${i}`) {
    let h = null; try { h = await top.getDirectoryHandle(name); } catch (e) { if (e.name === 'TypeMismatchError') continue; if (e.name !== 'NotFoundError') throw e; }
    if (!h) return { root: await top.getDirectoryHandle(name, { create: true }), d: { app: 'property-inspector', v: 1, pid, f: {} } };
    d = await bacaData(h); if (d?.pid === pid) return { root: h, d };
  }
}
async function writeFolders(top, lanes, lapor, stop) {
  await Promise.allSettled(S.photos.map(p => p.saving));
  const { root, d } = await folderProjek(top), f = d.f ||= {}, niat = d.niat || {}, rancang = rancangFolder(lanes, f, niat), simpanan = new Map(), bukti = new Map();
  const cache = (k, fn) => { let v = simpanan.get(k); if (!v) simpanan.set(k, v = fn()); return v; };
  const buka = x => cache(`${x.d}/${x.r}`, async () => {
    const lorong = await cache(x.d, () => root.getDirectoryHandle(x.d, { create: true })), h = await lorong.getDirectoryHandle(x.r, { create: true }), nama = new Set();
    for await (const n of h.keys()) { nama.add(n.toLowerCase()); x.guna.add(n.toLowerCase()); } return { h, nama };
  });
  let kotor = 0, giliran = Promise.resolve();
  const catat = () => { kotor = 0; const s = JSON.stringify(d); return giliran = giliran.then(async () => { const w = await (await root.getFileHandle(DATAF, { create: true })).createWritable(); await w.write(s); await w.close(); }); };
  // Buka setiap folder rumah dahulu secara serentak, kemudian banding.
  await serentak([...new Map(rancang.map(x => [`${x.d}/${x.r}`, x])).values()], SERENTAK * 2, async x => { if (!stop()) await buka(x); });
  const kerja = []; if (!stop()) for (const x of rancang) { const { nama } = await buka(x), o = f[x.key]; if (!(o && x.n && !x.sambung && o.v === x.v && nama.has(x.n.toLowerCase()))) kerja.push(x); }
  if (stop()) return { n: 0, name: root.name, cut: true };
  for (const x of kerja) x.n ||= namaSeterusnya(x);
  const total = kerja.length, langkau = rancang.length - total; let n = 0; lapor(0, total, langkau);
  const kunci = new Set(rancang.map(x => x.key)), sesat = Object.entries(niat).filter(([q]) => !kunci.has(q)).map(([, o]) => o); // gambar yang dibuang sebelum sempat disambung
  if (total) { d.niat = Object.fromEntries(kerja.map(x => [x.key, { d: x.d, r: x.r, n: x.n }])); d.lama = [...(d.lama || []), ...sesat]; await catat(); }
  const tulis = async (x, h, b) => { const fh = await h.getFileHandle(x.n, { create: true }); if (x.sambung && (await fh.getFile()).size === b.size) return; const w = await fh.createWritable(); try { await w.write(b); await w.close(); } catch (e) { w.abort?.().catch(() => {}); throw e; } if ((await fh.getFile()).size !== b.size) throw new Error(`${x.r}/${x.n} tidak lengkap`); };
  try {
    await serentak(kerja, SERENTAK, async x => {
      if (stop()) return; const { h } = await buka(x);
      let b = await (x.bukti ? bukti.get(x.p.id) || (bukti.set(x.p.id, get('full', x.p.id).then(b => b && lightJpeg(b))), bukti.get(x.p.id)) : get('full', x.p.id));
      if (!b) throw new Error(`Ada gambar yang tidak dapat dibaca di ${x.r}`);
      try { await tulis(x, h, b); } catch (e) { if (/quota/i.test(e?.name + e?.message)) throw e; await new Promise(r => setTimeout(r, 400)); await tulis(x, h, b); } // cuba sekali lagi, ada telefon yang gagal sekejap
      const o = f[x.key]; if (o && `${o.d}/${o.r}/${o.n}`.toLowerCase() !== `${x.d}/${x.r}/${x.n}`.toLowerCase()) (d.lama ||= []).push({ d: o.d, r: o.r, n: o.n, s: o.s }); f[x.key] = { d: x.d, r: x.r, n: x.n, v: x.v, l: x.l, s: b.size }; lapor(++n, total, langkau); if (++kotor >= 20) await catat();
    });
  } finally { if (n === total) delete d.niat; if (total) await catat().catch(e => { if (n === total) throw e; }); }
  // Fail yang app pernah tulis tetapi gambarnya sudah dibuang, dipindah atau ditukar nama.
  const kini = new Set(rancang.map(x => `${x.d}/${x.r}/${x.n}`.toLowerCase())), pilih = new Set(lanes.map(l => l.id));
  const lama = (d.lama ||= []); return { n, langkau, name: root.name, cut: n < total, root, lama: [...lama, ...Object.entries(f).filter(([k, o]) => !kunci.has(k) && (pilih.has(o.l) || !lane(o.l))).map(([k, o]) => ({ ...o, k }))].filter(o => !kini.has(`${o.d}/${o.r}/${o.n}`.toLowerCase())), d, catat };
}
// Buang fail lama hanya jika saiznya masih sama seperti semasa app menulisnya.
async function buangLama({ root, lama, d, catat }) {
  let n = 0;
  for (const o of lama) {
    try { const a = await root.getDirectoryHandle(o.d), b = await a.getDirectoryHandle(o.r); if (o.s == null || (await (await b.getFileHandle(o.n)).getFile()).size === o.s) { await b.removeEntry(o.n); n++; } await a.removeEntry(o.r).catch(() => {}); await root.removeEntry(o.d).catch(() => {}); } catch {}
    if (o.k) delete d.f[o.k];
  }
  d.lama = []; await catat(); return n;
}
// Chrome mengehadkan bilangan dan saiz fail bagi setiap kongsi, jadi gambar dibahagi kepada kumpulan kecil.
function shareGroups(fs) {
  const out = []; let size = 0;
  for (const x of fs) { if (!out.length || out.at(-1).length >= 10 || size + x.f.size > 45e6) { out.push([]); size = 0; } out.at(-1).push(x); size += x.f.size; }
  return out;
}

/* ---------- PDF ---------- */
const pdfText = s => '(' + [...String(s)].map(c => { const n = c.charCodeAt(0); return c === '–' || c === '—' ? '-' : n > 255 || n < 32 ? '?' : n > 126 ? '\\' + n.toString(8).padStart(3, '0') : c.replace(/[()\\]/g, '\\$&'); }).join('') + ')';
async function makePdf(lanes, staff, tick, stop) {
  const W = 595, H = 842, M = 36, G = 14, CW = (W - 2 * M - G) / 2, IH = CW * .75, RH = IH + 24, parts = [], off = [0]; let pos = 0;
  const push = x => { if (typeof x === 'string') x = Uint8Array.from(x, c => c.charCodeAt(0)); parts.push(x); pos += x.size ?? x.length; };
  const obj = (id, body) => { off[id] = pos; push(`${id} 0 obj\n${body}\nendobj\n`); };
  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); let id = 5; const pages = []; let pg = null, y = 0;
  const T = (x, yy, s, sz = 9, b = 0, col = '0.05 0.11 0.2') => { pg.s += `BT /F${b ? 2 : 1} ${sz} Tf ${col} rg ${x} ${yy.toFixed(1)} Td ${pdfText(s)} Tj ET\n`; };
  const flush = () => { if (!pg) return; const s = id++, p = id++; obj(s, `<</Length ${pg.s.length}>>\nstream\n${pg.s}endstream`); obj(p, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<<${pg.x}>>>>/Contents ${s} 0 R>>`); pages.push(p); pg = null; };
  const page = () => { flush(); pg = { s: '', x: '' }; y = H - M; T(M, 20, S.proj.name.slice(0, 70), 8, 0, '.4 .45 .5'); T(W - M - 42, 20, 'Muka ' + (pages.length + 1), 8, 0, '.4 .45 .5'); };
  page(); T(M, y - 16, S.proj.name.slice(0, 50), 18, 1); y -= 32;
  T(M, y, [S.proj.loc, staff && 'Staff: ' + staff, 'Tarikh: ' + new Date().toLocaleDateString('ms-MY')].filter(Boolean).join('    ').slice(0, 110), 10); y -= 22;
  for (const l of lanes) for (const h of filled(l.id)) {
    const ps = photosOf(h.id).sort((a, b) => (LABELS.indexOf(a.label) + 1 || 9) - (LABELS.indexOf(b.label) + 1 || 9) || (sisi(a) > sisi(b)) - (sisi(a) < sisi(b)) || a.t - b.t);
    const nota = [h.bskip === 3 && !adaB(h) && 'Belakang tiada akses.', h.note].filter(Boolean).join(' '), head = (nota ? 40 : 28);
    for (let i = 0; i < ps.length; i += 2) {
      const need = RH + (i ? 0 : head); if (y - need < 34) { page(); if (i) { T(M, y - 12, `${laneName(l)}, ${houseName(h)} (sambungan)`.slice(0, 80), 10, 1); y -= 24; } }
      if (!i) { pg.s += `0.04 0.3 0.64 rg ${M} ${(y - 20).toFixed(1)} ${W - 2 * M} 20 re f\n`; T(M + 8, y - 14.5, `${laneName(l)}, ${/^\d/.test(houseName(h)) ? 'No. ' : ''}${houseName(h)}`.slice(0, 75), 11, 1, '1 1 1'); if (nota) T(M, y - 32, nota.replace(/\s+/g, ' ').slice(0, 115), 9); y -= head; }
      for (let j = 0; j < 2 && ps[i + j]; j++) {
        if (stop()) return null; const p = ps[i + j]; await p.saving; const b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca di ' + houseName(h));
        const bm = await createImageBitmap(b), c = drawTo(bm, bm.width, bm.height, 1, 0, 1000); bm.close();
        const jb = await toBlob(c, .75), n = id++, k = Math.min(CW / c.width, IH / c.height), w = c.width * k, hh = c.height * k, x = M + j * (CW + G);
        off[n] = pos; push(`${n} 0 obj\n<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jb.size}>>\nstream\n`); push(jb); push('\nendstream\nendobj\n');
        pg.x += `/I${n} ${n} 0 R `; pg.s += `0.94 0.95 0.97 rg ${x} ${(y - IH).toFixed(1)} ${CW} ${IH.toFixed(1)} re f\nq ${w.toFixed(1)} 0 0 ${hh.toFixed(1)} ${(x + (CW - w) / 2).toFixed(1)} ${(y - IH + (IH - hh) / 2).toFixed(1)} cm /I${n} Do Q\n`;
        T(x, y - IH - 11, p.label || `Gambar ${i + j + 1}`, 9, 1); T(x + 70, y - IH - 11, new Date(p.t).toLocaleString('ms-MY', { dateStyle: 'short', timeStyle: 'short' }).replace(/[\u202f\u00a0]/g, ' '), 8, 0, '.4 .45 .5'); tick();
      }
      y -= RH;
    }
    y -= 6;
  }
  flush();
  obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Kids[${pages.map(p => p + ' 0 R').join(' ')}]/Count ${pages.length}>>`);
  obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  const x = pos; push(`xref\n0 ${id}\n0000000000 65535 f \n` + Array.from({ length: id - 1 }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${id}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- sandaran ---------- */
async function makeBackup(lanes, tick, stop) {
  const z = new Zip(), li = new Set(lanes.map(l => l.id)), hs = S.houses.filter(h => li.has(h.lid)), hi = new Set(hs.map(h => h.id)), ps = S.photos.filter(p => !p.del && hi.has(p.hid)); await Promise.allSettled(ps.map(p => p.saving));
  const good = ps.filter(p => !p.failed);
  await z.add('data.json', JSON.stringify({ app: 'property-inspector', v: 1, at: Date.now(), proj: S.proj, lanes, houses: hs, photos: good.map(p => ({ ...bare(p), thumb: undefined })) }));
  for (const p of good) { if (stop()) return null; const b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca.'); await z.add(`foto/${p.id}.jpg`, b, p.t); await z.add(`kecil/${p.id}.jpg`, p.thumb, p.t); tick(); }
  return z.done();
}
async function readBackup(file) {
  const z = await unzip(file), j = z.get('data.json'); if (!j) throw new Error('Ini bukan fail sandaran Property Inspector.');
  const d = JSON.parse(await (await j.blob()).text()); if (d.app !== 'property-inspector' || !d.proj?.id) throw new Error('Ini bukan fail sandaran Property Inspector.');
  return { z, d };
}
// Item yang sudah ada dikekalkan, jadi memulihkan fail sama dua kali tidak menggandakan gambar.
async function restore({ z, d }, intoPid, tick) {
  const pid = intoPid || d.proj.id, have = {}, laneMap = {}; let added = 0, bad = 0;
  for (const s of ['lanes', 'houses', 'photos']) have[s] = new Map((await all(s)).map(x => [x.id, x]));
  if (!intoPid && !await get('projects', pid)) await put('projects', d.proj);
  const mine = [...have.lanes.values()].filter(l => l.pid === pid);
  for (const l of d.lanes) {
    if (have.lanes.has(l.id)) { laneMap[l.id] = l.id; continue; }
    const same = l.name && mine.find(m => m.name.toLowerCase() === l.name.toLowerCase());
    if (same) laneMap[l.id] = same.id; else { laneMap[l.id] = l.id; await put('lanes', { ...l, pid, order: l.order + (intoPid ? 1000 : 0) }); }
  }
  for (const h of d.houses) if (!have.houses.has(h.id)) await put('houses', { ...h, pid, lid: laneMap[h.lid], order: h.order + (laneMap[h.lid] !== h.lid ? 1e4 : 0) });
  for (const p of d.photos) {
    if (!have.photos.has(p.id)) try { const b = await z.get(`foto/${p.id}.jpg`).blob('image/jpeg'), t = await z.get(`kecil/${p.id}.jpg`).blob('image/jpeg'); await addPhoto({ ...p, pid: have.houses.get(p.hid)?.pid || pid, thumb: t }, b); added++; } catch (e) { if (/quota/i.test(e?.name + e?.message)) throw e; bad++; }
    tick();
  }
  return { pid, added, bad };
}
