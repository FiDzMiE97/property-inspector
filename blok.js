// Pusing blok: depan Barisan 1, lorong belakang sekali jalan (kiri dan kanan), kemudian depan Barisan 2.
// Keadaan disimpan dalam projek.blok: a dan b ialah lorong, p langkah 0 hingga 2, kiri = Barisan 1 di tangan kiri semasa mula.
// Depan dan belakang dipadankan ikut turutan. Setiap rumah yang tertinggal kekal sebagai kotak kosong supaya gambar susulan masuk ke tempat yang betul.
const blok = () => { const b = S.proj?.blok; return b && lane(b.a) && lane(b.b) ? b : null; };
const inBlok = () => { const b = blok(); return b && (S.lid === b.a || S.lid === b.b) ? b : null; };
// Mod biasa: laluan belakang bagi satu barisan sahaja, disimpan ikut lorong dalam projek.bel.
const inSolo = () => { const b = S.proj?.bel?.[S.lid]; return b?.on && !S.free && !inBlok() ? b : null; };
const inLorong = () => { const b = inBlok(); return b ? b.p === 1 && !S.free ? b : null : (s => s?.p === 1 ? s : null)(inSolo()); };
// Mula dari belakang (dulu): bilangan rumah belum diketahui, jadi kedua-dua barisan dicatat dengan cara Barisan 2.
// ra ialah catatan Barisan 1 dengan medan yang sama (b, hb, dir, gap, bks, habisB), supaya fungsi yang sama boleh digunakan.
const cat = (b, k) => k === 'a' && b.dulu ? b.ra : b, catLid = (b, lid) => b.dulu && b.ra?.b === lid ? b.ra : b, sisiB = b => b.dulu ? (b.ra ? ['a', 'b'] : ['b']) : ['b'];
const depanSesi = () => { const b = inBlok() || inSolo(); return b && b.p === 2 && !S.free ? catLid(b, S.lid) : null; }; // depan yang dipadankan dengan belakang yang sudah ada
const simpanP = () => put('projects', S.proj), saveBlok = b => { S.proj.blok = b; return simpanP(); };
// Semasa melukis skrin, gambar dikira sekali sahaja (idx) dan bukan diimbas semula bagi setiap rumah.
let idx = null;
const kira = h => (idx || kiraRumah()).get(h.id), has = (h, m) => !!kira(h)?.[m], live = h => !!kira(h);
const walkA = b => { if (b.dulu && b.p === 1) return []; const k = idx || kiraRumah(), hs = housesOf(b.a); while (hs.length && !k.has(hs.at(-1).id)) hs.pop(); return hs; }; // rumah kosong di hujung tidak dikira
// Laluan belakang: dir -1 mula dari rumah hujung, 1 mula dari Rumah 1. i ialah rumah semasa Barisan 1, hb rumah semasa Barisan 2.
const diproses = h => has(h, 'B') || !!h.bskip;
const curA = b => walkA(b)[b.i] || null;
const rumahKini = (b, k) => k === 'a' && !b.dulu ? curA(b) : house(cat(b, k)?.hb) || null, ambilRumah = (b, k) => k === 'a' && !b.dulu ? curA(b) : takeB(cat(b, k)), aktif = (b, k) => k === 'a' && !b.dulu ? !!curA(b) : !!cat(b, k) && duaB(cat(b, k));
const lepasA = b => { const n = walkA(b)[b.i + b.dir]; return n && !diproses(n) ? n : null; };
const duaB = b => !!b.b && !b.habisB; // Barisan 2 wujud dan belum habis
const segB = b => { const t = b.dir < 0 ? 'h' : 's'; return housesOf(b.b).filter(h => (h.seg || 'h') === t); };
const keB = b => segB(b).filter(h => h.id !== b.hb).length + 1;
function sisip(lid, ref, selepas, seg) {
  const hs = housesOf(lid), i = ref ? hs.indexOf(ref) : -1, lo = !ref ? null : selepas ? ref : hs[i - 1], hi = !ref ? null : selepas ? hs[i + 1] : ref;
  const h = { id: uid(), pid: S.proj.id, lid, no: '', auto: false, note: '', seg, order: lo && hi ? (lo.order + hi.order) / 2 : lo ? lo.order + 1 : hi ? hi.order - 1 : 1 };
  S.houses.push(h); put('houses', h).catch(fail); return h;
}
// Dari hujung, setiap rumah baru Barisan 2 diletak sebelum yang tadi. Dari Rumah 1, selepasnya. Hasilnya turutan sama dengan depan.
function takeB(b) {
  const c = house(b.hb); if (c) return c; const hs = housesOf(b.b), g = segB(b), h = b.dir < 0 ? (g.length ? sisip(b.b, g[0], false, 'h') : sisip(b.b, hs.at(-1), true, 'h')) : (g.length ? sisip(b.b, g.at(-1), true, 's') : sisip(b.b, hs[0], false, 's'));
  b.hb = h.id; simpanP().catch(fail); return h;
}
// Buang rumah kosong. Gambar yang ada dalam Tong sampah dipindah ke rumah jiran supaya masih boleh dipulihkan.
async function buangKosong(hs, ke) {
  if (!hs.length || !ke) return; const ids = hs.map(h => h.id), ps = S.photos.filter(p => ids.includes(p.hid)); ps.forEach(p => p.hid = ke.id); await putPhotos(ps); await removeHouses(ids);
}
const hujung = async lid => { const hs = housesOf(lid), k = []; while (hs.length && !live(hs.at(-1))) k.push(hs.pop()); await buangKosong(k, hs.at(-1)); };

