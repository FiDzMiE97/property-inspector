// Pusing blok: depan Barisan 1, lorong belakang sekali jalan (kiri dan kanan), kemudian depan Barisan 2.
// Keadaan disimpan dalam projek: { a, b, p, kiri }. a dan b ialah lorong, p langkah 0 hingga 2, kiri = Barisan 1 di tangan kiri.
// Rumah semasa di lorong belakang dikira daripada gambar yang ada, jadi Undo dan app tertutup tidak menyebabkan tersasar.
const blok = () => { const b = S.proj?.blok; return b && lane(b.a) && lane(b.b) ? b : null; };
const inBlok = () => { const b = blok(); return b && (S.lid === b.a || S.lid === b.b) ? b : null; };
const inLorong = () => { const b = inBlok(); return b && b.p === 1 && !S.free ? b : null; };
const saveBlok = b => { S.proj.blok = b; return put('projects', S.proj); };
// Semasa melukis skrin, label setiap rumah dikira sekali sahaja (idx) dan bukan diimbas semula bagi setiap rumah.
let idx = null;
const has = (h, l) => idx ? !!idx.get(h.id)?.has(l) : S.photos.some(p => p.hid === h.id && !p.del && p.label === l);
const live = h => idx ? idx.has(h.id) : S.photos.some(p => p.hid === h.id && !p.del);
const walkA = b => housesOf(b.a).filter(h => live(h) || h.skip); // rumah Barisan 1 ikut turutan depan
const curA = b => walkA(b).filter(h => !h.bskip && !has(h, 'Belakang')).at(-1) || null;
const doneB = b => housesOf(b.b).filter(h => live(h) || h.bskip);
const spareB = b => { const h = housesOf(b.b)[0]; return h && !live(h) && !h.bskip ? h : null; }; // rumah kosong selepas Undo, diguna semula
// Barisan 2 dilalui dari hujung, jadi setiap rumah baru diletak di hadapan. Hasilnya turutan sama dengan depan nanti.
function takeB(b) {
  let h = spareB(b); if (h) return h; const f = housesOf(b.b)[0];
  h = { id: uid(), pid: S.proj.id, lid: b.b, no: '', auto: false, note: '', order: f ? f.order - 1 : 1 };
  S.houses.push(h); put('houses', h).catch(fail); return h;
}
let extra = { a: null, b: null }, natK = null, lastB = { a: null, b: null };
const nameA = h => h ? (h.no ? 'No ' : '') + houseName(h) : 'Siap', nameB = n => 'Rumah ' + n;

function blokTake(k, src) {
  const b = inLorong(); if (!b) return; const more = extra[k] && house(extra[k]);
  const h = more || (k === 'a' ? curA(b) : takeB(b)); if (!h) return;
  const n = doneB(b).length + (k === 'b' && !more ? 1 : 0), p = keep(src, h.id, lastT = Math.max(Date.now(), lastT + 1), 'Belakang');
  extra[k] = null; lastB[k] = p.id; const nm = k === 'a' ? (h.no ? 'No ' : '') + houseName(h) : more ? 'rumah tadi' : nameB(n);
  undoable('Gambar dibuang ke tong sampah', () => trash([p])); drawCam(); toast(`Belakang ${nm} disimpan`);
}
async function blokSnap(k) {
  const b = inLorong(); if (!b) return;
  if (k === 'a' && !extra.a && !curA(b)) return toast('Barisan 1 sudah siap. Jika masih ada rumah, semak bilangan gambar depan.');
  if (pending >= 5) return toast('Tunggu sekejap, gambar sedang disimpan');
  if (!$('#cerr').hidden) { natK = k; return $('#fNat').click(); } // kamera langsung gagal: guna kamera telefon
  const c = grab(); if (!c) return toast('Kamera belum sedia');
  navigator.vibrate?.(25); const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  blokTake(k, c);
}
async function blokNative(file) {
  const k = natK; natK = null; if (!file) return;
  try { const c = await fileCanvas(file); blokTake(k, c); } catch (e) { fail(e, 'Gambar tidak dapat dibaca'); }
}
async function blokSkip(k) {
  const b = inLorong(), h = b && (k === 'a' ? curA(b) : takeB(b)); if (!h) return;
  h.bskip = 1; extra[k] = null; lastB[k] = null; undoable('Rumah tidak lagi dilangkau', async () => { delete h.bskip; await put('houses', h); }); drawCam();
  await put('houses', h); toast(k === 'a' ? `${houseName(h)} dilangkau` : `${nameB(doneB(b).length)} dilangkau`);
}

