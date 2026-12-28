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

/* ---------- ZIP ikut lorong ---------- */
const csv = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
// Sesetengah app fail di telefon RAM kecil tumbang bila membuka ZIP besar, jadi ZIP dipecahkan antara rumah.
// Setiap bahagian ialah ZIP lengkap yang boleh dibuka sendiri. Pulangan: senarai ZIP, atau null jika dibatalkan.
const PARTMAX = 100e6;
async function lightJpeg(b) {
  const bm = await createImageBitmap(b), c = drawTo(bm, bm.width, bm.height, 1, 0, 1600); bm.close();
  const out = await toBlob(c, .75); c.width = 0; return out;
}
async function makeZip(l, tick, stop, light) {
  const root = clean(S.proj.name), dir = clean(laneName(l)), used = new Set(), out = []; let z, rows;
  const open = async () => { z = new Zip(); rows = [['Lorong', 'Rumah', 'Nombor cadangan', ...LABELS, 'Belum label', 'Catatan'].map(csv).join(',')]; await z.dir(`${root}/`); await z.dir(`${root}/${dir}/`); };
  const shut = async () => { await z.add(`${root}/senarai rumah ${dir}${out.length ? ' ' + (out.length + 1) : ''}.csv`, '\ufeff' + rows.join('\r\n')); out.push(z.done()); };
  await open(); let has = false;
  for (const h of filled(l.id)) {
    const ps = photosOf(h.id), nm = clean(houseName(h)).replace(/ /g, '-'), cnt = {}, files = [];
    // Setiap rumah satu folder. Nombor yang berulang dapat folder berasingan supaya gambar tidak bercampur.
    const base = /^\d/.test(houseName(h)) ? 'No ' + clean(houseName(h)) : clean(houseName(h)); let sub = base; for (let i = 2; used.has(sub.toLowerCase()); i++) sub = `${base} - ${i}`; used.add(sub.toLowerCase());
    for (const p of ps) {
      if (stop()) return null;
      await p.saving; let b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca di ' + houseName(h));
      if (light) b = await lightJpeg(b);
      const k = `${nm}_${p.label || 'BelumLabel'}`, kk = k.toLowerCase(); cnt[kk] = (cnt[kk] || 0) + 1; files.push([`${k}_${cnt[kk]}.jpg`, b, p.t]);
    }
    if (has && z.off + files.reduce((a, f) => a + f[1].size, 0) > PARTMAX) { await shut(); await open(); }
    const at = `${root}/${dir}/${sub}/`; await z.dir(at); has = true;
    for (const [n, b, t] of files) { if (stop()) return null; await z.add(at + n, b, t); tick(); }
    rows.push([laneName(l), houseName(h), h.auto ? 'Ya' : '', ...LABELS.map(x => ps.filter(p => p.label === x).length), ps.filter(p => !p.label).length, h.note].map(csv).join(','));
  }
  await shut(); return out;
}