// Keadaan penuh laluan belakang disimpan sebelum setiap tindakan supaya Undo mengembalikan semuanya.
const rumahBel = b => [...housesOf(b.a), ...(b.b ? housesOf(b.b) : [])];
const potret = b => ({ j: JSON.stringify(b), hs: rumahBel(b).map(h => [h, h.bskip, h.bukti]) });
const simpanB = async hs => { if (hs.length) await tx(['houses'], t => hs.forEach(h => t.objectStore('houses').put(h))); await simpanP(); };
async function pulih(b, pt) {
  const lama = new Set(pt.hs.map(x => x[0]));
  for (const k of Object.keys(b)) delete b[k]; Object.assign(b, JSON.parse(pt.j));
  for (const [h, s, k] of pt.hs) { if (s) h.bskip = s; else delete h.bskip; if (k) h.bukti = k; else delete h.bukti; }
  for (const h of rumahBel(b).filter(h => !lama.has(h) && !live(h))) { const ke = housesOf(h.lid).find(x => x !== h); if (ke) await buangKosong([h], ke); else catLid(b, h.lid).hb = h.id; }
  S.isi = S.bukti = null; await simpanB(pt.hs.map(x => x[0]).filter(h => S.houses.includes(h)));
}
const tanda = (h, n) => { if (h && !has(h, 'B') && !h.bskip) h.bskip = n; };
const siapDua = b => ['a', 'b'].every(k => { const h = rumahKini(b, k); return !aktif(b, k) || (h && diproses(h)); });
function maju1(b, n) { cerahSifar(); // kedua-dua sisi gerak serentak; sisi tanpa gambar kekal sebagai kotak kosong
  const hs = ['a', 'b'].filter(k => aktif(b, k)).map(k => ambilRumah(b, k)); hs.forEach(h => tanda(h, n));
  b.i = lepasA(b) ? b.i + b.dir : -1; b.hb = null; if (b.ra) b.ra.hb = null; return hs;
}
// Gambar diambil terus, atau melalui kamera telefon jika kamera langsung gagal.
const ambilT = {}; let natCb = null;
function ambil(k, cb) {
  if (performance.now() - (ambilT[k] || -1e4) < 700) return; if (pending >= 5) return toast('Tunggu sekejap, gambar sedang disimpan');
  if (!$('#cerr').hidden) { natCb = cb; return $('#fNat').click(); }
  const c = grab(); if (!c) return toast('Kamera belum sedia'); ambilT[k] = performance.now();
  navigator.vibrate?.(25); const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); return cb(c);
}
async function blokNative(file) { const cb = natCb; natCb = null; if (!file || !cb) return; try { await cb(await fileCanvas(file)); } catch (e) { fail(e, 'Gambar tidak dapat dibaca'); } }
const rakam = (src, hid, m) => keep(src, hid, lastT = Math.max(Date.now(), lastT + 1), m);

function blokSnap(k) {
  const b = inLorong(); if (!b) return;
  if (k === 'a' && !b.dulu) { const A = curA(b); if (!A) return toast(b.solo ? 'Semua rumah sudah dilalui. Tekan Siap.' : 'Barisan 1 sudah habis. Teruskan sebelah lagi, atau tekan Depan B2.'); if (has(A, 'B') && !lepasA(b)) return toast('Ini rumah terakhir Barisan 1. Snap sebelah lagi, atau tekan Next.'); }
  else if (cat(b, k).habisB) cat(b, k).habisB = false;
  return ambil(k, src => blokTake(b, k, src));
}
async function blokTake(b, k, src) {
  const pt = potret(b), ubah = []; let miss = null; const c = ambilRumah(b, k), o = k === 'a' ? 'b' : 'a';
  if (has(c, 'B')) { // sisi ini sudah ada gambar, jadi staff sudah di rumah sebelah dan sisi lagi satu tertinggal
    miss = aktif(b, o) ? ambilRumah(b, o) : null; if (miss && diproses(miss)) miss = null; ubah.push(...maju1(b, 1));
  }
  const h = ambilRumah(b, k); delete h.bskip; ubah.push(h); const p = rakam(src, h.id, 'B');
  undoable('Gambar belakang dibuang', async () => { await trash([p]); await pulih(b, pt); });
  if (siapDua(b)) ubah.push(...maju1(b, 1));
  drawCam(); await simpanB([...new Set(ubah)]);
  if (miss) await tertinggal(b, miss, o);
  if (b.solo && !b.dulu && b.i < 0) await soloStep(2);
}
const pihak = (b, k) => (k === 'a') === (b.kiri === (b.arah || b.dir) < 0) ? 'kiri' : 'kanan';
function namaB(b, h) {
  if (h.lid === b.a && !(b.dulu && b.p === 1)) return houseName(h); if (b.p !== 1 || h.seg === 's') return 'Rumah ' + (housesOf(h.lid).indexOf(h) + 1);
  const g = housesOf(h.lid).filter(x => (x.seg || 'h') === 'h'); return 'rumah ke-' + (g.length - g.indexOf(h));
}
// Soalan wajib dijawab: diletak di atas, jauh dari butang Snap, dan dikunci sekejap supaya jari yang masih menekan tidak terjawab.
async function wajib(html) {
  for (;;) {
    const w = sheet(html); dlg.dataset.busy = 1; dlg.classList.add('atas'); dlg.querySelectorAll('.btn').forEach(x => x.disabled = true); setTimeout(() => dlg.querySelectorAll('.btn').forEach(x => x.disabled = false), 500);
    const v = await w; dlg.classList.remove('atas'); if (v) return v; if (screenName !== 'cam' || $('#other')) return '';
  }
}
const gbr = p => p ? `<img data-p="${p.id}" src="${thumbURL(p) || KOSONG}" alt="">` : '';
async function tertinggal(b, h, k) {
  const nm = namaB(b, h), depan = photosOf(h.id).find(p => sisi(p) === 'A'), c = k === 'b' || b.dulu ? cat(b, k) : null, g = c ? segB(c) : [], sbl = c && g[g.indexOf(h) - c.dir], tadi = sbl && photosOf(sbl.id).at(-1);
  const v = await wajib(`<h2>Sebelah ${pihak(b, k)}, ${esc(nm)} tertinggal</h2>${depan || tadi ? `<div class="dua satu"><figure>${gbr(depan || tadi)}<figcaption>${depan ? 'Depan rumah ini' : 'Rumah sebelum yang tertinggal'}</figcaption></figure></div>` : ''}<button class="btn wide hotb" data-v="isi">Snap sekarang</button><button class="btn wide" data-v="tak">Tak dapat snap</button>${c ? '<button class="btn wide" data-v="habis">Barisan ini dah habis</button>' : ''}`);
  if (v === 'isi') { S.isi = { hid: h.id, m: 'B', nama: `${pihak(b, k)}<br>${esc(nm)}` }; return drawCam(); }
  if (v === 'tak') { h.bskip = 2; return simpanB([h]); }
  if (v === 'habis') { c.habisB = true; const x = [h, house(c.hb)].filter(q => q && !live(q)); c.hb = null; const ke = housesOf(c.b).find(q => !x.includes(q)); if (ke) await buangKosong(x, ke); else await removeHouses(x.map(q => q.id)); if (siapDua(b)) maju1(b, 1); await simpanP(); drawCam(); toast('Barisan ini ditanda habis. Tekan butang snapnya jika masih ada.'); }
}
let lorongT = 0;
async function blokNext() {
  const b = inLorong(); if (!b || performance.now() - lorongT < 400) return; lorongT = performance.now();
  if (!b.dulu && !curA(b) && !live({ id: b.hb })) return b.solo ? soloStep(2) : toast('Barisan 1 sudah habis. Jika Barisan 2 juga habis, tekan Depan B2.');
  const pt = potret(b), hs = maju1(b, 2); undoable('Kembali ke rumah tadi', () => pulih(b, pt)); navigator.vibrate?.(15); drawCam(); await simpanB(hs);
  if (b.solo && !b.dulu && b.i < 0) await soloStep(2);
}

