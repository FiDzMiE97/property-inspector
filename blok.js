// Pusing blok: depan Barisan 1, lorong belakang sekali jalan (kiri dan kanan), kemudian depan Barisan 2.
// Keadaan disimpan dalam projek: { a, b, p, kiri, j, hb }. a dan b ialah lorong, p langkah 0 hingga 2, kiri = Barisan 1 di tangan kiri.
// Depan dan belakang dipadankan ikut turutan: j ialah bilangan Next di lorong belakang, hb ialah rumah semasa Barisan 2.
const blok = () => { const b = S.proj?.blok; return b && lane(b.a) && lane(b.b) ? b : null; };
const inBlok = () => { const b = blok(); return b && (S.lid === b.a || S.lid === b.b) ? b : null; };
const inLorong = () => { const b = inBlok(); return b && b.p === 1 && !S.free ? b : null; };
const saveBlok = b => { S.proj.blok = b; return put('projects', S.proj); };
// Semasa melukis skrin, gambar dikira sekali sahaja (idx) dan bukan diimbas semula bagi setiap rumah.
let idx = null;
const kira = h => (idx || kiraRumah()).get(h.id), has = (h, m) => !!kira(h)?.[m], live = h => !!kira(h);
const walkA = b => { const k = idx || kiraRumah(), hs = housesOf(b.a); while (hs.length && !k.has(hs.at(-1).id)) hs.pop(); return hs; }; // rumah kosong di hujung tidak dikira
const curA = b => { const w = walkA(b); return w[w.length - 1 - (b.j || 0)] || null; }; // b.j = bilangan Next di lorong belakang
// Barisan 2 dilalui dari hujung, jadi setiap rumah baru diletak di hadapan. Hasilnya turutan sama dengan depan nanti. b.hb ialah rumah semasa.
function takeB(b) {
  const c = house(b.hb); if (c) return c; const f = housesOf(b.b)[0];
  const h = { id: uid(), pid: S.proj.id, lid: b.b, no: '', auto: false, note: '', order: f ? f.order - 1 : 1 };
  S.houses.push(h); b.hb = h.id; put('houses', h).catch(fail); saveBlok(b).catch(fail); return h;
}
let natK = null;
// Buang rumah kosong. Gambar yang ada dalam Tong sampah dipindah ke rumah jiran supaya masih boleh dipulihkan.
async function buangKosong(hs, ke) {
  if (!hs.length || !ke) return; const ids = hs.map(h => h.id), ps = S.photos.filter(p => ids.includes(p.hid)); ps.forEach(p => p.hid = ke.id); await putPhotos(ps); await removeHouses(ids);
}
const hujung = async lid => { const hs = housesOf(lid), k = []; while (hs.length && !live(hs.at(-1))) k.push(hs.pop()); await buangKosong(k, hs.at(-1)); };
const pangkal = async lid => { const hs = housesOf(lid), k = []; while (hs.length && !live(hs[0])) k.push(hs.shift()); await buangKosong(k, hs[0]); };