/* ---------- langkah ---------- */
async function blokStep(t) {
  const b = blok(); if (!b) return; S.free = false; extra = { a: null, b: null };
  if (t === 3) return blokEnd();
  if (t > b.p + 1) return toast('Siapkan langkah sebelum ini dahulu');
  if (t === 1 && b.p === 0 && !walkA(b).length) return toast('Barisan 1 belum ada gambar depan');
  if (t === 2 && b.p === 1) {
    const l = walkA(b).filter(h => !h.bskip && !has(h, 'Belakang')).length, n = doneB(b).length;
    if ((l || !n) && !await ask('Keluar dari lorong belakang?', [l && `${l} rumah Barisan 1 belum ada gambar belakang.`, !n && 'Barisan 2 belum ada gambar belakang.', 'Boleh kembali ke langkah ini kemudian.'].filter(Boolean).join(' '), 'Keluar')) return;
    const s = spareB(b);
    if (s && housesOf(b.b).length > 1) { const to = housesOf(b.b)[1], ps = S.photos.filter(p => p.hid === s.id); ps.forEach(p => p.hid = to.id); await putPhotos(ps); await removeHouses([s.id]); }
  }
  b.p = t; await saveBlok(b);
  if (t === 2) {
    S.lid = b.b; const hs = housesOf(b.b); S.hid = (hs.find(h => !has(h, 'Depan') && !h.skip) || hs.at(-1) || await newHouse(b.b)).id; S.sel = null; drawCam();
    const f = housesOf(b.b)[0]; if (!f.no) { await numSheet(f, `Nombor rumah pertama, ${laneName(lane(b.b))}`); drawCam(); }
    return;
  }
  S.lid = b.a; S.hid = (walkA(b).at(-1) || housesOf(b.a).at(-1) || await newHouse(b.a)).id; S.sel = null; drawCam();
}
function blokCount(b) {
  return [b.a, b.b].map(id => { const hs = housesOf(id).filter(h => live(h) || h.skip || h.bskip); return { l: lane(id), n: hs.length, d: hs.filter(h => !h.skip && !has(h, 'Depan')).length, k: hs.filter(h => !h.bskip && !has(h, 'Belakang')).length }; });
}
async function blokEnd() {
  const b = blok(), c = blokCount(b), bad = c.some(x => x.d || x.k) || b.p < 2;
  const v = await sheet(`<h2>${bad ? 'Blok belum lengkap' : 'Blok lengkap'}</h2>${blokMap()}${c.map((x, i) => `<p class="bsum"><b>Barisan ${i + 1}, ${esc(laneName(x.l))}</b><span>${n2(x.n, 'rumah')}${x.d ? `, ${x.d} tiada depan` : ''}${x.k ? `, ${x.k} tiada belakang` : ''}</span></p>`).join('')}
  <button class="btn wide pri" data-v="next">Blok seterusnya</button><button class="btn wide" data-v="end">Tamat, kembali ke cara biasa</button><button class="btn wide plain" data-v="">Sambung blok ini</button>`);
  if (v === 'next') return blokStart(!b.kiri);
  if (v === 'end') { await saveBlok(null); if (screenName === 'cam') { S.free = false; drawCam(); } else draw(); toast('Pusing blok ditamatkan. Semua gambar kekal.'); }
}
async function blokStart(kiri = true) {
  const old = blok(), busy = l => lanePhotos(l.id).length, free = S.lanes.filter(l => !busy(l) && l.name), cur = lane(S.lid);
  const first = !old && cur && screenName === 'cam' && !lanePhotos(cur.id).some(p => p.label === 'Belakang') ? cur : null;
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
      : la && lanePhotos(la.id).some(p => p.label === 'Belakang') ? `${v1} sudah ada gambar belakang. Guna nama lain, cth: ${v1} genap` : lb && busy(lb) ? `${v2} sudah ada gambar. Guna nama lain, cth: ${v2} genap` : '';
    if (err) { toast(err, true); continue; }
    const a = la || await newLane(v1), b = lb || await newLane(v2);
    if (lb) await removeHouses(housesOf(b.id).filter(h => !S.photos.some(p => p.hid === h.id)).map(h => h.id));
    await saveBlok({ a: a.id, b: b.id, p: 0, kiri: side }); S.free = false; S.hid = null; S.lid = a.id; toast('Mula dari depan Barisan 1'); return shoot(a.id, null, screenName === 'cam' ? camFrom : 'proj');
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
  const b = blok(); if (!b) return ''; const A = b.p ? walkA(b) : housesOf(b.a), B = b.p === 1 ? doneB(b) : housesOf(b.b), st = (h, l, s) => has(h, l) ? 1 : h[s] ? 2 : 0;
  const c = curA(b), at = b.p === 0 ? A.findIndex(h => h.id === S.hid) : b.p === 1 ? (c ? A.indexOf(c) : 0) : B.findIndex(h => h.id === S.hid);
  return mapSVG({ na: A.length, nb: B.length, fa: A.map(h => st(h, 'Depan', 'skip')), ba: A.map(h => st(h, 'Belakang', 'bskip')), fb: B.map(h => st(h, 'Depan', 'skip')), bb: B.map(h => st(h, 'Belakang', 'bskip')), ta: A.map(h => h.no || '?'), tb: B.map(h => h.no || '?'), p: b.p, at: at < 0 ? null : at, kiri: b.kiri, cls });
}
async function blokBig() {
  const b = blok(), v = await sheet(`<h2>Peta blok</h2>${blokMap()}<p class="hint">Atas: ${esc(laneName(lane(b.b)))}. Bawah: ${esc(laneName(lane(b.a)))}. Garis merah ialah muka depan. Hijau sudah ada gambar, oren dilangkau.</p>
  <button class="btn wide" data-v="mini">${P.peta === false ? 'Tunjuk' : 'Sembunyikan'} peta kecil pada kamera</button><button class="btn wide" data-v="flip">Tukar kiri dan kanan</button><button class="btn wide plain redt" data-v="end">Tamatkan pusing blok</button><button class="btn wide pri" data-v="">Tutup</button>`);
  if (v === 'mini') saveP({ peta: P.peta === false }); if (v === 'flip') { b.kiri = !b.kiri; await saveBlok(b); } if (v === 'end') return blokEnd(); if (screenName === 'cam') drawCam();
}