/* ---------- mengisi kotak kosong ---------- */
function isiSnap() {
  const q = S.isi; if (!q || !house(q.hid)) return;
  return ambil('isi', async src => {
    const h = house(q.hid), was = h.bskip; if (q.m === 'B') delete h.bskip; const p = rakam(src, h.id, q.m); S.isi = null;
    undoable('Gambar dibuang ke tong sampah', async () => { await trash([p]); if (was) h.bskip = was; await put('houses', h); }); drawCam(); toast('Masuk ke ' + houseName(h)); await put('houses', h); await q.lepas?.();
  });
}
const mulaIsi = (h, m, nama, lepas) => { S.isi = { hid: h.id, m, nama: esc(nama), lepas }; drawCam(); };

/* ---------- masuk, tersekat dan bukti ---------- */
async function pilihMasuk(b) {
  const w = walkA(b), v = await sheet(`<h2>Awak masuk belakang dari mana?</h2><button class="btn wide pri" data-v="h">Rumah hujung (${esc(houseName(w.at(-1)))})</button><button class="btn wide" data-v="s">${esc(houseName(w[0]))}</button><button class="btn wide" data-v="x">Tak boleh masuk</button><button class="btn wide plain" data-v="">Batal</button>`);
  if (!v) return false; Object.assign(b, { mula: true, dir: v === 's' ? 1 : -1, i: v === 's' ? 0 : w.length - 1, hb: null, tries: 0, bks: [] }); S.bukti = v === 'x' ? 'semua' : null; return true;
}
const blokSekat = () => { if (inLorong()) { S.bukti = 'sekat'; drawCam(); } };
function buktiSnap() {
  const b = inLorong(), mod = S.bukti; if (!b || !mod) return;
  return ambil('bukti', async src => {
    const pt = potret(b), w = walkA(b), p = rakam(src, (b.dulu ? takeB(b) : curA(b) || w.find(h => !diproses(h)) || w[0]).id, 'X'); b.bks = [...(b.bks || []), p.id]; S.bukti = null;
    undoable('Gambar bukti dibuang', async () => { await trash([p]); await pulih(b, pt); }); drawCam(); await simpanP();
    if (b.dulu) {
      const v = mod === 'sekat' && !b.tries ? await wajib(`<h2>Cuba masuk dari sebelah lagi?</h2><button class="btn wide pri" data-v="ya">Ya, dari sebelah lagi</button><button class="btn wide" data-v="tak">Tak, habis di sini</button>`) : 'tak'; if (!v) return;
      if (v === 'ya') { await buangSemasa(b); b.tries = 1; b.arah = -b.arah; for (const k of sisiB(b)) cat(b, k).dir *= -1; await simpanP(); if (!house(S.hid)) S.hid = takeB(b).id; drawCam(); return toast('Mula dari sebelah lagi. Kiri dan kanan sudah ditukar.'); }
      const hs = []; for (const k of sisiB(b)) { const c = cat(b, k); c.gap = true; c.bks = b.bks; const h = house(c.hb); if (h && !live(h) && housesOf(c.b).length === 1) { h.bskip = 3; h.bukti = [...b.bks]; c.hb = null; hs.push(h); } } // rumah pertama kekal supaya gambar bukti ada tempat
      await buangSemasa(b); await simpanB(hs); drawCam(); return duluStep(b, 1);
    }
    if (mod === 'sekat' && !b.tries) {
      const j = b.dir < 0 ? w[0] : w.at(-1), v = await wajib(`<h2>Cuba masuk dari sebelah lagi?</h2><button class="btn wide pri" data-v="ya">Ya, dari ${esc(houseName(j))}</button><button class="btn wide" data-v="tak">Tak, habis di sini</button>`);
      if (v === 'ya') { await buangSemasa(b); b.tries = 1; b.dir = -b.dir; b.i = w.indexOf(j); if (diproses(j)) b.i = -1; await simpanP(); drawCam(); return toast(`Mula dari ${houseName(j)}. Kiri dan kanan sudah ditukar.`); }
      if (!v) return;
    }
    await buangSemasa(b); const hs = w.filter(h => !diproses(h)); hs.forEach(h => { h.bskip = 3; h.bukti = [...b.bks]; }); b.i = -1; b.gap = true; await simpanB(hs); drawCam();
    if (b.solo) await soloStep(2); else await blokStep(2);
  });
}
const buangSemasa = async b => { if (b.ra) await buangSemasa(b.ra); const h = house(b.hb); b.hb = null; if (h && !live(h)) { const ke = housesOf(h.lid).find(x => x !== h); if (ke) await buangKosong([h], ke); else await removeHouses([h.id]); } };