// Gambar terus tanpa ZIP, untuk telefon yang app failnya tidak dapat membuka ZIP.
async function directFiles(lanes, tick, stop) {
  const out = [], used = new Set(), dirs = new Set();
  const uniq = (set, n) => { let x = n; for (let i = 2; set.has(x.toLowerCase()); i++) x = `${n} - ${i}`; set.add(x.toLowerCase()); return x; };
  for (const l of lanes) { const dir = uniq(dirs, clean(laneName(l))), subs = new Set(); for (const h of filled(l.id)) { const sub = uniq(subs, (/^\d/.test(houseName(h)) ? 'No ' : '') + clean(houseName(h))), cnt = {}; for (const p of photosOf(h.id)) {
    if (stop()) return null;
    await p.saving; const b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca di ' + houseName(h));
    const base = `${clean(laneName(l))}_${clean(houseName(h))}_${p.label || 'BelumLabel'}`; let n = 1; while (used.has(`${base}_${n}`.toLowerCase())) n++; used.add(`${base}_${n}`.toLowerCase());
    out.push({ f: new File([b], `${base}_${n}.jpg`, { type: 'image/jpeg', lastModified: p.t }), h: `${laneName(l)}, ${houseName(h)}`, dir, sub, name: `${clean(houseName(h)).replace(/ /g, '-')}_${p.label || 'BelumLabel'}_${cnt[p.label] = (cnt[p.label] || 0) + 1}.jpg` }); tick();
  } } }
  return out;
}
// Tulis terus ke folder pilihan staff: Projek / Lorong / Rumah. Folder sedia ada tidak pernah ditulis ganti.
async function writeFolders(top, fs, tick, stop) {
  const want = clean(S.proj.name); let name = want;
  for (let i = 2; ; i++) { try { await top.getDirectoryHandle(name); } catch (e) { if (e.name === 'NotFoundError') break; if (e.name !== 'TypeMismatchError') throw e; } name = `${want} - ${i}`; }
  const root = await top.getDirectoryHandle(name, { create: true }); let n = 0;
  for (const x of fs) {
    if (stop()) return { n, name, cut: true };
    const d = await (await root.getDirectoryHandle(x.dir, { create: true })).getDirectoryHandle(x.sub, { create: true });
    const h = await d.getFileHandle(x.name, { create: true }), w = await h.createWritable(); await w.write(x.f); await w.close();
    if ((await h.getFile()).size !== x.f.size) throw new Error(`${x.sub}/${x.name} tidak lengkap`);
    tick(++n);
  }
  return { n, name };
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
    const ps = photosOf(h.id).sort((a, b) => (LABELS.indexOf(a.label) + 1 || 9) - (LABELS.indexOf(b.label) + 1 || 9) || a.t - b.t);
    const head = (h.note ? 40 : 28);
    for (let i = 0; i < ps.length; i += 2) {
      const need = RH + (i ? 0 : head); if (y - need < 34) { page(); if (i) { T(M, y - 12, `${laneName(l)}, ${houseName(h)} (sambungan)`.slice(0, 80), 10, 1); y -= 24; } }
      if (!i) { pg.s += `0.04 0.3 0.64 rg ${M} ${(y - 20).toFixed(1)} ${W - 2 * M} 20 re f\n`; T(M + 8, y - 14.5, `${laneName(l)}, ${/^\d/.test(houseName(h)) ? 'No. ' : ''}${houseName(h)}`.slice(0, 75), 11, 1, '1 1 1'); if (h.note) T(M, y - 32, h.note.replace(/\s+/g, ' ').slice(0, 115), 9); y -= head; }
      for (let j = 0; j < 2 && ps[i + j]; j++) {
        if (stop()) return null; const p = ps[i + j]; await p.saving; const b = await get('full', p.id); if (!b) throw new Error('Ada gambar yang tidak dapat dibaca di ' + houseName(h));
        const bm = await createImageBitmap(b), c = drawTo(bm, bm.width, bm.height, 1, 0, 1000); bm.close();
        const jb = await toBlob(c, .75), n = id++, k = Math.min(CW / c.width, IH / c.height), w = c.width * k, hh = c.height * k, x = M + j * (CW + G);
        off[n] = pos; push(`${n} 0 obj\n<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jb.size}>>\nstream\n`); push(jb); push('\nendstream\nendobj\n');
        pg.x += `/I${n} ${n} 0 R `; pg.s += `0.94 0.95 0.97 rg ${x} ${(y - IH).toFixed(1)} ${CW} ${IH.toFixed(1)} re f\nq ${w.toFixed(1)} 0 0 ${hh.toFixed(1)} ${(x + (CW - w) / 2).toFixed(1)} ${(y - IH + (IH - hh) / 2).toFixed(1)} cm /I${n} Do Q\n`;
        T(x, y - IH - 11, p.label || 'Belum label', 9, 1); T(x + 70, y - IH - 11, new Date(p.t).toLocaleString('ms-MY', { dateStyle: 'short', timeStyle: 'short' }).replace(/[\u202f\u00a0]/g, ' '), 8, 0, '.4 .45 .5'); tick();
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