const blokT = { a: 0, b: 0 };
async function blokTake(k, src) {
  const b = inLorong(); if (!b) return; const h = k === 'a' ? curA(b) : takeB(b); if (!h) return;
  const tanya = has(h, 'B') && curiga(h.id); langkahSifar();
  const p = keep(src, h.id, lastT = Math.max(Date.now(), lastT + 1), 'B');
  undoable('Gambar dibuang ke tong sampah', () => trash([p])); drawCam();
  if (!tanya || !await tanyaRumah(p, k === 'a' ? houseName(h) : 'rumah ke-' + (b.j + 1))) return;
  const balik = majuLorong(b), to = k === 'a' ? curA(b) : takeB(b);
  if (!to) { await balik(); drawCam(); return toast('Barisan 1 sudah habis, jadi gambar kekal di rumah terakhir.', true); }
  p.hid = to.id; undoable('Gambar kembali ke rumah tadi', async () => { p.hid = h.id; await putPhotos([p]); await balik(); }); drawCam();
  await putPhotos([p]); toast('Dipindah ke rumah baru');
}
async function blokSnap(k) {
  const b = inLorong(); if (!b || performance.now() - blokT[k] < 700) return;
  if (k === 'a' && !curA(b)) return toast('Barisan 1 sudah habis. Teruskan sebelah lagi, atau tekan Depan B2.');
  if (pending >= 5) return toast('Tunggu sekejap, gambar sedang disimpan');
  if (!$('#cerr').hidden) { natK = k; return $('#fNat').click(); } // kamera langsung gagal: guna kamera telefon
  const c = grab(); if (!c) return toast('Kamera belum sedia'); blokT[k] = performance.now();
  navigator.vibrate?.(25); const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  await blokTake(k, c);
}
// Next di lorong belakang menggerakkan kedua-dua sisi. Sisi tanpa gambar ditanda langkau supaya turutan kekal. Pulangan: fungsi untuk undur.
function majuLorong(b) {
  const A = curA(b), B = takeB(b), j = b.j || 0, a0 = A && !has(A, 'B'), b0 = !live(B); langkahSifar();
  if (a0) A.bskip = 1; if (b0) B.bskip = 1; b.j = j + 1; b.hb = null;
  const simpan = () => Promise.all([A && put('houses', A), put('houses', B), saveBlok(b)]); simpan().catch(fail);
  return async () => {
    const n = house(b.hb); if (n && n !== B && !live(n)) await buangKosong([n], B);
    if (a0) delete A.bskip; if (b0) delete B.bskip; b.j = j; b.hb = B.id; await simpan();
  };
}
let lorongT = 0;
function blokNext() {
  const b = inLorong(); if (!b || performance.now() - lorongT < 400) return; lorongT = performance.now();
  const c = house(b.hb); if (!curA(b) && !(c && live(c))) return toast('Barisan 1 sudah habis. Jika Barisan 2 juga habis, tekan Depan B2.');
  undoable('Kembali ke rumah tadi', majuLorong(b)); navigator.vibrate?.(15); drawCam();
}
async function blokNative(file) {
  const k = natK; natK = null; if (!file) return;
  try { const c = await fileCanvas(file); blokTake(k, c); } catch (e) { fail(e, 'Gambar tidak dapat dibaca'); }
}