/* ---------- semakan di hujung lorong ---------- */
const perluB = h => !has(h, 'B') && h.bskip !== 2 && h.bskip !== 3;
const tinggalB = b => [...walkA(b).filter(perluB), ...sisiB(b).flatMap(k => { const c = cat(b, k); return c.b ? housesOf(c.b).filter(h => h.id !== c.hb && perluB(h)) : []; })];
const senarai = (xs, b) => xs.slice(0, 5).map((x, i) => `<button class="btn wide hotb" data-v="i${i}">Snap ${x.m === 'A' ? 'depan' : 'belakang'} ${esc(namaB(b, x.h))}${b.solo ? '' : ', ' + esc(laneName(lane(x.h.lid)))}</button>`).join('') + (xs.length > 5 ? `<p class="hint">Dan ${xs.length - 5} lagi.</p>` : '');
// Pulangan true jika staff mahu keluar dari lorong belakang.
async function belakangSiap(b, lagi) {
  const xs = tinggalB(b).map(h => ({ h, m: 'B' })), kosong = b.b && !b.dulu && !b.gap && !b.habisB && !housesOf(b.b).some(live); if (!xs.length && !kosong) return true;
  const v = await sheet(`<h2>${xs.length ? xs.length + ' rumah belum ada gambar belakang' : 'Barisan 2 belum ada gambar belakang'}</h2>${senarai(xs, b)}${xs.length && !b.dulu ? '<button class="btn wide" data-v="pad">Tertinggal di tempat lain? Bandingkan</button>' : ''}<button class="btn wide" data-v="ya">Keluar tanpa lengkap</button><button class="btn wide plain" data-v="">Sambung di belakang</button>`);
  if (v === 'ya') { xs.forEach(x => tanda(x.h, 1)); await simpanB(xs.map(x => x.h)); return true; }
  if (v === 'pad') await padan(b, b.a, lagi); else if (v) { const x = xs[+v.slice(1)]; mulaIsi(x.h, 'B', namaB(b, x.h), lagi); }
  return false;
}
// Depan dan belakang sebelah-menyebelah. Tekan gambar di tempat yang sebenarnya tertinggal, dan kotak kosong terdekat dipindah ke situ.
async function padan(b, lid, lagi) {
  for (let y = 0; ;) {
    const hs = housesOf(lid).filter(h => live(h) || h.bskip), sel = (h, m, i) => { const p = photosOf(h.id).find(p => sisi(p) === m); return `<button class="pc${p ? '' : ' nil'}" data-v="${m}${i}">${p ? gbr(p) : m === 'B' && h.bskip === 3 ? 'Tiada akses' : m === 'B' && h.bskip === 2 ? 'Tak dapat' : 'Kosong'}</button>`; };
    const w = sheet(`<h2>${esc(laneName(lane(lid)))}</h2><p class="hint">Tekan gambar di tempat yang sebenarnya tertinggal. Yang lain bergerak sendiri. Tekan kotak kosong untuk snap.</p><div class="padan"><b></b><b>Depan</b><b>Belakang</b>${hs.map((h, i) => `<span>${esc(h.no || i + 1)}</span>${sel(h, 'A', i)}${sel(h, 'B', i)}`).join('')}</div><button class="btn wide pri" data-v="ok">Selesai</button>`);
    dlg.scrollTop = y; const v = await w; y = dlg.scrollTop; if (!v || v === 'ok') return lagi?.();
    const m = v[0], i = +v.slice(1), h = hs[i]; if (!has(h, m)) return mulaIsi(h, m, namaB(b, h), () => padan(b, lid, lagi));
    const e = hs.map((x, j) => j).filter(j => !has(hs[j], m) && !(m === 'B' && hs[j].bskip > 1)).sort((p, q) => Math.abs(p - i) - Math.abs(q - i))[0];
    if (e == null) { toast('Tiada kotak kosong di sebelah ini untuk dipindah'); continue; }
    const g = Math.sign(i - e), ps = []; for (let j = e; j !== i; j += g) for (const p of S.photos.filter(p => !p.del && p.m !== 'X' && p.hid === hs[j + g].id && sisi(p) === m)) ps.push([p, hs[j].id]);
    const was = ps.map(([p]) => [p, p.hid]), f = hs.map(x => [x, x.bskip]), pasang = async l => { l.forEach(([p, id]) => p.hid = id); await putPhotos(l.map(x => x[0])); await touch(lid); };
    await pasang(ps); if (m === 'B') { hs.forEach(x => { if (x.bskip === 1) delete x.bskip; }); h.bskip = 1; await simpanB(hs); }
    undoable('Padanan dikembalikan', async () => { f.forEach(([x, s]) => { if (s) x.bskip = s; else delete x.bskip; }); await pasang(was); await simpanB(hs); });
  }
}

/* ---------- mod biasa ---------- */
async function soloMula() {
  if (!housesOf(S.lid).some(live)) return soloDulu();
  const all = S.proj.bel ||= {}, b = all[S.lid] || { a: S.lid, solo: true, kiri: true, p: 1 }, w = walkA(b); if (!w.length) return toast('Snap depan dahulu, kemudian tekan Belakang');
  S.free = false; masaSifar();
  if (!b.mula || b.siap) { if (w.every(h => !perluB(h))) { await padan(b, b.a); return drawCam(); } if (!await pilihMasuk(b)) return; b.siap = false; b.gap = false; if (S.bukti !== 'semua' && diproses(w[b.i])) { const n = b.dir < 0 ? w.findLastIndex(perluB) : w.findIndex(perluB); b.i = n; } }
  await hujung(S.lid); undoStack = []; b.on = true; all[S.lid] = b; await simpanP(); drawCam();
}
async function soloStep(t) {
  const b = inSolo(); if (b?.dulu) return duluStep(b, t); if (!b || t === 1) return; S.isi = S.bukti = null;
  if (t === 2) { if (!await belakangSiap(b, () => soloStep(2))) { if (!S.isi) drawCam(); return; } b.siap = true; const n = walkA(b), k = n.filter(h => h.bskip === 3 && !has(h, 'B')).length; toast(`Belakang siap, ${n.filter(h => has(h, 'B')).length} rumah ada gambar${k ? `, ${k} tiada akses` : ''}`); }
  b.on = false; await simpanP(); S.hid = walkA(b).at(-1)?.id || S.hid; S.sel = null; drawCam();
}

/* ---------- depan Barisan 2 ---------- */
// dF 1 mula dari Rumah 1, -1 dari hujung. gap: bahagian tengah tiada akses, jadi jumlah rumah hanya diketahui selepas depan siap.
const urut = b => b.dF < 0 ? housesOf(b.b).reverse() : housesOf(b.b);
const kedua = (b, h) => !!b.gap && !b.rapat && h.seg === (b.dF < 0 ? 's' : 'h') && !has(h, 'A');
const berikutB = b => { const t = urut(b), n = t[t.findIndex(h => h.id === S.hid) + 1]; return n && !kedua(b, n) ? n : null; };
function rumahDepan(b, ref, selepas) { const h = sisip(b.b, ref, selepas, 'm'); if (b.gap) { h.bskip = 3; h.bukti = [...(b.bks || [])]; put('houses', h).catch(fail); } S.hid = h.id; return h; }
function majuDepan(b) { const n = berikutB(b); if (n) { S.hid = n.id; return null; } return rumahDepan(b, house(S.hid), !(b.dF < 0)); }
async function kemasDepan(b) {
  const t = urut(b).filter(h => !kedua(b, h)), k = []; while (t.length > 1 && t.at(-1).seg === 'm' && !live(t.at(-1))) k.push(t.pop()); await buangKosong(k, t.at(-1));
  if (b.gap && !b.rapat) { // gambar depan terakhir ialah rumah yang belakangnya disnap dari sebelah lagi
    const u = urut(b), q = u.filter(h => kedua(b, h)), m = u.filter(h => h.seg === 'm' && has(h, 'A'));
    if (q.length && m.length >= q.length) { const g = m.slice(-q.length), ps = []; g.forEach((h, i) => S.photos.filter(p => p.hid === h.id).forEach(p => { p.hid = q[i].id; ps.push(p); })); await putPhotos(ps); await removeHouses(g.map(h => h.id)); b.rapat = true; }
    else if (!q.length) b.rapat = true; await simpanP();
  }
  if (!house(S.hid)) S.hid = housesOf(b.b).at(-1)?.id;
}