/* ---------- skrin kamera ---------- */
function drawBlok() { idx = labelsByHouse(); try { drawBlok2(); } finally { idx = null; } }
const setHTML = (e, h) => { if (e.src0 !== h) { e.src0 = h; e.innerHTML = h; } }; // tidak menyentuh skrin jika tiada perubahan
function drawBlok2() {
  const b = inBlok(), bar = $('#steps'), m = $('#bmini'), lor = inLorong(); bar.hidden = m.hidden = !b; cam.classList.toggle('lorong', !!lor); cam.classList.toggle('blk', !!b); if (!b) return;
  setHTML(bar, ['Depan B1', 'Belakang', 'Depan B2', 'Siap'].map((t, i) => `<button data-a="blokStep" data-i="${i}" class="${i === b.p ? 'on' : i < b.p ? 'ok' : i === b.p + 1 ? 'nx' : ''}">${t}</button>`).join(''));
  setHTML(m, P.peta === false ? 'Peta' : blokMap('mini')); m.classList.toggle('chip', P.peta === false);
  if (!lor) return;
  const c = curA(b), n = doneB(b).length + 1, ex = k => extra[k] && house(extra[k]);
  const side = k => { const p = S.photos.find(x => x.id === lastB[k] && !x.del), x = ex(k), left = (k === 'a') === b.kiri, f = k === 'a' && c && photosOf(c.id).find(q => q.label === 'Depan');
    const t = f && !x ? `<button class="th" data-a="thumbBig" data-id="${f.id}" aria-label="Gambar depan rumah ini"><img data-p="${f.id}" src="${thumbURL(f) || KOSONG}" alt=""><i>Depan</i></button>` : '';
    return { left, html: `<div class="bs${left ? '' : ' r'}">${t}<div><b>${esc(x ? 'Tambah' : k === 'a' ? nameA(c) : nameB(n))}</b><span>${left ? 'Kiri' : 'Kanan'}, ${esc(laneName(lane(b[k])))}</span></div></div>`,
      more: `<button class="more${x ? ' on' : ''}" data-a="blokMore" data-k="${k}" ${p ? '' : 'disabled'}>${p ? `<img data-p="${p.id}" src="${thumbURL(p) || KOSONG}" alt="">` : ''}<span>${x ? 'Batal tambah' : '+ Rumah tadi'}</span></button>`,
      btn: `<button class="shutter" data-a="blokSnap" data-k="${k}" ${k === 'a' && !c && !x ? 'disabled' : ''} aria-label="Snap belakang ${left ? 'kiri' : 'kanan'}"><i></i></button>`, sk: `<button class="side" data-a="blokSkip" data-k="${k}" ${k === 'a' && !c ? 'disabled' : ''}>Langkau</button>` }; };
  const [L, R] = b.kiri ? [side('a'), side('b')] : [side('b'), side('a')];
  $('#bctl').innerHTML = `<div class="b1">${L.html}${R.html}</div><div class="b2">${L.sk}${L.btn}${R.btn}${R.sk}</div><div class="b3">${L.more}<button class="side" data-a="undo" ${undoStack.length ? '' : 'disabled'}>${ic('undo')}Undo</button>${R.more}</div>`;
}
const BLOK_A = {
  blokStart: () => blokStart(), blokStep: d => blokStep(+d.i), blokBig, blokSnap: d => blokSnap(d.k), blokSkip: d => blokSkip(d.k), thumbBig: d => openView(d.id),
  blokMore: d => { const k = d.k, p = S.photos.find(x => x.id === lastB[k]); extra[k] = extra[k] ? null : p?.hid || null; drawCam(); },
  blokGo: () => { const b = blok(); S.free = false; return b.p === 2 ? shoot(b.b, null, 'proj') : shoot(b.a, null, 'proj'); }
};