/* ---------- langkah ---------- */
async function blokStep(t) {
  const b = blok(); if (!b) return; S.free = false; langkahSifar();
  if (t === 3) return blokEnd();
  if (t > b.p + 1) return toast('Siapkan langkah sebelum ini dahulu');
  if (t === 1 && b.p === 0) { if (!walkA(b).length) return toast('Barisan 1 belum ada gambar depan'); await hujung(b.a); undoStack = []; }
  if (t === 2 && b.p === 1) {
    const c = curA(b), w = walkA(b), l = c ? w.length - b.j - (has(c, 'B') ? 1 : 0) : 0, n = housesOf(b.b).filter(live).length;
    if ((l || !n) && !await ask('Keluar dari lorong belakang?', [l && `${l} rumah Barisan 1 belum ada gambar belakang.`, !n && 'Barisan 2 belum ada gambar belakang.', 'Boleh kembali ke langkah ini kemudian.'].filter(Boolean).join(' '), 'Keluar')) return;
    await pangkal(b.b); b.hb = null; b.j = Math.max(b.j, housesOf(b.b).length); undoStack = [];
  }
  b.p = t; await saveBlok(b);
  if (t === 2) { S.lid = b.b; const hs = housesOf(b.b); S.hid = (hs.find(h => !has(h, 'A')) || hs.at(-1) || await newHouse(b.b)).id; }
  else { S.lid = b.a; S.hid = (walkA(b).at(-1) || housesOf(b.a).at(-1) || await newHouse(b.a)).id; }
  S.sel = null; drawCam();
}
function blokCount(b) {
  return [b.a, b.b].map(id => { const hs = housesOf(id).filter(h => live(h) || h.bskip); return { l: lane(id), n: hs.length, d: hs.filter(h => !has(h, 'A')).length, k: hs.filter(h => !has(h, 'B')).length }; });
}
async function blokEnd() {
  const b = blok(); if (b.p === 2) await hujung(b.b); if (!house(S.hid)) S.hid = housesOf(S.lid).at(-1)?.id; const c = blokCount(b), bad = c.some(x => x.d || x.k) || b.p < 2;
  const v = await sheet(`<h2>${bad ? 'Blok belum lengkap' : 'Blok lengkap'}</h2>${blokMap()}${c.map((x, i) => `<p class="bsum"><b>Barisan ${i + 1}, ${esc(laneName(x.l))}</b><span>${n2(x.n, 'rumah')}${x.d ? `, ${x.d} tiada depan` : ''}${x.k ? `, ${x.k} tiada belakang` : ''}</span></p>`).join('')}
  <button class="btn wide pri" data-v="next">Blok seterusnya</button><button class="btn wide" data-v="end">Tamat, kembali ke cara biasa</button><button class="btn wide plain" data-v="">Sambung blok ini</button>`);
  if (v === 'next') return blokStart(!b.kiri);
  if (v === 'end') { await saveBlok(null); if (screenName === 'cam') { S.free = false; drawCam(); } else draw(); toast('Pusing blok ditamatkan. Semua gambar kekal.'); }
}
async function blokStart(kiri = true) {
  const old = blok(), busy = l => lanePhotos(l.id).length, free = S.lanes.filter(l => !busy(l) && l.name), cur = lane(S.lid);
  const first = !old && cur && screenName === 'cam' && !lanePhotos(cur.id).some(p => sisi(p) === 'B') ? cur : null;
  let v1 = first ? first.name : free[0]?.name || '', v2 = free.find(l => l.name !== v1)?.name || '', side = kiri;
  for (;;) {
    const pr = sheet(`<form><h2>${old ? 'Blok seterusnya' : 'Pusing blok'}</h2><p>Untuk dua barisan yang belakangnya bertemu. Lorong belakang dilalui sekali sahaja.</p>${blokArt(side)}
    <label>Barisan 1, mula di sini<input id="b1" value="${esc(v1)}" placeholder="Cth: Jalan Melati 1" autocomplete="off" list="lls"></label><label>Barisan 2, di belakangnya<input id="b2" value="${esc(v2)}" placeholder="Cth: Jalan Melati 3" autocomplete="off" list="lls"></label><datalist id="lls">${S.lanes.map(l => `<option value="${esc(l.name)}">`).join('')}</datalist>
    <p class="cap">Masa berjalan, rumah Barisan 1 di sebelah</p><div class="seg two"><button type="button" data-k="1">Kiri</button><button type="button" data-k="0">Kanan</button></div>
    <div class="row"><button type="button" class="btn" data-v="">Batal</button><button class="btn pri">Mula</button></div></form>`, k => { side = k === '1'; show(); });
    const show = () => { dlg.querySelectorAll('.seg [data-k]').forEach(x => x.classList.toggle('on', (x.dataset.k === '1') === side)); dlg.querySelector('.bmap').outerHTML = blokArt(side); };
    show(); if (await pr !== 'ok') return; v1 = $('#b1').value.trim(); v2 = $('#b2').value.trim();
    const find = n => S.lanes.find(l => l.name.toLowerCase() === n.toLowerCase()), la = first && v1.toLowerCase() === first.name.toLowerCase() ? first : v1 && find(v1), lb = v2 && find(v2);
    const err = !v1 && !first ? 'Isi nama Barisan 1' : !v2 ? 'Isi nama Barisan 2' : v1.toLowerCase() === v2.toLowerCase() ? 'Nama dua barisan mesti berbeza. Cth: Melati 3 ganjil dan Melati 3 genap'
      : la && lanePhotos(la.id).some(p => sisi(p) === 'B') ? `${v1} sudah ada gambar belakang. Guna nama lain, cth: ${v1} genap` : lb && busy(lb) ? `${v2} sudah ada gambar. Guna nama lain, cth: ${v2} genap` : '';
    if (err) { toast(err, true); continue; }
    const a = la || await newLane(v1), b = lb || await newLane(v2);
    if (lb) await removeHouses(housesOf(b.id).filter(h => !S.photos.some(p => p.hid === h.id)).map(h => h.id));
    await saveBlok({ a: a.id, b: b.id, p: 0, kiri: side, j: 0, hb: null }); S.free = false; S.hid = null; S.lid = a.id; toast('Mula dari depan Barisan 1'); return shoot(a.id, null, screenName === 'cam' ? camFrom : 'proj');
  }
}