// Kotak kosong di penghujung lorong yang bukan rumah sebenar dibuang.
async function kemasSeg(b) {
  await buangSemasa(b); const g = segB(b), k = [], x = () => b.dir < 0 ? g[0] : g.at(-1); while (g.length && !live(x()) && !(x().bskip > 1)) k.push(b.dir < 0 ? g.shift() : g.pop());
  const ke = housesOf(b.b).find(h => !k.includes(h)); if (ke) await buangKosong(k, ke);
}

/* ---------- mula dari belakang ---------- */
async function soloDulu() {
  const lid = S.lid, hs = housesOf(lid); if (!await ask('Mula dari belakang?', 'Satu snap, app terus ke rumah sebelah. Bila habis, tekan Depan dan gambar depan dipadankan sendiri.', 'Mula')) return;
  const b = { b: lid, solo: true, dulu: true, on: true, p: 1, kiri: false, dir: -1, arah: -1, i: -1, bks: [], hb: null }; S.free = false; masaSifar(); undoStack = [];
  if (hs[0]) { hs[0].seg = 'h'; delete hs[0].skip; b.hb = hs[0].id; await buangKosong(hs.slice(1), hs[0]); await put('houses', hs[0]); }
  (S.proj.bel ||= {})[lid] = b; if (!b.hb) takeB(b); S.hid = b.hb; await simpanP(); drawCam();
}
// Rumah 1 ialah rumah pertama yang disnap di depan. Jika depan bermula dari hujung yang lain, turutan barisan diterbalikkan sekali.
async function balikBarisan(c) { const hs = housesOf(c.b); hs.forEach(h => { h.order = -h.order; if (h.seg !== 'm') h.seg = (h.seg || 'h') === 'h' ? 's' : 'h'; }); c.dir = -c.dir; await simpanB(hs); }
async function mulaDepan(b, c, kedua2) {
  const hs = housesOf(c.b).filter(live);
  if (hs.length && !c.dF) {
    const satu = c.gap && new Set(housesOf(c.b).map(h => h.seg)).size === 1, kos = c.dir < 0 ? hs[0] : hs.at(-1), op = (h, v, t) => `<button class="pilih${(v === 'z') === kedua2 ? ' on' : ''}" data-v="${v}">${satu && h === kos ? '<em>Tiada akses</em>' : gbr(photosOf(h.id)[0])}<b>${t}</b></button>`;
    const biasa = !b.tries && !c.gap, v = await sheet(`<h2>Depan${b.solo ? '' : ' ' + esc(laneName(lane(c.b)))}, mula dari mana?</h2><p class="hint">Pilih rumah yang gambar belakangnya di bawah ini.</p><div class="dua">${op(hs[0], 'a', biasa ? 'Belakang terakhir tadi' : satu && kos === hs[0] ? 'Hujung sebelah lagi' : 'Hujung ini')}${op(hs.at(-1), 'z', biasa ? 'Belakang pertama' : satu && kos !== hs[0] ? 'Hujung sebelah lagi' : 'Hujung ini')}</div>`);
    if (!v) return false; if (v === 'z' && housesOf(c.b).length > 1) await balikBarisan(c);
  }
  c.dF = 1; b.p = 2; S.lid = c.b; const u = urut(c).filter(h => !kedua(c, h)), h = u.find(h => !has(h, 'A')) || u.at(-1);
  if (h) S.hid = h.id; else rumahDepan(c, urut(c)[0], false); undoStack = []; S.sel = null; await simpanP(); drawCam(); return true;
}
async function duluStep(b, t) {
  S.free = false; S.isi = S.bukti = null; masaSifar(); const n = b.solo ? 1 : 2, kini = b.p === 1 ? 0 : b.solo ? 1 : b.ke;
  if (t === 0) { if (b.p === 1) return drawCam(); b.p = 1; if (!b.solo) S.lid = b.a; if (!housesOf(S.lid).includes(house(S.hid))) S.hid = housesOf(S.lid)[0]?.id || S.hid; await simpanP(); return drawCam(); }
  if (t > kini + 1) return toast('Siapkan langkah sebelum ini dahulu');
  if (b.p === 1) {
    if (!b.gap && !sisiB(b).some(k => housesOf(cat(b, k).b).some(live))) return toast('Belum ada gambar belakang');
    if (!await belakangSiap(b, () => duluStep(b, t))) return S.isi ? undefined : drawCam();
    for (const k of sisiB(b)) await kemasSeg(cat(b, k)); await simpanP();
  }
  if (t <= n) {
    if (!b.solo && !b.dk) { const o = pihak(b, 'a') === 'kiri' ? ['a', 'b'] : ['b', 'a'], v = await sheet(`<h2>Depan mana dulu?</h2>${o.map((k, i) => `<button class="btn wide" data-v="${k}">${i ? 'Kanan' : 'Kiri'}, ${esc(laneName(lane(b[k])))}</button>`).join('')}<p class="hint">Kiri dan kanan ikut arah berjalan di lorong belakang tadi.</p>`); if (!v) return drawCam(); b.dk = v; }
    if (b.p === 2 && !b.solo && t !== b.ke) await kemasDepan(catLid(b, S.lid));
    const k = b.solo ? 'b' : t === 1 ? b.dk : b.dk === 'a' ? 'b' : 'a', was = b.ke; b.ke = t; if (!await mulaDepan(b, cat(b, k), t === 2)) { b.ke = was; drawCam(); } return;
  }
  return b.solo ? duluSiap(b) : blokEnd();
}
async function duluSiap(b) {
  S.isi = null; await kemasDepan(b); const hs = housesOf(b.b).filter(h => live(h) || h.bskip), xs = [...hs.filter(h => !has(h, 'A')).map(h => ({ h, m: 'A' })), ...hs.filter(perluB).map(h => ({ h, m: 'B' }))];
  if (xs.length) {
    const v = await sheet(`<h2>${xs.length} gambar belum ada</h2>${senarai(xs, b)}<button class="btn wide" data-v="pad">Tertinggal di tempat lain? Bandingkan</button><button class="btn wide" data-v="ya">Siap tanpa lengkap</button><button class="btn wide plain" data-v="">Sambung snap</button>`);
    if (v === 'pad') return padan(b, b.b, () => duluSiap(b)); if (v?.[0] === 'i') { const x = xs[+v.slice(1)]; return mulaIsi(x.h, x.m, namaB(b, x.h), () => duluSiap(b)); } if (v !== 'ya') return drawCam();
  }
  const kosong = xs.filter(x => x.m === 'B').map(x => x.h); kosong.forEach(h => tanda(h, 1)); delete S.proj.bel[b.b]; await simpanB(kosong); drawCam(); toast(`Siap, ${n2(hs.length, 'rumah')} sudah dipadankan`);
}

/* ---------- langkah ---------- */
async function blokStep(t) {
  const b = blok(); if (!b) return; if (b.dulu) return duluStep(b, t); S.free = false; S.isi = S.bukti = null; masaSifar();
  if (t === 3) return blokEnd();
  if (t > b.p + 1) return toast('Siapkan langkah sebelum ini dahulu');
  if (t === 1 && b.p === 0) { if (!walkA(b).length) return toast('Barisan 1 belum ada gambar depan'); if (!b.mula && !await pilihMasuk(b)) return; await hujung(b.a); undoStack = []; }
  if (t === 2 && b.p === 1) {
    if (!await belakangSiap(b, () => blokStep(2))) return S.isi ? undefined : drawCam();
    await kemasSeg(b); undoStack = [];
    if (!b.dF) { b.dF = 1; if (b.dir > 0 || b.tries || b.gap) { const v = await wajib(`<h2>Depan ${esc(laneName(lane(b.b)))}, mula dari mana?</h2><button class="btn wide pri" data-v="s">Rumah 1</button><button class="btn wide" data-v="h">Rumah hujung</button><p class="hint">Rumah 1 ialah rumah di belakang ${esc(houseName(walkA(b)[0]))}, ${esc(laneName(lane(b.a)))}.</p>`); if (v === 'h') b.dF = -1; } }
  }
  b.p = t; await saveBlok(b);
  if (t === 2) { S.lid = b.b; const u = urut(b).filter(h => !kedua(b, h)), h = u.find(h => !has(h, 'A')) || u.at(-1); if (h) S.hid = h.id; else rumahDepan(b, urut(b)[0], b.dF < 0); }
  else { S.lid = b.a; S.hid = (walkA(b).at(-1) || housesOf(b.a).at(-1) || await newHouse(b.a)).id; }
  S.sel = null; drawCam();
}
function blokCount(b) {
  return [b.a, b.b].map(id => { const hs = housesOf(id).filter(h => live(h) || h.bskip); return { l: lane(id), n: hs.length, d: hs.filter(h => !has(h, 'A')), k: hs.filter(perluB), x: hs.filter(h => h.bskip === 3 && !has(h, 'B')).length }; });
}
async function blokEnd() {
  const b = blok(); S.isi = null; if (b.p === 2) for (const k of sisiB(b)) if (cat(b, k).dF) await kemasDepan(cat(b, k)); const c = blokCount(b), xs = c.flatMap(x => [...x.d.map(h => ({ h, m: 'A' })), ...x.k.map(h => ({ h, m: 'B' }))]), bad = xs.length || b.p < 2;
  const v = await sheet(`<h2>${bad ? 'Blok belum lengkap' : 'Blok lengkap'}</h2>${b.dulu ? '' : blokMap()}${c.map((x, i) => `<p class="bsum"><b>Barisan ${i + 1}, ${esc(laneName(x.l))}</b><span>${n2(x.n, 'rumah')}${x.d.length ? `, ${x.d.length} tiada depan` : ''}${x.k.length ? `, ${x.k.length} tiada belakang` : ''}${x.x ? `, ${x.x} tiada akses` : ''}</span></p>`).join('')}
  ${b.p === 2 ? senarai(xs, b) + (xs.length ? c.map((x, i) => x.d.length || x.k.length ? `<button class="btn wide" data-v="p${i}">Bandingkan Barisan ${i + 1}</button>` : '').join('') : '') : ''}
  <button class="btn wide ${bad ? '' : 'pri'}" data-v="next">Blok seterusnya</button><button class="btn wide" data-v="end">Tamat, kembali ke cara biasa</button><button class="btn wide plain" data-v="">Sambung blok ini</button>`);
  if (v === 'next') return blokStart(b.dulu ? b.kiri : !b.kiri, b.dulu);
  if (v === 'end') { await saveBlok(null); if (screenName === 'cam') { S.free = false; drawCam(); } else draw(); return toast('Pusing blok ditamatkan. Semua gambar kekal.'); }
  if (v?.[0] === 'i') { const x = xs[+v.slice(1)]; return mulaIsi(x.h, x.m, namaB(b, x.h), blokEnd); }
  if (v?.[0] === 'p') return padan(b, v === 'p0' ? b.a : b.b, blokEnd);
  if (screenName === 'cam') drawCam();
}
async function blokStart(kiri = true, dulu = false) {
  const old = blok(), busy = l => lanePhotos(l.id).length, free = S.lanes.filter(l => !busy(l) && l.name), cur = lane(S.lid);
  const first = !old && cur && screenName === 'cam' && !lanePhotos(cur.id).some(p => sisi(p) === 'B') ? cur : null;
  let v1 = first ? first.name : free[0]?.name || '', v2 = free.find(l => l.name !== v1)?.name || '', side = kiri;
  for (;;) {
    const pr = sheet(`<form><h2>${old ? 'Blok seterusnya' : 'Pusing blok'}</h2><p>Untuk dua barisan yang belakangnya bertemu. Lorong belakang dilalui sekali sahaja.</p>${blokArt(side)}<p class="cap">Mula dari</p><div class="seg two mula"><button type="button" data-k="d">Depan</button><button type="button" data-k="b">Belakang</button></div>
    <label>Barisan 1<input id="b1" value="${esc(v1)}" placeholder="Cth: Jalan Melati 1" autocomplete="off" list="lls"></label><label>Barisan 2, di belakangnya<input id="b2" value="${esc(v2)}" placeholder="Cth: Jalan Melati 3" autocomplete="off" list="lls"></label><datalist id="lls">${S.lanes.map(l => `<option value="${esc(l.name)}">`).join('')}</datalist>
    <p class="cap" id="bcap"></p><div class="seg two"><button type="button" data-k="1">Kiri</button><button type="button" data-k="0">Kanan</button></div>
    <div class="row"><button type="button" class="btn" data-v="">Batal</button><button class="btn pri">Mula</button></div></form>`, k => { if (k === 'd' || k === 'b') dulu = k === 'b'; else side = k === '1'; show(); });
    const show = () => { dlg.querySelectorAll('.seg [data-k]').forEach(x => x.classList.toggle('on', x.dataset.k === 'd' ? !dulu : x.dataset.k === 'b' ? dulu : (x.dataset.k === '1') === side)); const m = dlg.querySelector('.bmap'); if (m) m.style.display = dulu ? 'none' : ''; if (m) { m.outerHTML = blokArt(side); dlg.querySelector('.bmap').style.display = dulu ? 'none' : ''; } dlg.querySelector('#bcap').textContent = dulu ? 'Dalam lorong belakang, Barisan 1 di sebelah' : 'Masa berjalan, rumah Barisan 1 di sebelah'; };
    show(); if (await pr !== 'ok') return; v1 = $('#b1').value.trim(); v2 = $('#b2').value.trim();
    const find = n => S.lanes.find(l => l.name.toLowerCase() === n.toLowerCase()), la = first && v1.toLowerCase() === first.name.toLowerCase() ? first : v1 && find(v1), lb = v2 && find(v2);
    const err = !v1 && !first ? 'Isi nama Barisan 1' : !v2 ? 'Isi nama Barisan 2' : v1.toLowerCase() === v2.toLowerCase() ? 'Nama dua barisan mesti berbeza. Cth: Melati 3 ganjil dan Melati 3 genap'
      : la && lanePhotos(la.id).some(p => sisi(p) === 'B') ? `${v1} sudah ada gambar belakang. Guna nama lain, cth: ${v1} genap` : dulu && la && busy(la) ? `${v1} sudah ada gambar. Mula belakang perlukan lorong kosong` : lb && busy(lb) ? `${v2} sudah ada gambar. Guna nama lain, cth: ${v2} genap` : '';
    if (err) { toast(err, true); continue; }
    const a = la || await newLane(v1), b = lb || await newLane(v2);
    if (lb) await removeHouses(housesOf(b.id).filter(h => !S.photos.some(p => p.hid === h.id)).map(h => h.id));
    if (dulu) {
      await removeHouses(housesOf(a.id).filter(h => !S.photos.some(p => p.hid === h.id)).map(h => h.id));
      const q = { a: a.id, b: b.id, p: 1, dulu: true, mula: true, kiri: side, dir: -1, arah: -1, i: -1, bks: [], hb: null, ra: { b: a.id, dir: -1, hb: null, bks: [] } }; await saveBlok(q); takeB(q.ra); S.free = false; undoStack = []; S.hid = q.ra.hb; await simpanP();
      toast('Mula dari lorong belakang'); return shoot(a.id, S.hid, screenName === 'cam' ? camFrom : 'proj');
    }
    await saveBlok({ a: a.id, b: b.id, p: 0, kiri: side, hb: null }); S.free = false; S.hid = null; S.lid = a.id; toast('Mula dari depan Barisan 1'); return shoot(a.id, null, screenName === 'cam' ? camFrom : 'proj');
  }
}