/* ---------- peta ---------- */
function mapSVG({ na, nb, fa, ba, fb, bb, ta = [], tb = [], p, at, kiri, cls = '' }) {
  const N = Math.max(na, nb, 1), W = 250 / N, X = i => kiri ? 60 + W * i : 310 - W * (i + 1), Y = [222, 127, 33];
  const cell = (i, y, s) => s ? `<path d="M${X(i)} ${y}h${W}v22.5h${-W}z" fill="${s === 1 ? '#8fd0a0' : '#f2b66d'}"/>` : '';
  const grid = (n, off, y) => Array.from({ length: n + 1 }, (_, i) => { const x = kiri ? 60 + W * (i + off) : 310 - W * (i + off); return `M${x} ${y}v45`; }).join('');
  const off = N - nb, line = i => { const e = (i % 2 === 0) === kiri, a = e ? 36 : 334, z = e ? 334 : 36, g = e ? 1 : -1; return `${i ? `M${a} ${Y[i - 1]}V${Y[i]}` : ''}M${a} ${Y[i]}H${z}M${185 - 6 * g} ${Y[i] - 7}L${185 + 6 * g} ${Y[i]}L${185 - 6 * g} ${Y[i] + 7}`; };
  const step = N > 9 ? Math.ceil(N / 8) : 1, txt = (t, o, y) => cls === 'mini' ? '' : t.map((x, i) => i % step ? '' : `<text x="${X(i + o) + W / 2}" y="${y}">${esc(x)}</text>`).join('');
  return `<svg class="bmap ${cls}" viewBox="15 12 340 230" role="img" aria-label="Peta blok"><path d="M60 60h250v45h-250zM60 150h250v45h-250z" fill="#f3ead9"/>${fa.map((s, i) => cell(i, 172.5, s)).join('')}${ba.map((s, i) => cell(i, 150, s)).join('')}${fb.map((s, i) => cell(i + off, 60, s)).join('')}${bb.map((s, i) => cell(i + off, 82.5, s)).join('')}
  <path d="M60 60h250v45h-250zM60 150h250v45h-250z${grid(na, 0, 150)}${grid(nb, off, 60)}" fill="none" stroke="#7b6a5c" stroke-width="1.3"/><path d="M60 60h250M60 195h250" stroke="#a9593f" stroke-width="7"/>${txt(ta, 0, 179)}${txt(tb, off, 89)}
  ${[0, 1, 2].map(i => `<path d="${line(i)}" fill="none" stroke="${i < p ? '#23743b' : i === p ? '#1a66d6' : '#7d858e'}" stroke-width="${i === p ? 5 : 3.5}" ${i > p ? 'stroke-dasharray="7 5"' : ''}/>`).join('')}${at == null ? '' : `<circle cx="${X(p === 2 ? at + off : at) + W / 2}" cy="${Y[p]}" r="11" fill="#1a66d6" stroke="#fff" stroke-width="4"/>`}</svg>`;
}
const blokArt = kiri => mapSVG({ na: 5, nb: 5, fa: [], ba: [], fb: [], bb: [], ta: ['', '', 'Barisan 1'], tb: ['', '', 'Barisan 2'], p: 0, at: 0, kiri, cls: 'art' });
function blokMap(cls = '') {
  const b = blok(); if (!b) return ''; const luar = !idx; if (luar) idx = kiraRumah();
  try {
    const A = b.p ? walkA(b) : housesOf(b.a), B = housesOf(b.b), st = (h, m, s) => has(h, m) ? 1 : h[s] ? 2 : 0, no = h => h.no || String(housesOf(h.lid).indexOf(h) + 1);
    const c = curA(b), at = b.p === 0 ? A.findIndex(h => h.id === S.hid) : b.p === 1 ? (c ? A.indexOf(c) : 0) : B.findIndex(h => h.id === S.hid);
    return mapSVG({ na: A.length, nb: B.length, fa: A.map(h => st(h, 'A')), ba: A.map(h => st(h, 'B', 'bskip')), fb: B.map(h => st(h, 'A')), bb: B.map(h => st(h, 'B', 'bskip')), ta: A.map(no), tb: b.p === 2 ? B.map(no) : B.map(() => ''), p: b.p, at: at < 0 ? null : at, kiri: b.kiri, cls });
  } finally { if (luar) idx = null; }
}
async function blokBig() {
  const b = blok(), v = await sheet(`<h2>Peta blok</h2>${blokMap()}<p class="hint">Atas: ${esc(laneName(lane(b.b)))}. Bawah: ${esc(laneName(lane(b.a)))}. Garis merah ialah muka depan. Hijau sudah ada gambar, oren dilangkau.</p>
  <button class="btn wide" data-v="mini">${P.peta === false ? 'Tunjuk' : 'Sembunyikan'} peta kecil pada kamera</button><button class="btn wide" data-v="flip">Tukar kiri dan kanan</button><button class="btn wide plain redt" data-v="end">Tamatkan pusing blok</button><button class="btn wide pri" data-v="">Tutup</button>`);
  if (v === 'mini') saveP({ peta: P.peta === false }); if (v === 'flip') { b.kiri = !b.kiri; await saveBlok(b); } if (v === 'end') return blokEnd(); if (screenName === 'cam') drawCam();
}