/* ---------- peta ---------- */
function mapSVG({ na, nb, fa, ba, fb, bb, ta = [], tb = [], p, at, kiri, rev, cls = '' }) {
  const N = Math.max(na, nb, 1), W = 250 / N, X = i => kiri ? 60 + W * i : 310 - W * (i + 1), Y = [222, 127, 33];
  const cell = (i, y, s) => s ? `<path d="M${X(i)} ${y}h${W}v22.5h${-W}z" fill="${s === 1 ? '#8fd0a0' : s === 4 ? '#ee9a94' : '#f2b66d'}"/>` : '';
  const grid = (n, off, y) => Array.from({ length: n + 1 }, (_, i) => { const x = kiri ? 60 + W * (i + off) : 310 - W * (i + off); return `M${x} ${y}v45`; }).join('');
  const off = N - nb, line = i => { const e = (i % 2 === 0) === kiri, a = e ? 36 : 334, z = e ? 334 : 36, g = (e ? 1 : -1) * (rev && i === 1 ? -1 : 1); return `${i ? `M${a} ${Y[i - 1]}V${Y[i]}` : ''}M${a} ${Y[i]}H${z}M${185 - 6 * g} ${Y[i] - 7}L${185 + 6 * g} ${Y[i]}L${185 - 6 * g} ${Y[i] + 7}`; };
  const step = N > 9 ? Math.ceil(N / 8) : 1, txt = (t, o, y) => cls === 'mini' ? '' : t.map((x, i) => i % step ? '' : `<text x="${X(i + o) + W / 2}" y="${y}">${esc(x)}</text>`).join('');
  return `<svg class="bmap ${cls}" viewBox="15 12 340 230" role="img" aria-label="Peta blok"><path d="M60 60h250v45h-250zM60 150h250v45h-250z" fill="#f3ead9"/>${fa.map((s, i) => cell(i, 172.5, s)).join('')}${ba.map((s, i) => cell(i, 150, s)).join('')}${fb.map((s, i) => cell(i + off, 60, s)).join('')}${bb.map((s, i) => cell(i + off, 82.5, s)).join('')}
  <path d="M60 60h250v45h-250zM60 150h250v45h-250z${grid(na, 0, 150)}${grid(nb, off, 60)}" fill="none" stroke="#7b6a5c" stroke-width="1.3"/><path d="M60 60h250M60 195h250" stroke="#a9593f" stroke-width="7"/>${txt(ta, 0, 179)}${txt(tb, off, 89)}
  ${[0, 1, 2].map(i => `<path d="${line(i)}" fill="none" stroke="${i < p ? '#23743b' : i === p ? '#1a66d6' : '#7d858e'}" stroke-width="${i === p ? 5 : 3.5}" ${i > p ? 'stroke-dasharray="7 5"' : ''}/>`).join('')}${at == null ? '' : `<circle cx="${X(p === 2 ? at + off : at) + W / 2}" cy="${Y[p]}" r="11" fill="#1a66d6" stroke="#fff" stroke-width="4"/>`}</svg>`;
}
const blokArt = kiri => mapSVG({ na: 5, nb: 5, fa: [], ba: [], fb: [], bb: [], ta: ['', '', 'Barisan 1'], tb: ['', '', 'Barisan 2'], p: 0, at: 0, kiri, cls: 'art' });
function blokMap(cls = '') {
  const b = blok(); if (!b) return ''; const luar = !idx; if (luar) idx = kiraRumah();
  try {
    const A = b.p ? walkA(b) : housesOf(b.a), B = housesOf(b.b), st = (h, m, s) => has(h, m) ? 1 : h[s] ? h[s] === 3 ? 4 : 2 : 0, no = h => h.no || String(housesOf(h.lid).indexOf(h) + 1);
    const c = curA(b), at = b.p === 0 ? A.findIndex(h => h.id === S.hid) : b.p === 1 ? (c ? A.indexOf(c) : -1) : B.findIndex(h => h.id === S.hid);
    return mapSVG({ na: A.length, nb: B.length, fa: A.map(h => st(h, 'A')), ba: A.map(h => st(h, 'B', 'bskip')), fb: B.map(h => st(h, 'A')), bb: B.map(h => st(h, 'B', 'bskip')), ta: A.map(no), tb: b.p === 2 ? B.map(no) : B.map(() => ''), rev: b.dir > 0, p: b.p, at: at < 0 ? null : at, kiri: b.kiri, cls });
  } finally { if (luar) idx = null; }
}
async function blokBig() {
  const b = blok(), v = await sheet(`<h2>Peta blok</h2>${blokMap()}<p class="hint">Atas: ${esc(laneName(lane(b.b)))}. Bawah: ${esc(laneName(lane(b.a)))}. Garis merah ialah muka depan. Hijau sudah ada gambar, oren tertinggal, merah tiada akses.</p>
  <button class="btn wide" data-v="mini">${P.peta === false ? 'Tunjuk' : 'Sembunyikan'} peta kecil pada kamera</button><button class="btn wide" data-v="flip">Tukar kiri dan kanan</button><button class="btn wide plain redt" data-v="end">Tamatkan pusing blok</button><button class="btn wide pri" data-v="">Tutup</button>`);
  if (v === 'mini') saveP({ peta: P.peta === false }); if (v === 'flip') { b.kiri = !b.kiri; await saveBlok(b); } if (v === 'end') return blokEnd(); if (screenName === 'cam') drawCam();
}

/* ---------- skrin kamera ---------- */
const setHTML = (e, h) => { if (e.src0 !== h) { e.src0 = h; e.innerHTML = h; } }; // tidak menyentuh skrin jika tiada perubahan
function drawBlok() {
  const b0 = blok(); // blok yang dimulakan dalam versi terdahulu
  if (b0 && !b0.dulu && b0.p > 0 && b0.dir == null) { b0.dir = -1; b0.mula = true; b0.i = b0.p === 1 ? walkA(b0).length - 1 - (b0.j || 0) : -1; b0.dF = b0.p === 2 ? 1 : 0; }
  if (S.isi && !house(S.isi.hid)) S.isi = null;
  idx = kiraRumah(); try { drawBlok2(); } finally { idx = null; }
}
function drawBlok2() {
  const b = inBlok(), solo = inSolo(), lor = inLorong(), bar = $('#steps'), m = $('#bmini'), satu = S.isi || (lor && S.bukti), ada = !!(b || solo);
  bar.hidden = !ada; m.hidden = !b || !!b.dulu; cam.classList.toggle('lorong', !!(lor || S.isi)); cam.classList.toggle('blk', ada); $('#bBel').hidden = ada || S.free; $('#bBel').textContent = housesOf(S.lid).some(live) ? 'Ke belakang' : 'Mula belakang'; $('#bSekat').hidden = !lor || !!satu;
  if (ada) setHTML(bar, (solo ? solo.dulu ? ['Belakang', 'Depan', 'Siap'] : ['Depan', 'Belakang', 'Siap'] : b.dulu ? ['Belakang', 'Depan 1', 'Depan 2', 'Siap'] : ['Depan B1', 'Belakang', 'Depan B2', 'Siap']).map((t, i) => { const p = solo ? solo.dulu ? solo.p - 1 : 1 : b.dulu ? b.p === 1 ? 0 : b.ke : b.p; return `<button data-a="${solo ? 'soloStep' : 'blokStep'}" data-i="${i}" class="${i === p ? 'on' : i < p ? 'ok' : i === p + 1 ? 'nx' : ''}">${t}</button>`; }).join(''));
  if (b && !b.dulu) { setHTML(m, P.peta === false ? 'Peta' : blokMap('mini')); m.classList.toggle('chip', P.peta === false); }
  const undo = `<button class="side" data-a="undo" ${undoStack.length ? '' : 'disabled'}><span class="pu">${ic('undo')}Undo</span></button>`;
  if (satu) {
    const q = S.isi, h = q && house(q.hid), pandu = h && photosOf(h.id)[0];
    $('#bctl').innerHTML = `<div class="besar"><div class="pandu">${pandu ? gbr(pandu) + '<small>Rumah ini</small>' : ''}</div><button class="shutter ${q ? 'isi' : 'bukti'}" data-a="${q ? 'isiSnap' : 'buktiSnap'}"><i><span class="pu">Snap<br>${q ? q.nama : 'bukti'}</span></i></button><button class="side" data-a="isiBatal"><span class="pu">Batal</span></button></div>`; return;
  }
  if (!lor) return;
  const A = lor.dulu ? null : curA(lor), side = k => {
    const nm = lor.solo ? 'kiri' : pihak(lor, k), kiri = nm === 'kiri', tahu = k === 'a' && !lor.dulu, c = tahu ? null : cat(lor, k), h = rumahKini(lor, k), f = k === 'a' && A && photosOf(A.id).find(p => sisi(p) === 'A'), ok = h && has(h, 'B'), habis = tahu ? !A : c.habisB;
    const t = habis ? 'Habis' : tahu ? houseName(A) : (c.dir < 0 || lor.dulu ? 'Ke-' : 'Rumah ') + keB(c);
    return { html: `<div class="bs ${nm}${kiri ? '' : ' r'}">${f ? `<button class="th" data-a="thumbBig" data-id="${f.id}" aria-label="Gambar depan rumah ini"><img data-p="${f.id}" src="${thumbURL(f) || KOSONG}" alt=""><i>Depan</i></button>` : ''}<div class="pu"><b>${esc(t)}</b><span>${habis ? '' : ok ? 'sudah snap' : 'belum snap'}</span></div></div>`,
      btn: `<button class="shutter ${nm}${ok ? ' dah' : ''}" data-a="blokSnap" data-k="${k}" ${tahu && !A ? 'disabled' : ''} aria-label="Snap ${lor.solo ? 'belakang' : nm}"><i><span class="pu">${ok ? ic('ok') : 'Snap'}${lor.solo ? '' : '<br>' + nm}</span></i></button>` }; };
  const next = `<button class="side next" data-a="blokNext"><span class="pu"><b>Next</b>tak dapat<br>snap</span></button>`;
  if (lor.solo) { const a = side(lor.dulu ? 'b' : 'a'); $('#bctl').innerHTML = `<div class="b1 s1">${a.html}</div><div class="b2 s2">${undo}${a.btn}${next}</div>`; return; }
  const [L, R] = pihak(lor, 'a') === 'kiri' ? [side('a'), side('b')] : [side('b'), side('a')];
  $('#bctl').innerHTML = `<div class="b1">${L.html}${undo}${R.html}</div><div class="b2">${L.btn}${next}${R.btn}</div>`;
}
const BLOK_A = {
  blokStart: () => blokStart(), blokStep: d => blokStep(+d.i), blokBig, blokSnap: d => blokSnap(d.k), blokNext, blokSekat, soloMula, soloStep: d => soloStep(+d.i), isiSnap, buktiSnap, isiBatal: async () => { const l = S.isi?.lepas; S.isi = S.bukti = null; drawCam(); await l?.(); }, thumbBig: d => openView(d.id),
  blokGo: () => { const b = blok(); S.free = false; return b.dulu ? shoot(b.p === 1 || b.dk === 'a' === (b.ke === 1) ? b.a : b.b, null, 'proj') : b.p === 2 ? shoot(b.b, null, 'proj') : shoot(b.a, null, 'proj'); }
};