/* ---------- skrin kamera ---------- */
function drawBlok() { const b0 = blok(); if (b0 && b0.j == null) b0.j = b0.p ? housesOf(b0.b).length : 0; idx = kiraRumah(); try { drawBlok2(); } finally { idx = null; } }
const setHTML = (e, h) => { if (e.src0 !== h) { e.src0 = h; e.innerHTML = h; } }; // tidak menyentuh skrin jika tiada perubahan
function drawBlok2() {
  const b = inBlok(), bar = $('#steps'), m = $('#bmini'), lor = inLorong(); bar.hidden = m.hidden = !b; cam.classList.toggle('lorong', !!lor); cam.classList.toggle('blk', !!b); if (!b) return;
  setHTML(bar, ['Depan B1', 'Belakang', 'Depan B2', 'Siap'].map((t, i) => `<button data-a="blokStep" data-i="${i}" class="${i === b.p ? 'on' : i < b.p ? 'ok' : i === b.p + 1 ? 'nx' : ''}">${t}</button>`).join(''));
  setHTML(m, P.peta === false ? 'Peta' : blokMap('mini')); m.classList.toggle('chip', P.peta === false);
  if (!lor) return;
  const c = curA(b), hb = house(b.hb), side = k => {
    const kiri = (k === 'a') === b.kiri, h = k === 'a' ? c : hb, ps = h ? photosOf(h.id).filter(p => p.m === 'B' || p.label === 'Belakang') : [], f = k === 'a' && c && photosOf(c.id).find(p => sisi(p) === 'A'), nm = kiri ? 'kiri' : 'kanan';
    return { n: ps.length, html: `<div class="bs ${nm}${kiri ? '' : ' r'}">${f ? `<button class="th" data-a="thumbBig" data-id="${f.id}" aria-label="Gambar depan rumah ini"><img data-p="${f.id}" src="${thumbURL(f) || KOSONG}" alt=""><i>Depan</i></button>` : ''}<div class="pu"><b>${esc(k === 'a' ? c ? houseName(c) : 'Habis' : 'Ke-' + (b.j + 1))}</b><span>${ps.length ? n2(ps.length, 'gambar') : 'belum snap'}</span></div></div>`,
      btn: `<button class="shutter ${nm}" data-a="blokSnap" data-k="${k}" ${k === 'a' && !c ? 'disabled' : ''} aria-label="Snap ${nm}"><i><span class="pu">Snap<br>${nm}</span></i></button>` }; };
  const [L, R] = b.kiri ? [side('a'), side('b')] : [side('b'), side('a')];
  $('#bctl').innerHTML = `<div class="b1">${L.html}<button class="side" data-a="undo" ${undoStack.length ? '' : 'disabled'}><span class="pu">${ic('undo')}Undo</span></button>${R.html}</div><div class="b2">${L.btn}<button class="side next${L.n || R.n ? ' hot' : ''}" data-a="blokNext"><span class="pu"><b>Next</b>dua-dua sisi</span></button>${R.btn}</div>`;
}
const BLOK_A = {
  blokStart: () => blokStart(), blokStep: d => blokStep(+d.i), blokBig, blokSnap: d => blokSnap(d.k), blokNext, thumbBig: d => openView(d.id),
  blokGo: () => { const b = blok(); S.free = false; return b.p === 2 ? shoot(b.b, null, 'proj') : shoot(b.a, null, 'proj'); }
};
