const $ = s => document.querySelector(s), page = $('#page'), cam = $('#cam'), dlg = $('#dlg'), view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>', fwd: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10H9"/>', img: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 16l5-5 4 4 3-3 4 4"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>', torch: '<path d="M13 3L6 13h5l-1 8 7-11h-5z"/>', cam: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>', bin: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', turn: '<path d="M19 5v5h-5M19 10a7 7 0 10 1 5"/>', move: '<path d="M4 7h10M4 12h7M4 17h10M17 9l3 3-3 3M20 12h-7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 13l4 4L19 7"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', less: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const n2 = (n, w) => `${n} ${w}`;

/* ---------- keadaan skrin ---------- */
let P = {}; try { P = JSON.parse(localStorage.getItem('pinspect' + UJI) || '{}'); } catch {}
// Ditulis sekali selepas tangan berhenti menekan, dan serta-merta bila app disorok atau ditutup.
let saveT = 0;
const tulisP = () => { clearTimeout(saveT); saveT = 0; if (tour) return; try { localStorage.setItem('pinspect' + UJI, JSON.stringify(P)); } catch {} };
const saveP = o => { Object.assign(P, o); if (!saveT) saveT = setTimeout(tulisP, 400); };
addEventListener('pagehide', () => saveT && tulisP()); document.addEventListener('visibilitychange', () => document.hidden && saveT && tulisP());
let screenName = 'home', guard = false, undoStack = [], pending = 0, pick = null, onlyBare = false, semakLid = null, camFrom = 'proj', newVer = false, verTxt = '', bip = null;

function toast(t, bad) { if (tour && !bad) return; const e = $('#toast'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); try { if (e.matches(':popover-open')) e.hidePopover(); e.showPopover(); } catch {} clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', bad ? 6000 : 2600); }
function arm() { if (!guard && (tour || screenName !== 'home' || dlg.open || view.open)) { try { history.pushState({ g: 1 }, ''); guard = true; } catch {} } }
addEventListener('popstate', () => { guard = false; if (tour) return arm(); if (dlg.open) dlg.close(); else if (view.open) view.close(); else if (screenName !== 'home') up(); arm(); });

let sheetDone = null;
// Helaian bawah. Butang data-v memulangkan nilai; onact mengendalikan butang data-k tanpa menutup.
function sheet(html, onact) {
  if (dlg.open) { sheetDone?.(null); sheetDone = null; dlg.close(); }
  delete dlg.dataset.busy; dlg.innerHTML = html; dlg.showModal(); arm();
  return new Promise(ok => {
    let val = null; sheetDone = ok;
    dlg.onclick = e => {
      if (e.target === dlg) return dlg.dataset.busy ? null : dlg.close(); // sentuhan di luar tidak membatalkan kerja yang sedang berjalan
      const v = e.target.closest('[data-v]'); if (v) { val = v.dataset.v; return dlg.close(); }
      const k = e.target.closest('[data-k]'); if (k) onact?.(k.dataset.k, k);
    };
    dlg.onsubmit = e => { e.preventDefault(); val = 'ok'; dlg.close(); };
    dlg.onclose = () => { if (sheetDone === ok && !dlg.open) { sheetDone = null; ok(val); } };
  });
}
const ask = (t, body, yes, danger) => sheet(`<h2>${esc(t)}</h2><p>${esc(body)}</p><div class="row"><button class="btn" data-v="">Batal</button><button class="btn ${danger ? 'red' : 'pri'}" data-v="y">${esc(yes)}</button></div>`).then(v => v === 'y');
async function form(t, fields, yes = 'Simpan') {
  const vals = {}; const p = sheet(`<form><h2>${esc(t)}</h2>${fields.map(f => `<label>${esc(f.l)}${f.opt ? `<select id="f_${f.k}">${f.opt.map(([v, t]) => `<option value="${v}" ${v === f.v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : f.rows ? `<textarea id="f_${f.k}" rows="${f.rows}" placeholder="${esc(f.ph)}">${esc(f.v)}</textarea>` : `<input id="f_${f.k}" value="${esc(f.v)}" placeholder="${esc(f.ph)}" autocomplete="off" ${f.need ? 'required' : ''}>`}</label>${f.h ? `<p class="hint">${esc(f.h)}</p>` : ''}`).join('')}<div class="row"><button type="button" class="btn" data-v="">Batal</button><button class="btn pri">${esc(yes)}</button></div></form>`);
  $('#f_' + fields[0].k).focus(); return await p === 'ok' ? (fields.forEach(f => vals[f.k] = $('#f_' + f.k).value.trim()), vals) : null;
}
function fail(e, what = 'Tidak berjaya') { console.error(e); const full = /quota/i.test(e?.name + e?.message); toast(full ? `${what}. Storan telefon penuh, eksport dan kosongkan ruang dahulu.` : `${what}. ${e?.message || ''}`, true); }

function go(name) {
  if (name !== 'cam') S.isi = S.bukti = null;
  screenName = name; const isCam = name === 'cam'; cam.hidden = !isCam; page.hidden = isCam; document.body.classList.toggle('incam', isCam);
  if (isCam) { camOpen(); drawCam(); } else { camStop(); awake(false); }
  saveP({ screen: name, pid: S.proj?.id, lid: S.lid, hid: S.hid });
  arm(); if (!isCam) { scrollTo(0, 0); return draw(); }
}
const draw = () => ({ home: drawHome, proj: drawProj, semak: drawSemak, sampah: drawBin })[screenName]?.();
function up() { pick = null; if (screenName === 'cam') go(camFrom); else if (screenName === 'proj') go('home'); else if (screenName === 'home') return; else go('proj'); }

/* ---------- utama ---------- */
async function drawHome() {
  const [ps, ls] = await Promise.all([all('projects'), all('lanes')]), d = await openDB(); if (screenName !== 'home') return;
  const rows = await Promise.all(ps.sort((a, b) => (b.used || b.created) - (a.used || a.created)).map(async p => {
    const mine = ls.filter(l => l.pid === p.id), n = await req(d.transaction('photos').objectStore('photos').index('pid').count(p.id));
    return { p, n, l: mine.length, un: mine.filter(l => (l.changed || 0) > (l.saved || 0)).length };
  }));
  const sp = await space(); if (screenName !== 'home') return;
  page.innerHTML = `<header class="top"><h1>Property Inspector${UJI ? '<small>Versi ujian, data berasingan</small>' : ''}</h1><button class="ib" data-a="settings" aria-label="Tetapan">${ic('more')}</button></header>
  ${newVer ? `<div class="note"><span>Versi baru sudah sedia.</span><button class="btn small" data-a="update">Kemas kini</button></div>` : ''}
  ${bip ? `<div class="note"><span>Pasang di skrin utama supaya boleh dibuka tanpa internet.</span><button class="btn small" data-a="install">Pasang</button></div>` : ''}
  ${sp && sp.free < 4e8 ? `<div class="note warn"><span>Ruang hampir penuh. Tinggal lebih kurang ${sp.shots} gambar.</span></div>` : ''}
  ${rows.length ? `<ul class="list">${rows.map(({ p, n, l, un }) => `<li><button class="item" data-a="openProj" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc([p.loc, n2(l, 'lorong'), n2(n, 'gambar')].filter(Boolean).join(', '))}</span>${n && un ? `<em>${un} lorong belum dieksport</em>` : ''}</button></li>`).join('')}</ul>`
    : `<div class="empty"><img class="logo" src="icon-192.png" alt=""><h2>Snap bebas, susun kemudian</h2><p>Cipta projek, ambil gambar rumah, dan tekan Next bila siap. Gambar disimpan dalam telefon ini.</p></div>`}
  <button class="btn wide plain ver" data-a="caraGuna"><span>Cara guna<small>Belajar sambil buat</small></span></button>
  ${'serviceWorker' in navigator ? `<button class="btn wide plain ver" data-a="semakVersi"><span>Semak versi baru${verTxt ? `<small>Versi ${esc(verTxt)}</small>` : ''}</span></button>` : ''}
  <div class="foot"><button class="btn" data-a="restore">Pulihkan sandaran</button><button class="btn yel" data-a="newProj">${ic('plus')}Projek baru</button></div>`;
}

/* ---------- projek ---------- */
function drawProj() {
  const p = S.proj, n = S.photos.filter(x => !x.del).length, bin = S.photos.filter(x => x.del).length;
  page.innerHTML = `<header class="top"><button class="ib" data-a="up" aria-label="Kembali">${ic('back')}</button><h1>${esc(p.name)}${p.loc ? `<small>${esc(p.loc)}</small>` : ''}</h1><button class="ib" data-a="projMenu" aria-label="Menu projek">${ic('more')}</button></header>
  ${blok() ? `<div class="note"><span>Pusing blok${blok().dulu ? ', mula dari belakang' : `, langkah ${blok().p + 1} dari 3`}<br>${esc(laneName(lane(blok().a)))} dan ${esc(laneName(lane(blok().b)))}</span><button class="btn small pri" data-a="blokGo">Sambung</button></div>` : ''}
  <div class="had"><label for="saat">Tanya “rumah baru?” selepas (saat)</label><div class="kira"><button data-a="saat" data-d="-1" aria-label="Kurang satu saat">−</button><input id="saat" type="number" inputmode="numeric" min="3" max="120" value="${saatTanya()}" aria-describedby="saatT"><button data-a="saat" data-d="1" aria-label="Tambah satu saat">+</button></div><p id="saatT" aria-live="polite">${saatTeks()}</p></div>
  ${S.lanes.length ? `<ul class="list">${S.lanes.map(l => { const ps = lanePhotos(l.id); return `<li class="lrow"><button class="item" data-a="shootLane" data-id="${l.id}"><b>${esc(laneName(l))}</b><span>${n2(filled(l.id).length, 'rumah')}, ${n2(ps.length, 'gambar')}</span>${unsaved(l) ? '<em>Belum dieksport</em>' : ps.length ? '<em class="ok">Sudah dieksport</em>' : ''}</button><button class="ib cam" data-a="shootLane" data-id="${l.id}" aria-label="Snap di ${esc(laneName(l))}">${ic('cam')}</button><button class="ib" data-a="laneMenu" data-id="${l.id}" aria-label="Menu ${esc(laneName(l))}">${ic('more')}</button></li>`; }).join('')}</ul>`
    : `<div class="empty"><h2>Belum ada lorong</h2><p>Tulis nama lorong sebelum turun ke tapak, atau terus snap dan isi nama kemudian.</p></div>`}
  <div class="pad"><button class="btn wide" data-a="addLanes">${ic('plus')}Tambah lorong</button>${blok() ? '' : `<button class="btn wide" data-a="blokStart">${ic('turn')}Pusing blok, untuk taman besar</button>`}${bin ? `<button class="btn wide plain" data-a="bin">Tong sampah (${bin})</button>` : ''}</div>
  <div class="foot">${n ? `<button class="btn" data-a="semak">Semak</button><button class="btn" data-a="export">Eksport</button>` : ''}<button class="btn yel" data-a="shoot">${ic('cam')}${S.lanes.length ? 'Snap' : 'Terus snap'}</button></div>`;
}
async function setSaat(n) {
  if (!Number.isFinite(n) || n <= 0) n = saatTanya(); S.proj.tanya = Math.max(3, Math.min(120, Math.round(n)));
  $('#saat').value = S.proj.tanya; $('#saatT').textContent = saatTeks(); await put('projects', S.proj);
}
page.addEventListener('change', e => { if (e.target.id === 'saat') setSaat(parseFloat(e.target.value)).catch(fail); });
page.addEventListener('keydown', e => { if (e.target.id === 'saat' && e.key === 'Enter') e.target.blur(); });
async function openProj(id) { if (!await loadProject(id)) return go('home'); undoStack = []; semakLid = null; S.free = false; S.proj.used = Date.now(); put('projects', S.proj); go('proj'); }

/* ---------- kamera ---------- */
let wake = null;
async function awake(on) { try { if (on && !wake) { wake = await navigator.wakeLock.request('screen'); wake.onrelease = () => wake = null; } else if (!on) { await wake?.release(); } } catch {} }
async function shoot(lid, hid, from) {
  const l = lane(lid) || lane(S.lid) || S.lanes.at(-1) || await newLane();
  const hs = housesOf(l.id); S.lid = l.id;
  S.hid = (house(hid)?.lid === l.id && hid) || (house(S.hid)?.lid === l.id && S.hid) || (house(P.last?.[l.id])?.lid === l.id && P.last[l.id]) || hs.at(-1)?.id || (await newHouse(l.id)).id;
  S.sel = null; if (from) camFrom = from; go('cam');
}
async function camOpen() {
  const E = $('#cerr'); awake(true); cerahTutup();
  kerjaMula(); try { await camStart(); E.hidden = true; $('#bTorch').hidden = !K.caps?.torch; drawZoom(); camLaras(); cariLensa().then(drawZoom).catch(() => {}); }
  catch (e) {
    const t = e.name === 'NotAllowedError' ? 'Kamera belum dibenarkan. Tekan ikon di sebelah alamat laman atau buka Tetapan app, benarkan Kamera, kemudian cuba lagi.' : e.name === 'NotReadableError' ? 'Kamera sedang digunakan oleh app lain. Tutup app itu, kemudian cuba lagi.' : 'Kamera langsung tidak dapat dibuka di sini.';
    E.innerHTML = `<p>${t}</p><button class="btn yel" data-a="native">${ic('phone')}Guna kamera telefon</button><button class="btn" data-a="retryCam">Cuba lagi</button>`; E.hidden = false;
  }
}
document.addEventListener('visibilitychange', () => { if (screenName !== 'cam') return; if (document.hidden) { camStop(); } else camOpen(); });
// Butang yang paling hampir dengan zum semasa menunjukkan nilai sebenar, contohnya 1.6×.
const drawZoom = () => { const a = zoomSteps(), kini = zumKini(), near = a.filter(z => z <= kini + .04).at(-1) ?? a[0]; $('#zoom').innerHTML = a.map(z => `<button data-a="zoom" data-z="${z}" class="${z === near ? 'on' : ''}">${z === near ? Math.round(kini * 10) / 10 : z}×</button>`).join(''); };
// Slider zum: muncul bila zum bermula, hilang 2 saat selepas dilepaskan. Skala log supaya gerakan terasa sekata.
let zsHeld = false;
function showSlider() {
  const lo = minZoom(), hi = maxZoom(), e = $('#zs'); if (hi <= lo) return;
  $('#zsv').textContent = (Math.round(zumKini() * 10) / 10) + '×'; if (!zsHeld) $('#zsr').value = 1000 * Math.log(K.zoom / lo) / Math.log(hi / lo);
  e.classList.add('on'); clearTimeout(showSlider.t); if (!zsHeld) showSlider.t = setTimeout(() => e.classList.remove('on'), 2000);
}
async function pilihZum(z) {
  const lebar = z < 1 && !!K.lensa && !(K.hw && !K.wide && K.caps.zoom.min < 1);
  if (lebar !== K.wide) { cerahTutup(); const ok = await tukarLensa(lebar); if (screenName !== 'cam' || !K.track) return; $('#bTorch').hidden = !K.caps?.torch; $('#bTorch').classList.remove('on'); drawZoom(); if (!ok) return lebar && toast('Lensa lebar tidak dapat dibuka', true); if (lebar) return; }
  return zoomSoon(K.wide ? z * 2 : z, zoomed);
}
const zoomed = () => { drawZoom(); showSlider(); };
$('#zsr').addEventListener('input', e => zoomSoon(minZoom() * (maxZoom() / minZoom()) ** (e.target.value / 1000), zoomed));
$('#zsr').addEventListener('pointerdown', () => { zsHeld = true; showSlider(); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (zsHeld) { zsHeld = false; showSlider(); } });
camPinch($('#vf'), zoomed);
/* ---------- cerah ---------- */
// Tekan pada gambar untuk keluarkan matahari, kemudian seret ke atas atau ke bawah. Arah ikut cara telefon dipegang.
let cerahT = 0, cerahK = '';
const cerahAda = () => !$('#sun').hidden, sudut = () => -K.tilt * Math.PI / 180;
const cerahLukis = () => { $('#sun i').style.top = (50 - K.ev * 38) + '%'; $('#sun').classList.toggle('ubah', !!K.ev); clearTimeout(cerahT); cerahT = setTimeout(cerahTutup, 3000); };
function cerahTutup() { clearTimeout(cerahT); $('#sun').hidden = $('#fx').hidden = true; }
// Rumah seterusnya bermula dengan cahaya automatik semula.
function cerahSifar() { cerahTutup(); if (K.track && K.ev) cerahkan(0); if (K.track && K.fokus) { K.fokus = false; fokusDi(.5, .5); } }
function cerahBuka(x, y, w, h) {
  const r = sudut(), c = Math.cos(r), s = Math.sin(r), muat = q => Math.max(30, Math.min(w - 30, x + c * 62 * q)) === x + c * 62 * q && Math.max(30, Math.min(h - 30, y + s * 62 * q)) === y + s * 62 * q, q = muat(1) ? 1 : -1, e = $('#sun');
  const hx = Math.abs(s) * 75 + Math.abs(c) * 26, hy = Math.abs(c) * 75 + Math.abs(s) * 26, had = (v, a, m) => Math.max(a, Math.min(m - a, v));
  e.style.left = had(x + c * 62 * q, hx, w) + 'px'; e.style.top = had(y + s * 62 * q, hy, h) + 'px'; e.style.rotate = -K.tilt + 'deg'; e.hidden = false; cerahLukis();
}
(() => {
  const vf = $('#vf'), pt = new Set(); let a = null;
  vf.addEventListener('pointerdown', e => { if (e.target.closest('button,#zs,#cerr')) return; pt.add(e.pointerId); a = pt.size === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, ev: K.ev, seret: false } : null; });
  vf.addEventListener('pointermove', e => {
    if (!a || !pt.has(e.pointerId) || !cerahAda()) return; const r = sudut(), dx = e.clientX - a.x, dy = e.clientY - a.y, naik = dx * Math.sin(r) - dy * Math.cos(r);
    if (!a.seret) { if (Math.abs(naik) < 10) return; a.seret = true; try { vf.setPointerCapture(e.pointerId); } catch {} } cerahkan(a.ev + naik / 110); cerahLukis();
  });
  vf.addEventListener('pointerup', e => {
    const s = a; pt.delete(e.pointerId); a = null; if (!s || s.seret || e.timeStamp - s.t > 500 || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12 || !K.track) return;
    const b = vf.getBoundingClientRect(), v = $('#vid'), k = Math.min(b.width / v.videoWidth, b.height / v.videoHeight), x = e.clientX - b.left, y = e.clientY - b.top;
    const nx = (x - b.width / 2) / (v.videoWidth * k) + .5, ny = (y - b.height / 2) / (v.videoHeight * k) + .5; if (!(nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1)) return; // jalur hitam di tepi gambar
    cerahBuka(x, y, b.width, b.height); const kotak = $('#fx');
    fokusDi(nx, ny).then(ok => { if (!ok || !cerahAda()) return; K.fokus = true; kotak.style.left = x + 'px'; kotak.style.top = y + 'px'; kotak.hidden = false; }); // kotak hanya ditunjuk jika Chrome menerima arahan fokus
  });
  for (const t of ['pointercancel', 'pointerleave']) vf.addEventListener(t, e => { pt.delete(e.pointerId); a = null; });
})();
const setBig = () => { const on = P.big !== false; cam.classList.toggle('large', on); $('#bBig').innerHTML = ic(on ? 'less' : 'full'); $('#bBig').setAttribute('aria-label', on ? 'Tunjuk semua kawalan' : 'Besarkan kamera'); };
const plateHTML = h => `<span class="pu">${esc(houseName(h))}</span>`;
function drawCam() {
  const l = lane(S.lid); if (l && !house(S.hid)) S.hid = housesOf(l.id)[0]?.id; const h = house(S.hid); if (!l || !h) return; setBig(); drawBlok(); if (cerahK !== S.lid + S.hid) { cerahK = S.lid + S.hid; cerahSifar(); }
  const hs = housesOf(l.id), i = hs.indexOf(h), ps = photosOf(h.id);
  if (!ps.some(p => p.id === S.sel)) S.sel = ps.at(-1)?.id || null;
  const cur = ps.find(p => p.id === S.sel), last = cur && cur === ps.at(-1);
  $('#laneBtn').innerHTML = `<b>${esc(laneName(l))}</b>${ic('down')}`;
  $('#plate').innerHTML = plateHTML(h); $('#plate').classList.toggle('auto', h.auto); $('#plate').classList.toggle('word', !h.no || houseName(h).length > 5);
  $('#laneChip').innerHTML = `<span>${esc(laneName(l))}</span>${ic('down')}`;
  // Barisan nombor: bilangan gambar ditulis di bawah nombor rumah.
  // Hanya butang yang berubah dilukis semula, supaya lorong panjang tidak menjadi lambat.
  const got = kiraRumah(), hb = $('#hbar'), same = hb.children.length === hs.length && hs.every((x, j) => hb.children[j].dataset.id === x.id);
  const html = hs.map((x, j) => { const g = got.get(x.id); return `<button data-a="goH" data-id="${x.id}" class="${x === h ? 'on' : ''}${x.auto ? ' auto' : ''}" aria-label="${esc(x.no || 'Rumah ' + (j + 1))}, ${g ? n2(g.n, 'gambar') : 'kosong'}"><span class="pu"><b>${esc(x.no || j + 1)}</b><small>${g ? n2(g.n, 'gbr') : 'kosong'}</small></span></button>`; });
  if (same) html.forEach((x, j) => { if (hb.children[j].src0 !== x) { hb.children[j].outerHTML = x; hb.children[j].src0 = x; } }); else { hb.innerHTML = html.join(''); html.forEach((x, j) => hb.children[j].src0 = x); }
  const key = l.id + h.id + hs.length + innerWidth, on = hb.children[i]; if (on && hb.key !== key) { hb.key = key; hb.scrollLeft = on.offsetLeft - (hb.clientWidth - on.offsetWidth) / 2; }
  $('#strip').innerHTML = ps.length ? ps.map(p => `<button class="th${p.id === S.sel ? ' on' : ''}" data-a="thumb" data-id="${p.id}" aria-label="Gambar ${esc(p.label || 'belum label')}"><img data-p="${p.id}" src="${thumbURL(p) || KOSONG}" alt="">${p.label ? `<i>${p.label}</i>` : ''}</button>`).join('') : '';
  $('#strip .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('#labCap').textContent = !cur ? 'Label gambar' : last ? 'Tanda gambar terakhir' : 'Tanda gambar yang dipilih';
  $('#labels').innerHTML = LABELS.map(x => `<button data-a="label" data-l="${x}" ${cur ? '' : 'disabled'} class="${cur?.label === x ? 'on' : ''}" aria-pressed="${cur?.label === x}"><span class="pu">${x}</span></button>`).join('');
  const bk = depanSesi(); $('#bUndo').disabled = !undoStack.length; $('#bNext').innerHTML = `<span class="pu"><b>Next</b>${esc((nb => nb ? houseName(nb) : bk ? 'Rumah baru' : 'Rumah ' + (hs.length + 1))(bk ? berikutB(bk) : hs[i + 1]))}</span>`; $('#bNext').classList.toggle('hot', ps.some(p => !bk || sisi(p) === 'A'));
  drawSaving(); saveP({ lid: S.lid, hid: S.hid, last: { ...P.last, [S.lid]: S.hid } });
}
const drawSaving = () => { const e = $('#saving'); e.hidden = !pending; e.textContent = `Menyimpan ${pending}`; };
const KOSONG = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const undoable = (txt, fn) => { undoStack.push({ txt, fn }); if (undoStack.length > 40) undoStack.shift(); };

addEventListener('resize', () => { if (screenName === 'cam') $('#strip .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
let lastT = 0;
// Gambar dari lorong belakang terus berlabel Belakang. Label lain dipilih oleh staff.
function keep(src, hid, t = Date.now(), m = '') {
  const p = { id: uid(), pid: S.proj.id, hid, label: m === 'B' ? 'Belakang' : '', m, t, w: src.w || src.width, h: src.h || src.height, del: 0 }, lid = house(hid).lid;
  S.photos.push(p); S.sel = p.id; pending++;
  p.saving = (async () => {
    try { const r = await encode(src, th => { p.thumb = th; document.querySelectorAll(`img[data-p="${p.id}"]`).forEach(i => i.src = thumbURL(p)); }); p.w = r.w; p.h = r.h; await addPhoto(p, r.full); await touch(lid); return true; }
    catch (e) { p.failed = true; S.photos = S.photos.filter(x => x !== p); fail(e, 'GAMBAR TIDAK DISIMPAN'); navigator.vibrate?.([200, 100, 200]); return false; }
    finally { pending--; if (screenName === 'cam') p.failed ? drawCam() : drawSaving(); }
  })();
  return p;
}
const sisiKini = () => { const b = inBlok() || inSolo(); return !b || S.free ? '' : b.p === 1 ? 'B' : 'A'; };
let shots = 0;
let snapT = 0;
async function snap() {
  if (performance.now() - snapT < 700) return; // tekan bertubi-tubi dikira satu
  if (pending >= 5) return toast('Tunggu sekejap, gambar sedang disimpan');
  const c = grab(); if (!c) return toast('Kamera belum sedia'); snapT = performance.now();
  const tanya = photosOf(S.hid).some(p => !depanSesi() || sisi(p) === 'A') && curiga(); // gambar belakang yang sudah ada tidak dikira
  masaSifar();
  navigator.vibrate?.(25); const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  const p = keep(c, S.hid, lastT = Math.max(Date.now(), lastT + 1), sisiKini());
  undoable('Gambar dibuang ke tong sampah', () => trash([p])); drawCam();
  if (tanya && await tanyaRumah(p, houseName(house(S.hid)))) await rumahBaru(p);
  if (++shots % 10 === 1) { const s = await space(); if (s && s.shots < 150) toast(`Ruang hampir penuh. Tinggal lebih kurang ${s.shots} gambar.`, true); }
}
/* ---------- terlupa Next ---------- */
// App bertanya hanya jika rumah ini sudah ada gambar dan masa yang diisi sudah berlalu sejak gambar terakhir.
let akhirT = 0;
const masaSifar = () => { akhirT = Date.now(); };
// Had soalan dalam saat, diisi sendiri bagi setiap projek (proj.tanya). Projek lama menyimpan 'cepat' atau 'lambat'.
const saatTanya = () => { const t = S.proj?.tanya; return typeof t === 'number' ? t : { cepat: 5, lambat: 20 }[t] || 8; };
const saatTeks = () => `App tanya jika gambar seterusnya di rumah yang sama diambil selepas ${saatTanya()} saat.`;
const curiga = () => Date.now() - akhirT >= saatTanya() * 1000;
async function tanyaRumah(p, nama) {
  const lama = photosOf(p.hid).filter(x => x !== p && sisi(x) === sisi(p)).at(-1), img = x => `<img data-p="${x.id}" src="${thumbURL(x) || KOSONG}" alt="">`;
  for (;;) {
    const w = sheet(`<h2>Gambar baru ini rumah mana?</h2><div class="dua"><figure>${lama ? img(lama) : ''}<figcaption>Tadi, ${esc(nama)}</figcaption></figure><figure>${img(p)}<figcaption>Baru disnap</figcaption></figure></div><button class="btn wide hotb" data-v="baru" disabled>Rumah baru</button><button class="btn wide" data-v="masih" disabled>Masih ${esc(nama)}</button>`);
    dlg.dataset.busy = 1; dlg.classList.add('atas'); setTimeout(() => dlg.querySelectorAll('.btn').forEach(b => b.disabled = false), 500); // supaya jari yang masih menekan Snap tidak terjawab
    const v = await w; dlg.classList.remove('atas'); if (v === 'baru') return true;
    if (v === 'masih') { masaSifar(); return false; }
    if (screenName !== 'cam' || $('#other')) return false; // wajib dijawab, kecuali kamera sudah ditutup
  }
}
// Pindah ke rumah berikutnya serta-merta, sebelum storan siap, supaya snap yang laju tidak masuk rumah lama.
function maju() {
  const d = depanSesi(); if (d) { S.sel = null; masaSifar(); return majuDepan(d); }
  const hs = housesOf(S.lid), i = hs.findIndex(h => h.id === S.hid); S.sel = null; masaSifar();
  if (i < hs.length - 1) { S.hid = hs[i + 1].id; return null; }
  const w = newHouse(S.lid), h = S.houses.at(-1); S.hid = h.id; w.catch(e => fail(e)); return h;
}
async function rumahBaru(p) {
  const was = p.hid, h = maju(), to = S.hid; p.hid = to; S.sel = p.id; drawCam();
  undoable('Gambar kembali ke rumah tadi', async () => { p.hid = was; await putPhotos([p]); if (h && !S.photos.some(x => x.hid === h.id)) await removeHouses([h.id]); S.hid = was; });
  await putPhotos([p]); toast(`Dipindah ke ${houseName(house(to))}`);
}
let nextT = 0;
async function nextH() {
  if (performance.now() - nextT < 400) return; nextT = performance.now();
  const was = S.hid, lid = S.lid, b = depanSesi(), h = maju(); navigator.vibrate?.(15); drawCam();
  if (h) { undoable('Kembali ke rumah sebelum', async () => { if (!S.photos.some(p => p.hid === h.id)) await removeHouses([h.id]); S.lid = house(was)?.lid || lid; S.hid = was; }); if (b && !b.gap) toast(`Lebih daripada ${housesOf(lid).length - 1} rumah di lorong belakang. Jika sudah habis, tekan Siap.`); }
}
async function trash(list, on = 1) { list.forEach(p => p.del = on ? Date.now() : 0); await putPhotos(list); for (const l of new Set(list.map(p => house(p.hid)?.lid))) await touch(l); }
const touchOf = async (list, more = []) => { for (const x of new Set([...list.map(p => house(p.hid)?.lid), ...more])) await touch(x); };
async function setLabel(list, l) { list.forEach(p => p.label = l); await putPhotos(list); for (const x of new Set(list.map(p => house(p.hid)?.lid))) await touch(x); }

async function numSheet(h, title = 'Nombor rumah') {
  let v = h.no, fresh = true; const inp = () => $('#num');
  const p = sheet(`<h2>${esc(title)}</h2><p class="hint">Tidak wajib. Kosongkan untuk kekal ${esc(h.no ? 'ikut turutan' : houseName(h))}.</p><input id="num" class="numin" value="${esc(v)}" placeholder="${esc(houseName(h))}" inputmode="none" autocomplete="off" aria-label="Nombor rumah">
  <div class="keys">${['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', '-', 'abc', '0', 'del', 'clr'].map(k => `<button data-k="k${k}">${{ abc: 'ABC', del: 'Padam', clr: 'Kosong' }[k] || k}</button>`).join('')}</div>
  <label>Catatan<input id="nnote" value="${esc(h.note)}" placeholder="Cth: tiada orang, pagar berkunci" autocomplete="off"></label>
  <button class="btn wide plain" data-v="ins">Simpan dan sisip rumah selepas ini</button>
  <div class="row"><button class="btn" data-v="">Batal</button><button class="btn pri" data-v="ok">Simpan</button></div>`, k => {
    const i = inp(), c = k.slice(1);
    if (c === 'abc') { i.inputMode = 'text'; i.blur(); i.focus(); fresh = false; return; }
    if (c === 'clr') i.value = ''; else if (c === 'del') i.value = i.value.slice(0, -1); else i.value = (fresh && /\d/.test(c) ? '' : i.value) + c;
    fresh = false;
  });
  const r = await p; if (!r) return false;
  const no = inp().value.trim().slice(0, 30), l = lane(h.lid);
  if (no !== h.no || h.auto) { h.no = no; h.auto = false; } h.note = $('#nnote').value.trim();
  await put('houses', h); await touch(l.id);
  if (h.no && housesOf(l.id).some(x => x !== h && x.no.toLowerCase() === h.no.toLowerCase())) toast(`Nombor ${h.no} sudah ada di lorong ini. Semak semula.`, true);
  if (r === 'ins') { const n = await newHouse(l.id, h); S.hid = n.id; S.sel = null; }
  return true;
}
const plates = (lid, cur) => `<div class="plates">${housesOf(lid).map(h => `<button class="pl" data-v="${h.id}"><span class="plate mini${h.auto ? ' auto' : ''}${h.no ? '' : ' word'}${h.id === cur ? ' cur' : ''}">${plateHTML(h)}</span><small>${n2(photosOf(h.id).length, 'gambar')}</small></button>`).join('')}</div>`;
async function lanePick() {
  const v = await sheet(`<h2>Tukar lorong</h2><ul class="list in">${S.lanes.map(l => `<li><button class="item${l.id === S.lid ? ' cur' : ''}" data-v="${l.id}"><b>${esc(laneName(l))}</b><span>${n2(filled(l.id).length, 'rumah')}</span></button></li>`).join('')}</ul><div class="row"><button class="btn" data-v="ren">Tukar nama ini</button><button class="btn pri" data-v="new">Lorong baru</button></div>${blok() ? '' : '<button class="btn wide" data-v="blok">Pusing blok, untuk taman besar</button>'}`);
  if (v === 'blok') return blokStart();
  if (v === 'ren') return renameLane(lane(S.lid)).then(drawCam);
  if (v === 'new') { const f = await form('Lorong baru', [{ k: 'n', l: 'Nama lorong', ph: 'Cth: Jalan Melati 3', v: '' }], 'Tambah'); if (!f) return; const l = await newLane(f.n); S.hid = null; return shoot(l.id); }
  if (v) { S.hid = null; S.free = false; shoot(v); }
}
async function renameLane(l) { const f = await form('Nama lorong', [{ k: 'n', l: 'Nama lorong', ph: 'Cth: Jalan Melati 3', v: l.name }]); if (f) { l.name = f.n; await touch(l.id); } }
// Pilih destinasi gambar: rumah sedia ada atau rumah baru.
async function moveTo(list) {
  moveLid = house(list[0].hid).lid;
  const v = await sheet(`<h2>Pindah ${n2(list.length, 'gambar')}</h2><label>Lorong<select id="mvl">${S.lanes.map(l => `<option value="${l.id}" ${l.id === moveLid ? 'selected' : ''}>${esc(laneName(l))}</option>`).join('')}</select></label><button class="btn wide pri" data-v="new">Ke rumah baru di hujung lorong</button><button class="btn wide" data-v="aft">Ke rumah baru selepas ${esc(houseName(house(list[0].hid)))}</button>${plates(moveLid)}`);
  if (!v) return false;
  const h = v === 'aft' ? await newHouse(house(list[0].hid).lid, house(list[0].hid)) : v === 'new' ? await newHouse(moveLid) : house(v), old = list.map(p => p.hid);
  if (!h) return false; list.forEach(p => p.hid = h.id); await putPhotos(list);
  for (const x of new Set([...old.map(i => house(i)?.lid), h.lid])) await touch(x);
  undoable('Gambar dipindah semula', async () => { list.forEach((p, i) => p.hid = old[i]); await putPhotos(list); await touchOf(list, [h.lid]); });
  toast(`Dipindah ke ${houseName(h)}`); return true;
}
dlg.addEventListener('change', e => { if (e.target.id === 'mvl') { const lid = e.target.value; dlg.querySelector('.plates').outerHTML = plates(lid); moveLid = lid; } });
let moveLid = null;

/* ---------- import ---------- */
async function importFiles(files, own, nat) {
  files = [...files]; if (!files.length) return; const hid0 = S.hid, lid0 = S.lid, pid0 = S.proj.id, same = () => S.proj?.id === pid0; let groups = [files.map(f => ({ f }))];
  if (files.length > 1) {
    toast('Membaca masa gambar'); const ts = []; for (const f of files) ts.push({ f, t: await shotTime(f) }); ts.sort((a, b) => a.t - b.t);
    let gap = 30; const cut = g => ts.reduce((a, x, i) => { if (!i || x.t - ts[i - 1].t > g * 1000) a.push([]); a.at(-1).push(x); return a; }, []);
    const cap = () => { $('#gapN').textContent = `Lebih ${gap} saat antara gambar dikira rumah lain: jadi ${n2(cut(gap).length, 'rumah')}.`; };
    const p = sheet(`<h2>Import ${files.length} gambar</h2><button class="btn wide pri" data-v="one">Semua ke ${esc(houseName(house(hid0)))}</button><p class="cap" id="gapN"></p><input type="range" id="gap" min="5" max="180" step="5" value="30" aria-label="Jarak masa"><button class="btn wide" data-v="split">Asingkan ikut jarak masa</button><p class="hint">Gambar yang tersilap kumpulan boleh dipindah di Semak.</p>`);
    cap(); $('#gap').oninput = e => { gap = +e.target.value; cap(); };
    const v = await p; if (!v) return; groups = v === 'split' ? cut(gap) : [ts];
  }
  // Lorong dan projek asal dikunci, jadi gambar tidak tersasar jika skrin ditukar semasa import.
  let ok = 0, bad = 0, hid = hid0, i = 0; const bar = files.length > 1 ? progress('Memasukkan gambar', files.length) : null, halt = () => !same() || bar?.stop();
  for (const g of groups) {
    if (halt()) break;
    if (i++) hid = (await newHouse(lid0)).id; else if (groups.length > 1 && photosOf(hid).length) hid = (await newHouse(lid0)).id;
    for (const x of g) { if (halt()) break; try { const c = await fileCanvas(x.f); if (!same()) break; const p = keep(c, hid, x.t || Date.now(), nat ? sisiKini() : ''); (await p.saving) ? ok++ : bad++; if (own) undoable('Gambar dibuang ke tong sampah', () => trash([p])); } catch { bad++; } bar?.tick(); }
  }
  const cut = files.length - ok - bad; bar?.end(); if (same() && S.lid === lid0 && house(hid)) S.hid = hid; if (screenName === 'cam') drawCam();
  if (cut) toast(`Import berhenti. ${ok} gambar masuk, ${cut} belum.`, true); else if (bad) toast(`${bad} gambar tidak dapat dibaca. ${ok} berjaya.`, true); else if (files.length > 1) toast(`${ok} gambar dimasukkan`);
}
$('#fGal').onchange = $('#fNat').onchange = async e => { const f = [...e.target.files], nat = e.target.id === 'fNat'; e.target.value = ''; if (nat && natCb) return blokNative(f[0]); await importFiles(f, 1, nat); };
$('#fNat').addEventListener('cancel', () => natCb = null);
$('#fRes').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const b = await readBackup(f), ps = await all('projects'), here = ps.some(p => p.id === b.d.proj.id), others = ps.filter(p => p.id !== b.d.proj.id);
    const v = await sheet(`<h2>${esc(b.d.proj.name)}</h2><p>${b.d.photos.length} gambar, disimpan pada ${new Date(b.d.at).toLocaleString('ms-MY')}.</p><button class="btn wide pri" data-v="own">${here ? 'Pulihkan gambar yang tiada' : 'Pulihkan sebagai projek'}</button>${others.length ? `<p class="cap">Atau gabungkan ke projek sedia ada</p>${others.map(p => `<button class="btn wide" data-v="${p.id}">${esc(p.name)}</button>`).join('')}` : ''}`);
    if (!v) return; const bar = progress('Memulihkan', b.d.photos.length), r = await restore(b, v === 'own' ? null : v, bar.tick); bar.end(); await openProj(r.pid); toast(`${r.added} gambar dipulihkan${r.bad ? `. ${r.bad} gambar rosak dan tidak dapat dipulihkan` : ''}`, r.bad);
  } catch (x) { if (dlg.open) dlg.close(); fail(x, 'Sandaran tidak dapat dibaca'); }
};

/* ---------- semak ---------- */
const pickFoot = () => `<div class="foot col"><p>${pick.size ? `${pick.size} dipilih. Tanda sebagai:` : 'Tekan gambar yang mahu ditanda'}</p><div class="labels">${LABELS.map(x => `<button data-a="bulk" data-l="${x}" ${pick.size ? '' : 'disabled'}>${x}</button>`).join('')}</div><div class="row"><button class="btn" data-a="bulkMove" ${pick.size ? '' : 'disabled'}>${ic('move')}Pindah</button><button class="btn" data-a="bulkDel" ${pick.size ? '' : 'disabled'}>${ic('bin')}Buang</button><button class="btn" data-a="undo" ${undoStack.length ? '' : 'disabled'}>${ic('undo')}Undo</button></div></div>`;
const chosen = () => S.photos.filter(p => pick?.has(p.id));
const belumB = () => S.photos.filter(p => p.m === 'B' && !p.label && !p.del); // gambar lama, sebelum label automatik
function drawSemak() {
  const ls = S.lanes.filter(l => lanePhotos(l.id).length); if (!ls.some(l => l.id === semakLid)) semakLid = ls[0]?.id;
  const l = lane(semakLid), hs = l ? filled(l.id) : [], bare = l ? lanePhotos(l.id).filter(p => !p.label).length : 0, y = scrollY;
  const dup = new Set(hs.map(h => h.no.toLowerCase()).filter((x, i, a) => x && a.indexOf(x) !== i));
  if (!bare) onlyBare = false;
  page.innerHTML = `<header class="top"><button class="ib" data-a="up" aria-label="Kembali">${ic('back')}</button><h1>Semak<small>${esc(S.proj.name)}</small></h1><button class="btn small ${pick ? 'pri' : ''}" data-a="pickMode">${pick ? 'Selesai' : 'Pilih'}</button></header>
  ${ls.length > 1 ? `<nav class="tabs">${ls.map(x => `<button data-a="semakLane" data-id="${x.id}" class="${x.id === semakLid ? 'on' : ''}">${esc(laneName(x))}</button>`).join('')}</nav>` : ''}
  ${l ? `<div class="sum"><p><b>${n2(hs.length, 'rumah')}</b>, ${n2(lanePhotos(l.id).length, 'gambar')}</p>${bare ? `<button class="btn small ${onlyBare ? 'pri' : ''}" data-a="onlyBare">${bare} belum label</button>` : '<p class="okt">Semua sudah dilabel</p>'}</div>
  ${belumB().length ? `<div class="note"><span>${n2(belumB().length, 'gambar')} dari lorong belakang belum berlabel.</span><button class="btn small" data-a="labelB">Label Belakang</button></div>` : ''}
  ${hs.map(h => { const ps = photosOf(h.id), sh = onlyBare ? ps.filter(p => !p.label) : ps; if (!sh.length) return ''; return `<section class="hs"><div class="hh"><button class="plate mini${h.auto ? ' auto' : ''}${h.no ? '' : ' word'}" data-a="numHouse" data-id="${h.id}" aria-label="Tukar nombor ${esc(houseName(h))}">${plateHTML(h)}</button><ul>${LABELS.map(x => { const n = ps.filter(p => p.label === x).length; return `<li class="${n ? '' : 'nil'}">${x} <b>${n || '–'}</b></li>`; }).join('')}</ul>${pick ? `<button class="btn small" data-a="pickHouse" data-id="${h.id}">Semua</button>` : `<button class="ib" data-a="shootHouse" data-id="${h.id}" aria-label="Tambah gambar ${esc(houseName(h))}">${ic('cam')}</button>`}</div>
  ${h.bskip || dup.has(h.no.toLowerCase()) || h.note ? `<p class="hn">${[dup.has(h.no.toLowerCase()) && '<strong>Nombor ini berulang</strong>', h.bskip && !adaB(h) && `Belakang: ${statusB(h).toLowerCase()}`, esc(h.note)].filter(Boolean).join('. ')}${buktiOf(h).map(p => ` <button class="lnk" data-a="thumbBig" data-id="${p.id}">Lihat bukti</button>`).join('')}</p>` : ''}
  <div class="grid">${sh.map(p => `<button class="th${pick?.has(p.id) ? ' on' : ''}" data-a="gthumb" data-id="${p.id}" aria-label="Gambar ${p.label || 'belum label'}"><img loading="lazy" src="${thumbURL(p)}" alt=""><i class="${p.label ? '' : 'none'}">${p.label || '?'}</i></button>`).join('')}</div></section>`; }).join('')}` : '<div class="empty"><h2>Belum ada gambar</h2><p>Snap dahulu, kemudian semak di sini.</p></div>'}
  ${pick ? pickFoot()
    : `<div class="foot">${undoStack.length ? `<button class="btn" data-a="undo">${ic('undo')}Undo</button>` : ''}<button class="btn" data-a="export">Eksport</button><button class="btn yel" data-a="shootSemak">${ic('cam')}Snap</button></div>`}`;
  scrollTo(0, y);
}

/* ---------- lihat gambar ---------- */
let vu = null, vid = null;
async function openView(id) {
  vid = id; const p = S.photos.find(x => x.id === id); if (!p) return view.close();
  const ps = photosOf(p.hid), i = ps.indexOf(p); await p.saving; const b = await get('full', id); if (vid !== id) return; if (vu) URL.revokeObjectURL(vu); vu = b && URL.createObjectURL(b);
  view.innerHTML = `<header><button class="ib" data-a="vclose" aria-label="Tutup">${ic('x')}</button><p><b>${esc(houseName(house(p.hid)))}</b><span>${new Date(p.t).toLocaleString('ms-MY', { dateStyle: 'medium', timeStyle: 'short' })}</span></p><span>${i + 1}/${ps.length}</span></header><div class="big">${vu ? `<img src="${vu}" alt="Gambar ${esc(p.label)}">` : '<p>Gambar tidak dapat dibaca.</p>'}<button class="ib l" data-a="vgo" data-id="${ps[i - 1]?.id || ''}" ${i ? '' : 'disabled'} aria-label="Sebelum">${ic('back')}</button><button class="ib r" data-a="vgo" data-id="${ps[i + 1]?.id || ''}" ${ps[i + 1] ? '' : 'disabled'} aria-label="Selepas">${ic('fwd')}</button></div><div class="labels">${LABELS.map(x => `<button data-a="vlabel" data-l="${x}" class="${p.label === x ? 'on' : ''}">${x}</button>`).join('')}</div><div class="row"><button class="btn" data-a="vturn">${ic('turn')}Pusing</button><button class="btn" data-a="vmove">${ic('move')}Pindah</button><button class="btn" data-a="vdel">${ic('bin')}Buang</button></div>`;
  zoomImg(view.querySelector('.big')); if (!view.open) { view.showModal(); arm(); }
}
view.onclose = () => { vid = null; if (vu) URL.revokeObjectURL(vu); vu = null; view.innerHTML = ''; screenName === 'cam' ? drawCam() : draw(); };
// GUI dikunci daripada zum, jadi gambar ada zum sendiri: cubit, seret, atau ketuk dua kali.
function zoomImg(box) {
  const im = box.querySelector('img'); if (!im) return; const pt = new Map(); let s = 1, x = 0, y = 0, tap = 0;
  const set = () => { const mx = box.clientWidth * (s - 1) / 2, my = box.clientHeight * (s - 1) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); im.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
  const mid = () => { const a = [...pt.values()], r = box.getBoundingClientRect(); return { x: a.reduce((t, p) => t + p.x, 0) / a.length - r.x - r.width / 2, y: a.reduce((t, p) => t + p.y, 0) / a.length - r.y - r.height / 2, d: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }; };
  const to = (n, m) => { n = Math.max(1, Math.min(6, n)); x = m.x - (m.x - x) * n / s; y = m.y - (m.y - y) * n / s; s = n; };
  box.onpointerdown = e => { if (e.target.closest('button')) return; pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pt.size === 1) { if (e.timeStamp - tap < 300) { to(s > 1 ? 1 : 2.5, mid()); set(); tap = 0; } else tap = e.timeStamp; } else tap = 0; };
  box.onpointermove = e => { if (!pt.has(e.pointerId)) return; const a = mid(); pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); const b = mid(); x += b.x - a.x; y += b.y - a.y; if (a.d) to(s * b.d / a.d, b); set(); };
  box.onpointerup = box.onpointercancel = box.onpointerleave = e => pt.delete(e.pointerId);
}
async function turn(p) {
  const bm = await createImageBitmap(await get('full', p.id)), c = drawTo(bm, bm.width, bm.height, 1, 90, 1e5); bm.close();
  const [f, t] = await Promise.all([toBlob(c, .92), toBlob(smallOf(c), .75)]);
  const n = { w: c.width, h: c.height, thumb: t }; await addPhoto({ ...p, ...n }, f); Object.assign(p, n, { url: null }); await touch(house(p.hid).lid); openView(p.id);
}

/* ---------- tong sampah ---------- */
function drawBin() {
  const b = S.photos.filter(p => p.del).sort((a, b) => b.del - a.del);
  page.innerHTML = `<header class="top"><button class="ib" data-a="up" aria-label="Kembali">${ic('back')}</button><h1>Tong sampah</h1></header><p class="pad">${b.length ? 'Tekan gambar untuk memulihkannya ke rumah asal.' : 'Tong sampah kosong.'}</p><div class="grid pad">${b.map(p => `<button class="th" data-a="unbin" data-id="${p.id}" aria-label="Pulihkan gambar"><img loading="lazy" src="${thumbURL(p)}" alt=""><i>${esc(house(p.hid) ? houseName(house(p.hid)) : '')}</i></button>`).join('')}</div>${b.length ? '<div class="foot"><button class="btn red" data-a="emptyBin">Padam semua terus</button></div>' : ''}`;
}

/* ---------- eksport ---------- */
function progress(t, n) {
  let i = 0, stop = false; sheet(`<h2>${esc(t)}</h2><progress id="pg" max="${n || 1}" value="0"></progress><p id="pgt">0 dari ${n}</p><button class="btn wide" data-v="">Batal</button>`).then(() => stop = true); dlg.dataset.busy = 1;
  return { tick: () => { i++; if ($('#pg')) { $('#pg').value = i; $('#pgt').textContent = `${i} dari ${n}`; } }, stop: () => stop, end: () => { if ($('#pg')) dlg.close(); } };
}
const mb = b => b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.ceil(b / 1e3) + ' KB';
function saveFile(f) { const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000); }
// Status besar dalam helaian: sedang berjalan, siap atau gagal. Pengguna mesti sentiasa nampak hasil butang yang ditekan.
function status(kind, title, text = '', n = 0, max = 0) {
  const e = $('#dst'); if (!e) return;
  const g = e.querySelector('progress');
  if (kind === 'run' && max && g) { e.querySelector('b').textContent = title; e.querySelector('p').textContent = text; g.max = max; g.value = n; return; }
  e.className = 'stat ' + kind; e.hidden = false;
  e.innerHTML = `${kind === 'run' ? '<i class="spin"></i>' : ic(kind === 'ok' ? 'ok' : 'x')}<div><b>${esc(title)}</b><p>${esc(text)}</p>${kind === 'run' && max ? `<progress max="${max}" value="${n}"></progress>` : ''}</div>`;
  if (kind !== 'run') navigator.vibrate?.(kind === 'ok' ? 40 : [80, 60, 80]); e.scrollIntoView({ block: 'nearest' });
}
function rowDone(i, msg, btn, txt) { const r = dlg.querySelector(`[data-r="${i}"]`); if (!r) return; r.classList.add('done'); r.querySelector('em').textContent = msg; if (btn) btn.innerHTML = ic('ok') + txt; }
// Semasa menyimpan, butang lain dikunci dan Selesai menjadi Batal.
const kunciSheet = on => { on ? dlg.dataset.busy = 1 : delete dlg.dataset.busy; dlg.querySelectorAll('[data-k]').forEach(b => b.disabled = on); const x = dlg.querySelector('#dend'); if (x) x.textContent = on ? 'Batal' : 'Selesai'; awake(on); };
// Simpan terus ke folder. Folder terakhir diingat dalam stor 'full' supaya boleh disambung. Pulangan 'lain' jika staff mahu Muat Turun atau kongsi.
async function folderSheet(L, t0) {
  const kunci = 'folder:' + S.proj.id, dulu = await get('full', kunci).catch(() => null), jum = L.reduce((a, l) => a + lanePhotos(l.id).length, 0); let run = false, hasil = null;
  const v = await sheet(`<h2>Simpan ke folder</h2><p>${n2(jum, 'gambar')} dari ${n2(L.length, 'lorong')}. Gambar yang sudah ada dalam folder tidak disimpan semula.</p><div id="dst" role="status" hidden></div><button class="btn wide" data-k="lama" id="blama" hidden></button>
  ${dulu ? `<button class="btn wide pri" data-k="sama">Simpan ke folder tadi, ${esc(dulu.name || 'folder dipilih')}</button><button class="btn wide" data-k="dir">Pilih folder lain</button>` : '<button class="btn wide pri" data-k="dir">Pilih folder dan simpan</button>'}<p class="hint">App buat folder ${esc(clean(S.proj.name))}, kemudian lorong dan rumah di dalamnya. Untuk sambung kerja lama, pilih folder yang sama.</p>
  <button class="btn wide plain" data-v="lain">Muat Turun atau kongsi, tanpa folder</button><button class="btn wide" id="dend" data-v="">Selesai</button>`, async (k, btn) => {
    if (run) return; const e = $('#dst'), gone = () => !e.isConnected || !dlg.open, lock = on => { run = on; kunciSheet(on); };
    if (k === 'lama') { lock(true); try { const n = await buangLama(hasil); $('#blama').hidden = true; status('ok', `${n} fail lama dibuang`, 'Folder sekarang sama dengan app.'); } catch (x) { fail(x, 'Fail lama tidak dapat dibuang'); } return lock(false); }
    status('run', 'Pilih folder', 'Pilih atau cipta folder, kemudian tekan Guna folder ini.'); lock(true); let top;
    if (k === 'sama') try { if (await dulu.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('tiada kebenaran'); for await (const _ of dulu.keys()) break; top = dulu; } catch { lock(false); return status('bad', 'Folder tadi tidak dapat dibuka', 'Tekan Pilih folder lain dan pilih folder yang sama. Kerja lama akan disambung.'); }
    else try { top = await window.showDirectoryPicker({ mode: 'readwrite', id: 'inspector' }); } catch (x) { lock(false); return status('bad', 'Belum disimpan', x.name === 'AbortError' ? 'Folder tidak dipilih. Tekan semula untuk cuba lagi.' : 'Folder itu tidak dapat dibuka. Cipta folder baru dalam Documents dan cuba lagi.'); }
    if (gone()) return;
    try {
      status('run', 'Menyemak folder', 'Mencari gambar yang belum disimpan.'); const m = Date.now();
      const r = await writeFolders(top, L, (n, t, ada) => t && status('run', 'Sedang menyimpan', `${n} dari ${t} gambar${ada ? `, ${ada} sudah ada` : ''}`, n, t), gone);
      tx(['full'], t => t.objectStore('full').put(top, kunci)).catch(() => {}); // sesetengah telefon tidak membenarkan folder diingat
      if (r.cut) return toast(`Dihentikan. ${r.n} gambar sempat disimpan. Pilih folder yang sama untuk sambung.`, true);
      for (const l of L) if ((l.changed || 0) <= t0) { l.saved = t0; await put('lanes', l); }
      lock(false); hasil = r; btn.innerHTML = ic('ok') + 'Sudah disimpan';
      status('ok', r.n ? `Siap. ${r.n} gambar disimpan` : 'Semua gambar sudah ada', `${r.langkau && r.n ? `${r.langkau} sudah ada. ` : ''}Dalam folder ${r.name}.${r.n ? ` ${Math.max(1, Math.round((Date.now() - m) / 1000))} saat.` : ''}`);
      const b = $('#blama'); b.hidden = !r.lama.length; b.textContent = `Buang ${r.lama.length} fail lama yang sudah tiada dalam app`;
    } catch (x) { console.error(x); lock(false); status('bad', 'Belum lengkap', /quota/i.test(x?.name + x?.message) ? 'Ruang telefon penuh. Kosongkan ruang, kemudian pilih folder yang sama untuk sambung.' : 'Ada gambar yang gagal ditulis. Pilih folder yang sama sekali lagi untuk sambung, atau cuba folder lain.'); }
  });
  delete dlg.dataset.busy; if (run) awake(false); return v;
}
async function directSheet(fs, L, t0) {
  const gs = shareGroups(fs), can = g => { try { return !!navigator.canShare?.({ files: g.map(x => x.f) }); } catch { return false; } }; let run = false;
  const lock = on => { run = on; kunciSheet(on); };
  await sheet(`<h2>Simpan ${fs.length} gambar</h2><div id="dst" role="status" hidden></div><button class="btn wide pri" data-k="all">Simpan ke Muat Turun, tanpa folder</button><p class="hint">Nama lorong dan rumah ditulis pada nama fail.</p>${can(gs[0]) ? `<p class="cap">Atau kongsi terus, sehingga 10 gambar setiap kali</p>${gs.map((g, i) => `<div class="file" data-r="${i}"><p><b>${esc(g[0].h === g.at(-1).h ? g[0].h : `${g[0].h} hingga ${g.at(-1).h}`)}</b><span>${n2(g.length, 'gambar')}</span><em></em></p><button class="btn" data-k="g${i}">Kongsi</button></div>`).join('')}` : ''}<button class="btn wide" id="dend" data-v="">Selesai</button>`, async (k, btn) => {
    if (run) return; const e = $('#dst'), gone = () => !e.isConnected || !dlg.open;
    if (k === 'all') {
      lock(true); let n = 0; status('run', 'Sedang menghantar ke Muat Turun', `0 dari ${fs.length} gambar`, 0, fs.length);
      for (const x of fs) { if (gone()) return toast(`Dihentikan selepas ${n} gambar`, true); saveFile(x.f); n++; status('run', 'Sedang menghantar ke Muat Turun', `${n} dari ${fs.length} gambar. Jika Chrome bertanya, tekan Benarkan.`, n, fs.length); await new Promise(r => setTimeout(r, 400)); }
      lock(false); btn.innerHTML = ic('ok') + 'Sudah dihantar'; return status('ok', `${n} gambar dihantar ke Muat Turun`, 'Semak jumlahnya dalam folder Download sebelum memadam projek.');
    }
    const i = +k.slice(1); try { await navigator.share({ files: gs[i].map(x => x.f) }); rowDone(i, 'Sudah dikongsi', btn, 'Kongsi lagi'); } catch (x) { if (x.name !== 'AbortError') fail(x, 'Tidak dapat dikongsi. Guna Simpan'); }
  });
  delete dlg.dataset.busy; if (run) awake(false);
}
async function exportSheet() {
  await Promise.allSettled(S.photos.map(p => p.saving));
  const ls = S.lanes.filter(l => lanePhotos(l.id).length); if (!ls.length) return toast('Belum ada gambar untuk dieksport');
  const semua = ls.reduce((a, l) => a + lanePhotos(l.id).length, 0); let ids = [];
  const p = sheet(`<h2>Eksport ${esc(S.proj.name)}</h2><p>Semua ${n2(ls.length, 'lorong')}, ${n2(semua, 'gambar')}. Folder disusun Taman, Lorong, Rumah.</p>
  <button class="btn wide pri" data-v="zip">ZIP satu taman</button><button class="btn wide" data-v="terus">Folder satu taman, tanpa ZIP</button><p class="hint">Pilih tanpa ZIP jika telefon tidak dapat membuka ZIP.</p>
  <button class="btn wide" data-v="ringan">ZIP ringan, untuk WhatsApp</button><button class="btn wide" data-v="pdf">PDF, laporan gambar</button><button class="btn wide" data-v="bak">Sandaran, boleh dipulihkan semula</button>
  ${ls.length > 1 ? `<details><summary>Pilih lorong tertentu sahaja</summary><div class="checks">${ls.map(l => `<label><input type="checkbox" value="${l.id}" checked><span><b>${esc(laneName(l))}</b> ${n2(lanePhotos(l.id).length, 'gambar')}${unsaved(l) ? '' : ', sudah dieksport'}</span></label>`).join('')}</div></details>` : ''}`);
  const v = await p; if (!v) return; if (tour) { tour.saved = v; return; } ids = ls.length > 1 ? [...dlg.querySelectorAll('.checks input:checked')].map(i => i.value) : [ls[0].id];
  const L = ls.filter(l => ids.includes(l.id)); if (!L.length) return toast('Pilih sekurang-kurangnya satu lorong');
  if (v === 'terus' && window.showDirectoryPicker && await folderSheet(L, Date.now()) !== 'lain') { if (screenName !== 'cam') draw(); return; }
  const t0 = Date.now(), who = P.staff ? '_' + clean(P.staff) : '', base = clean(S.proj.name), n = L.reduce((a, l) => a + lanePhotos(l.id).length, 0), bar = progress({ zip: 'Membuat ZIP', ringan: 'Membuat ZIP ringan', terus: 'Menyediakan gambar', pdf: 'Membuat PDF', bak: 'Membuat sandaran' }[v], n), out = [];
  try {
    if (v === 'terus') { const fs = await directFiles(L, bar.tick, bar.stop); if (!fs) return toast('Eksport dibatalkan'); await directSheet(fs, L, t0); if (screenName !== 'cam') draw(); return; }
if (v === 'zip' || v === 'ringan') { const light = v === 'ringan', z = await makeZip(L, bar.tick, bar.stop, light); if (!z) return toast('Eksport dibatalkan'); const nm = `${base}${L.length === 1 && ls.length > 1 ? '_' + clean(laneName(L[0])) : ''}`; z.forEach((b, i) => out.push({ f: new File([b], `${nm}${light ? '_ringan' : ''}${who}_${ymd()}${z.length > 1 ? `_Bahagian ${i + 1} dari ${z.length}` : ''}.zip`, { type: 'application/zip' }), ls: light ? [] : L })); }
    else { const b = v === 'pdf' ? await makePdf(L, P.staff, bar.tick, bar.stop) : await makeBackup(L, bar.tick, bar.stop); if (!b) return toast('Eksport dibatalkan'); out.push({ f: new File([b], v === 'pdf' ? `${base}${L.length === 1 ? '_' + clean(laneName(L[0])) : ''}${who}_${ymd()}.pdf` : `Sandaran_${base}${who}_${ymd()}.zip`, { type: b.type }), ls: v === 'pdf' ? [] : L }); }
  } catch (e) { bar.end(); return fail(e, 'Eksport gagal'); }
  const can = f => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
  // Lorong dikira sudah dieksport hanya bila semua bahagiannya disimpan.
  const mark = async i => { out[i].ok = true; for (const l of out[i].ls) if (out.every(o => o.ok || !o.ls.includes(l))) { if ((l.changed || 0) <= t0) { l.saved = t0; await put('lanes', l); } } };
  await sheet(`<h2>Fail sudah siap</h2>${out.length > 1 ? `<button class="btn wide pri" data-k="all">Simpan semua ${out.length} bahagian</button>` : ''}${out.map((o, i) => `<div class="file" data-r="${i}"><p><b>${esc(o.f.name)}</b><span>${mb(o.f.size)}</span><em></em></p><button class="btn pri" data-k="d${i}">Simpan</button>${can(o.f) ? `<button class="btn" data-k="h${i}">Kongsi</button>` : ''}</div>`).join('')}<p class="hint">Fail disimpan dalam folder Muat Turun. ${out.some(o => !can(o.f)) ? 'Chrome tidak membenarkan ZIP dikongsi terus, jadi lampirkan fail itu dari Drive, WhatsApp atau emel.' : ''}</p><button class="btn wide" data-v="">Selesai</button>`, async (k, btn) => {
    if (k === 'all') { btn.disabled = true; for (let i = 0; i < out.length; i++) { saveFile(out[i].f); rowDone(i, 'Muat turun dimulakan. Fail ada dalam folder Download.'); await mark(i); await new Promise(r => setTimeout(r, 1200)); } btn.innerHTML = ic('ok') + 'Semua dihantar ke Download'; return; }
    const i = +k.slice(1), f = out[i].f;
    if (k[0] === 'd') { saveFile(f); rowDone(i, 'Muat turun dimulakan. Fail ada dalam folder Download.', btn, 'Simpan lagi'); await mark(i); } else try { await navigator.share({ files: [f], title: f.name }); rowDone(i, 'Sudah dikongsi', btn, 'Kongsi lagi'); await mark(i); } catch (e) { if (e.name !== 'AbortError') fail(e, 'Tidak dapat dikongsi. Tekan Simpan'); }
  });
  if (screenName !== 'cam') draw();
}

/* ---------- tindakan ---------- */
const A = {
  up, semak: () => { pick = null; go('semak'); }, semakCam: () => { semakLid = S.lid; pick = null; go('semak'); },
  newProj: async () => { const f = await form('Projek baru', [{ k: 'n', l: 'Nama projek', ph: 'Cth: Taman Melawati Fasa 2', v: '', need: 1 }, { k: 'c', l: 'Lokasi (tidak wajib)', ph: 'Cth: Melaka Tengah', v: '' }], 'Cipta'); if (!f?.n) return; const p = { id: uid(), name: f.n, loc: f.c, created: Date.now() }; await put('projects', p); navigator.storage?.persist?.().catch(() => {}); await openProj(p.id); },
  openProj: d => openProj(d.id), restore: () => $('#fRes').click(),
  settings: async () => { const sp = await space(), f = await form('Tetapan', [{ k: 's', l: 'Nama staff', ph: 'Cth: Ali', v: P.staff || '', h: `Nama ini ditulis pada fail eksport supaya fail setiap staff tidak bertindih.${sp ? ` Ruang dianggarkan cukup untuk ${sp.shots.toLocaleString('ms-MY')} gambar lagi.` : ''}` }, { k: 'c', l: 'Kamera', v: P.kam || '', opt: [['', 'Auto, paling tajam yang lancar'], ['tajam', 'Tajam, 2560 x 1920'], ['sederhana', 'Sederhana, 1920 x 1440'], ['laju', 'Rendah, 1280 x 960'], ['ukur', 'Auto, ukur semula']], h: P.kamS ? `Kali terakhir telefon ini beri ${P.kamS.join(' x ')}${K.fps ? `, ${Math.round(K.fps)} bingkai sesaat` : ''}.` : 'Auto memilih selepas kamera dibuka.' }, ...(K.belakang?.length ? [{ k: 'z', l: 'Lensa 0.5×', v: P.lensa || '', opt: [['', 'Auto'], ...K.belakang.map(x => [x.n, 'Kamera ' + x.n]), ['x', 'Tutup']], h: 'Tukar jika butang 0.5× membuka lensa yang salah.' }] : [])]); if (f) { if (f.c !== (P.kam || '')) { K.cukup = false; delete P.kamA; if (f.c === 'ukur') f.c = ''; } saveP({ staff: f.s, kam: f.c, ...(f.z != null && { lensa: f.z }) }); } },
  install: async () => { const b = bip; bip = null; await b?.prompt(); draw(); },
  saat: d => setSaat(saatTanya() + +d.d),
  projMenu: async () => {
    const v = await sheet(`<h2>${esc(S.proj.name)}</h2><button class="btn wide" data-v="ren">Tukar nama projek</button><button class="btn wide" data-v="bin">Tong sampah</button><button class="btn wide plain redt" data-v="del">Padam projek</button>`);
    if (v === 'ren') { const f = await form('Projek', [{ k: 'n', l: 'Nama projek', v: S.proj.name, ph: '', need: 1 }, { k: 'c', l: 'Lokasi', v: S.proj.loc, ph: '' }]); if (f?.n) { S.proj.name = f.n; S.proj.loc = f.c; await put('projects', S.proj); draw(); } }
    if (v === 'bin') go('sampah');
    if (v === 'del') { const n = S.photos.length, u = S.lanes.filter(unsaved).length; if (await ask('Padam projek ini?', `${n} gambar akan dipadam terus dan tidak boleh dipulihkan.${u ? ` ${u} lorong belum dieksport.` : ''}`, 'Padam projek', 1)) { await deleteProject(S.proj.id); go('home'); toast('Projek dipadam'); } }
  },
  addLanes: async () => { const f = await form('Tambah lorong', [{ k: 'n', l: 'Satu nama setiap baris', rows: 5, ph: 'Jalan Melati 1\nJalan Melati 3\nJalan Melati 5', v: '' }], 'Tambah'); if (!f) return; const have = new Set(S.lanes.map(l => l.name.toLowerCase())); let n = 0; for (const x of f.n.split('\n').map(x => x.trim()).filter(Boolean)) if (!have.has(x.toLowerCase())) { have.add(x.toLowerCase()); await newLane(x); n++; } draw(); toast(n ? `${n} lorong ditambah` : 'Tiada lorong baru'); },
  laneMenu: async d => {
    const l = lane(d.id), v = await sheet(`<h2>${esc(laneName(l))}</h2><button class="btn wide" data-v="ren">Tukar nama</button>${lanePhotos(l.id).length ? '<button class="btn wide" data-v="see">Semak gambar</button>' : ''}<button class="btn wide plain redt" data-v="del">Padam lorong</button>`);
    if (v === 'ren') { await renameLane(l); draw(); } if (v === 'see') { semakLid = l.id; A.semak(); }
    if (v === 'del') { const n = lanePhotos(l.id).length; if (!n || await ask('Padam lorong ini?', `${n} gambar akan dipadam terus dan tidak boleh dipulihkan.${unsaved(l) ? ' Lorong ini belum dieksport.' : ''}`, 'Padam lorong', 1)) { await deleteLane(l.id); undoStack = []; draw(); } }
  },
  ...BLOK_A, shoot: () => { S.free = false; return shoot(P.lid, P.hid, 'proj'); }, shootLane: d => { S.free = false; return shoot(d.id, null, 'proj'); }, shootSemak: () => { pick = null; S.free = false; shoot(semakLid, null, 'semak'); }, shootHouse: d => { S.free = true; return shoot(house(d.id).lid, d.id, 'semak'); }, // S.free: tambah gambar satu rumah, bukan ikut lorong belakang
  bin: () => go('sampah'), export: exportSheet,
  // kamera
  bigCam: () => { saveP({ big: P.big === false }); drawCam(); }, snap, nextH, goH: d => { S.hid = d.id; S.sel = null; masaSifar(); drawCam(); }, lanePick, retryCam: camOpen, torch: async () => { await camTorch(); $('#bTorch').classList.toggle('on', K.torch); },
  gallery: () => $('#fGal').click(), native: () => inLorong() || S.isi ? toast('Tekan butang Snap di bawah') : $('#fNat').click(), zoom: d => pilihZum(+d.z),
  numSheet: async () => { await numSheet(house(S.hid)); drawCam(); }, numHouse: async d => { const keepH = S.hid; await numSheet(house(d.id)); S.hid = keepH; draw(); },
  thumb: d => { if (S.sel === d.id) openView(d.id); else { S.sel = d.id; drawCam(); } },
  label: async d => { const p = S.photos.find(x => x.id === S.sel); if (!p) return; const was = p.label; const w = setLabel([p], was === d.l ? '' : d.l); undoable('Label dikembalikan', () => setLabel([p], was)); navigator.vibrate?.(10); drawCam(); await w; },
  undo: async () => { const u = undoStack.pop(); if (!u) return; await u.fn(); S.sel = null; if (pick) pick = new Set(); screenName === 'cam' ? drawCam() : draw(); toast(u.txt); },
  // semak
  labelB: async () => { const c = belumB(); await setLabel(c, 'Belakang'); undoable('Label dikembalikan', () => setLabel(c, '')); draw(); toast(`${c.length} gambar dilabel Belakang`); },
  semakLane: d => { semakLid = d.id; pick = pick && new Set(); draw(); }, onlyBare: () => { onlyBare = !onlyBare; draw(); }, pickMode: () => { pick = pick ? null : new Set(); draw(); },
  gthumb: d => { if (!pick) return openView(d.id); const on = !pick.has(d.id); on ? pick.add(d.id) : pick.delete(d.id); page.querySelector(`.th[data-id="${d.id}"]`)?.classList.toggle('on', on); page.querySelector('.foot').outerHTML = pickFoot(); },
  pickHouse: d => { const ps = photosOf(d.id).filter(p => !onlyBare || !p.label), a = ps.every(p => pick.has(p.id)); ps.forEach(p => a ? pick.delete(p.id) : pick.add(p.id)); draw(); },
  bulk: async d => { const c = chosen(), was = c.map(p => p.label); await setLabel(c, d.l); undoable('Label dikembalikan', async () => { c.forEach((p, i) => p.label = was[i]); await putPhotos(c); await touchOf(c); }); pick = new Set(); draw(); toast(`${c.length} gambar ditanda ${d.l}`); },
  bulkMove: async () => { if (await moveTo(chosen())) pick = new Set(); draw(); }, bulkDel: async () => { const c = chosen(); await trash(c); undoable('Gambar dipulihkan', () => trash(c, 0)); pick = new Set(); draw(); toast(`${c.length} gambar dalam tong sampah`); },
  // lihat
  vclose: () => view.close(), vgo: d => openView(d.id), vlabel: async d => { const p = S.photos.find(x => x.id === vid); await setLabel([p], p.label === d.l ? '' : d.l); openView(p.id); },
  vturn: () => turn(S.photos.find(x => x.id === vid)), vmove: async () => { if (await moveTo([S.photos.find(x => x.id === vid)])) view.close(); }, vdel: async () => { const p = S.photos.find(x => x.id === vid); await trash([p]); undoable('Gambar dipulihkan', () => trash([p], 0)); view.close(); toast('Gambar dalam tong sampah'); },
  unbin: async d => { const p = S.photos.find(x => x.id === d.id); await trash([p], 0); draw(); toast('Gambar dipulihkan'); },
  emptyBin: async () => { const b = S.photos.filter(p => p.del); if (await ask('Padam terus?', `${b.length} gambar dalam tong sampah tidak boleh dipulihkan selepas ini.`, 'Padam', 1)) { await wipePhotos(b); undoStack = []; draw(); } }
};
document.addEventListener('click', e => { if (e.target.closest('button')) navigator.vibrate?.(8); }, true); // setiap butang memberi getaran ringan
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const n = b.dataset.a; if (busyA.has(n)) return;
  const r = A[n]?.(b.dataset); if (!r?.then) return; if (!FREE.has(n)) busyA.add(n); r.catch(fail).finally(() => busyA.delete(n)); });
// Ketukan berganda diabaikan sehingga tindakan pertama siap, kecuali snap dan label yang perlu laju.
const busyA = new Set(), FREE = new Set(['snap', 'undo', 'label', 'thumb', 'vgo', 'vlabel', 'blokSnap', 'goH', 'saat']);

/* ---------- satu tetingkap sahaja ---------- */
// Dua tetingkap serentak boleh menulis ganti data masing-masing, jadi yang lama berhenti.
try { const bc = new BroadcastChannel('pinspect' + UJI); bc.postMessage('buka'); bc.onmessage = () => { camStop(); if (dlg.open) dlg.close(); if (view.open) view.close(); if (!$('#other')) document.body.insertAdjacentHTML('beforeend', '<div id="other"><h2>App dibuka di tetingkap lain</h2><p>Teruskan di sana, atau tekan butang ini untuk guna di sini.</p><button class="btn pri" onclick="location.reload()">Guna di sini</button></div>'); }; } catch {}

/* ---------- pasang dan kemas kini ---------- */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; if (screenName === 'home') draw(); });
addEventListener('appinstalled', () => { bip = null; if (screenName === 'home') draw(); });
// sw.js membanding fail di internet dengan salinan dalam telefon. Tiada nombor versi untuk dinaikkan.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  const beritahu = t => toast(t), tulisVersi = t => { verTxt = t; if (screenName === 'home') draw(); }, tunjuk = () => { if (newVer) return; newVer = true; if (screenName === 'home') draw(); };
  const tanya=(t,had)=>new Promise(async ok=>{ setTimeout(()=>ok(null),had); try { const r=await navigator.serviceWorker.ready, c=new MessageChannel(); c.port1.onmessage=e=>ok(e.data); r.active.postMessage(t,[c.port2]) } catch { ok(null) } });
  const tarikhVersi=v=>new Date(v).toLocaleString('ms-MY',{dateStyle:'medium',timeStyle:'short'});
  let v0=0, akhir=0; const mula=async()=>{ const r=await tanya('versi',8000); if (r?.v&&!v0) { v0=r.v; tulisVersi(tarikhVersi(v0)) } };
  const semakVersi=async tekan=>{ akhir=Date.now(); const r=navigator.onLine===false?null:await tanya('semak',45000), ada=!!r&&(r.s==='baru'||!!v0&&!!r.v&&r.v!==v0);
    if (ada) tunjuk(); else if (tekan) beritahu(!r||r.s==='gagal'?'Tak dapat semak versi baru. Cuba lagi bila ada internet.':'Anda sudah guna versi terkini.') };
  const pasangVersi=async()=>{ await tanya('pakai',15000); try { sessionStorage.barudikemas='1' } catch {} location.reload() };
  A.semakVersi = async () => { toast('Sedang menyemak versi baru'); await semakVersi(true); };
  A.update = async () => {
    if (pending) toast('Menunggu gambar siap disimpan'); await Promise.allSettled(S.photos.map(p => p.saving)); // jangan muat semula sebelum gambar selamat
    toast('Mengemas kini'); await pasangVersi();
  };
  const senyap=()=>{ if (screenName!=='cam') semakVersi() }; // semakan muat turun semua fail, jadi tidak dibuat semasa kamera digunakan
  addEventListener('load',()=>setTimeout(()=>{ mula(); senyap() },2500));
  navigator.serviceWorker.addEventListener('controllerchange',mula);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden&&Date.now()-akhir>300000) senyap() }); // app dibuka semula dari latar belakang
  addEventListener('online',senyap); setInterval(()=>{ if (!document.hidden&&Date.now()-akhir>1200000) senyap() },60000); // app yang dibiarkan terbuka
  addEventListener('load', () => setTimeout(() => { try { if (sessionStorage.barudikemas) { delete sessionStorage.barudikemas; toast('Inspector sudah dikemas kini'); } } catch {} }, 600));
}
addEventListener('contextmenu', e => { if (e.target.closest('img,button,video')) e.preventDefault(); });
addEventListener('unhandledrejection', e => fail(e.reason));

/* ---------- cara guna (latihan) ---------- */
// Staff buat setiap langkah sendiri dengan rumah lukisan. Latihan guna storan berasingan (DB '-latihan') yang dipadam selepas tamat,
// dan tetapan (P) dipulihkan, jadi projek sebenar tidak disentuh.
// Langkah: t tajuk, x arahan, at sasaran (yang lain dikunci), ok bila siap, show buatkan, go persediaan, lock tunjuk sahaja. Tanpa ok = tekan Seterusnya.
const nampak = q => [...document.querySelectorAll(q)].find(e => e.getClientRects().length), dalam = (q, lain) => dlg.open ? (q && nampak(q)) || dlg : nampak(lain);
const hidup = () => S.photos.filter(p => !p.del && p.m !== 'X'), takLabel = () => hidup().filter(p => !p.label).length, rumahL = () => housesOf(S.lid);
// Rumah lukisan menggantikan kamera, jadi latihan boleh dibuat di pejabat tanpa kebenaran kamera.
function lukisRumah(c, n, belakang, gelap) {
  const x = c.getContext('2d'), W = c.width, H = c.height, u = W / 100, kotak = (f, a, b, w, h) => { x.fillStyle = f; x.fillRect(a * u, b * u, w * u, h * u); }, y = H / u / 2, t = ['#e9d8b4', '#cfe0cf', '#e3cfd6', '#d2d9ea', '#e6dcc8'][n % 5];
  kotak(belakang ? '#c4d3dc' : '#b5d8f2', 0, 0, 100, 200); kotak('#9a9fa5', 0, y + 30, 100, 200); kotak(belakang ? '#6b7075' : '#74a35d', 0, y + 27, 100, 7);
  kotak(['#c9bba0', '#b4c6b4', '#c6b3ba', '#b6bdcd', '#c8bfae'][(n + 1) % 5], -4, y - 18, 16, 46); kotak('#c9bba0', 88, y - 18, 16, 46);
  kotak(t, 12, y - 22, 76, 50); x.fillStyle = belakang ? '#7c6a62' : '#a4543d'; x.beginPath(); x.moveTo(7 * u, (y - 22) * u); x.lineTo(50 * u, (y - 42) * u); x.lineTo(93 * u, (y - 22) * u); x.fill();
  if (belakang) { kotak('#8c9197', 40, y - 2, 20, 30); kotak('#73808b', 20, y - 12, 13, 9); kotak('#73808b', 67, y - 12, 13, 9); kotak('#555', 15, y + 10, 18, 1); ['#d9534a', '#fff', '#4b84c9'].forEach((f, i) => kotak(f, 16 + i * 6, y + 11, 4, 8)); }
  else { kotak('#6d4731', 42, y + 7, 16, 21); kotak('#7fb0d2', 18, y - 8, 17, 14); kotak('#7fb0d2', 65, y - 8, 17, 14); kotak('#17406f', 41, y - 7, 18, 10); x.fillStyle = '#fff'; x.font = `700 ${7 * u}px Fira,sans-serif`; x.textAlign = 'center'; x.fillText(String(n + 1), 50 * u, (y + .6) * u); }
  if (gelap) { x.fillStyle = '#000a'; x.fillRect(0, 0, W, H); }
}
function kameraLatihan() {
  K.want = true; if (K.track?.readyState === 'live') return Promise.resolve();
  const c = document.createElement('canvas'), v = $('#vid'); c.width = 720; c.height = 960;
  const gambar = () => { const b = inLorong(), h = b ? curA(b) : house(S.hid); lukisRumah(c, tour?.rumah ?? Math.max(0, rumahL().indexOf(h)), !!b, tour?.gelap); }; gambar();
  const s = c.captureStream(12), t = s.getVideoTracks()[0], z = setInterval(() => { if (t.readyState === 'ended') return clearInterval(z); gambar(); }, 120);
  Object.assign(K, { stream: s, track: t, caps: {}, hw: false, torch: false, zoom: 1, set: {}, ev: 0, sw: 1, wide: false, lensa: null, tilt: 0 }); v.style.filter = v.style.transform = ''; v.srcObject = s; return v.play().catch(() => {});
}
// Isi contoh bagi latihan yang bermula di tengah.
async function isiLatihan(belakang) {
  const p = { id: uid(), name: 'Taman Latihan', loc: '', created: Date.now() }; await put('projects', p); await loadProject(p.id); const l = await newLane('Jalan Latihan'); S.lid = l.id; let t = Date.now() - 6e4;
  for (let n = 0; n < 3; n++) { const h = await newHouse(l.id); S.hid = h.id; for (const m of belakang ? ['', 'B'] : ['']) { const c = document.createElement('canvas'); c.width = 720; c.height = 960; lukisRumah(c, n, !!m); await keep(c, h.id, t += 1000, m).saving; } }
}
const snapL = async () => { snapT = 0; await snap(); }, tutupD = () => { if (dlg.open) dlg.close(); };
const T_SNAP = [
  { t: 'Cipta projek', x: () => dlg.open ? 'Taip nama taman, contohnya Taman Latihan, dan tekan Cipta.' : 'Satu taman, satu projek. Tekan Projek baru.', at: () => dalam('', '[data-a=newProj]'), ok: () => screenName === 'proj' && !!S.proj,
    show: async () => { tutupD(); const p = { id: uid(), name: 'Taman Latihan', loc: '', created: Date.now() }; await put('projects', p); await openProj(p.id); } },
  { t: 'Tambah lorong', x: () => dlg.open ? 'Tulis nama lorong, satu nama setiap baris, dan tekan Tambah.' : 'Tekan Tambah lorong.', at: () => dalam('', '[data-a=addLanes]'), ok: () => S.lanes.length > 0 && !dlg.open, show: async () => { tutupD(); await newLane('Jalan Latihan'); draw(); } },
  { t: 'Berapa saat?', x: () => 'Kalau staff terlupa tekan Next, app akan tanya. Di sini boleh tetapkan selepas berapa saat. Naikkan untuk banglo dan kampung.', at: () => nampak('.had'), lock: true },
  { t: 'Buka kamera', x: () => 'Tekan nama lorong, atau ikon kamera di sebelahnya.', at: () => nampak('.lrow'), ok: () => screenName === 'cam', show: () => shoot(S.lanes[0].id, null, 'proj') },
  { t: 'Snap depan rumah', x: () => 'Dalam latihan ini kita guna rumah lukisan. Tekan Snap.', at: () => $('#bSnap'), ok: () => hidup().length > 0, show: snapL },
  { t: 'Label Depan', x: () => 'Tekan Depan. Label masuk ke gambar terakhir.', at: () => $('#labels'), ok: () => hidup().at(-1)?.label === 'Depan', show: async () => { await setLabel([hidup().at(-1)], 'Depan'); drawCam(); } },
  { t: 'Zum', x: () => 'Nombor rumah terlalu kecil? Tekan 3×. Boleh juga cubit dengan dua jari.', at: () => $('#zoom'), ok: () => zumKini() >= 2.5, show: () => pilihZum(3) },
  { t: 'Snap nombor rumah', x: () => hidup().length < 2 ? 'Tekan Snap sekali lagi. Satu rumah boleh ada seberapa banyak gambar.' : 'Sekarang tekan Plat.', at: () => hidup().length < 2 ? $('#bSnap') : $('#labels'), ok: () => hidup().length > 1 && hidup().at(-1).label === 'Plat', show: async () => { if (hidup().length < 2) await snapL(); await setLabel([hidup().at(-1)], 'Plat'); drawCam(); } },
  { t: 'Undo', x: () => 'Tersilap snap atau label? Undo membatalkan yang terakhir. Cuba sekarang, label Plat akan hilang.', go: () => { tour.n = undoStack.length; }, at: () => $('#bUndo'), ok: () => undoStack.length < tour.n, show: () => A.undo() },
  { t: 'Rumah seterusnya', x: () => 'Siap rumah ini? Tekan Next.', go: () => pilihZum(1), at: () => $('#bNext'), ok: () => rumahL().length > 1, show: nextH },
  { t: 'Gambar gelap', x: () => !cerahAda() ? 'Rumah ini gelap. Tekan sekali pada gambar.' : 'Matahari sudah keluar. Seret jari ke atas pada gambar untuk cerahkan.', go: () => { tour.gelap = true; }, at: () => $('#vf'), ok: () => K.ev > .15, show: () => cerahkan(.7) },
  { t: 'Snap rumah kedua', x: () => 'Tekan Snap. Gambar disimpan secerah yang nampak di skrin.', at: () => $('#bSnap'), ok: () => photosOf(rumahL()[1].id).length > 0, show: snapL },
  { t: 'Terlupa tekan Next', lupa: true, x: () => dlg.open ? 'Dua gambar ini rumah berlainan. Tekan Rumah baru, dan gambar tadi terus dipindah.' : 'Sekarang kau dah berjalan ke rumah ketiga, tapi terlupa Next. Tekan Snap, dan tengok apa jadi.', go: () => { tour.gelap = false; tour.rumah = 2; cerahSifar(); }, at: () => dalam('#dlg .hotb', '#bSnap'), ok: () => !dlg.open && rumahL().length > 2 && photosOf(rumahL()[2].id).length > 0,
    show: async () => { tutupD(); const p = photosOf(S.hid).at(-1); if (photosOf(S.hid).length < 2) { nextH(); await snapL(); } else await rumahBaru(p); } },
  { t: 'Nombor dan catatan', x: () => dlg.open ? 'Taip nombor rumah. Di bawah ada Catatan, contohnya pagar berkunci. Tekan Simpan.' : 'Nombor rumah tak wajib, dan boleh diisi kemudian. Tekan nama rumah.', go: () => { tour.rumah = null; }, at: () => dalam('', '#plate'), ok: () => !dlg.open && rumahL().some(h => h.no || h.note), show: async () => { tutupD(); const h = house(S.hid); h.no = '12'; await put('houses', h); drawCam(); } },
  { t: 'Galeri dan kamera telefon', x: () => 'Galeri ambil gambar yang dah ada. Kamera telefon buka kamera asal, contohnya untuk 0.5×. Dua-dua masuk ke rumah yang sedang dibuka.', at: () => nampak('.vtop'), lock: true }
];
const T_BEL = [
  { t: 'Pergi ke belakang', x: () => dlg.open ? 'Kita masuk dari rumah hujung. Tekan Rumah hujung.' : 'Semua depan dah siap. Jalan ke lorong belakang dan tekan Ke belakang.', go: async () => { if (screenName !== 'cam') await shoot(S.lid, null, 'proj'); }, at: () => dalam('#dlg [data-v=h]', '#bBel'), ok: () => !!inLorong() && !dlg.open,
    show: async () => { if (!dlg.open) { A.soloMula(); await new Promise(r => setTimeout(r, 150)); } dlg.querySelector('[data-v=h]')?.click(); } },
  { t: 'Snap belakang', x: () => 'Tekan Snap sekali sahaja. App terus ke rumah sebelah, dan gambar siap berlabel Belakang.', at: () => nampak('[data-a=blokSnap]'), ok: () => hidup().some(p => p.m === 'B'), show: () => blokSnap('a') },
  { t: 'Tak dapat snap', x: () => 'Rumah ini terlindung? Tekan Next. Kotaknya dibiarkan kosong, jadi rumah lain tak lari turutan.', at: () => nampak('[data-a=blokNext]'), ok: () => S.houses.some(h => h.bskip === 2), show: blokNext },
  { t: 'Lorong tersekat', x: () => 'Jalan tak tembus? Tekan Tersekat dan snap satu bukti. Gambar itu disalin ke folder setiap rumah yang tiada akses.', at: () => $('#bSekat'), lock: true },
  { t: 'Habiskan belakang', x: () => 'Tinggal satu rumah. Tekan Snap.', at: () => nampak('[data-a=blokSnap]'), ok: () => !inLorong() && !dlg.open, show: () => { ambilT.a = -1e4; blokSnap('a'); } },
  { t: 'Taman besar', x: () => 'Ada juga Pusing blok: depan satu barisan, belakang dua barisan serentak, kemudian depan barisan kedua. Butangnya di skrin projek. Taman kecil tak perlu.' }
];
const T_SIAP = [
  { t: 'Semak gambar', x: () => 'Tekan Semak.', go: async () => { if (screenName !== 'cam') await shoot(S.lid, null, 'proj'); }, at: () => nampak('[data-a=semakCam]'), ok: () => screenName === 'semak', show: () => A.semakCam() },
  { t: 'Gambar belum label', x: () => 'Gambar bertanda ? belum ada label. Tekan Pilih untuk label beberapa gambar sekali gus.', at: () => nampak('[data-a=pickMode]'), ok: () => !!pick, show: () => A.pickMode() },
  { t: 'Label sekali gus', x: () => pick?.size ? 'Sekarang tekan Depan di bawah.' : 'Tekan gambar yang bertanda ?.', go: () => { tour.n = takLabel(); }, at: () => pick?.size ? nampak('.foot .labels') : nampak('.grid .th:has(.none)') || $('#page'), ok: () => takLabel() < tour.n, show: async () => { await setLabel(hidup().filter(p => !p.label), 'Depan'); draw(); } },
  { t: 'Selesai memilih', x: () => 'Tekan Selesai.', at: () => nampak('[data-a=pickMode]'), ok: () => !pick, show: () => A.pickMode() },
  { t: 'Eksport', x: () => 'Tekan Eksport.', go: () => { tour.saved = ''; }, at: () => nampak('[data-a=export]'), ok: () => dlg.open && !!nampak('#dlg [data-v=terus]'), keep: true, show: () => { A.export(); } },
  { t: 'Simpan ke folder', x: () => dlg.open ? 'Cara paling sesuai untuk telefon: tekan Folder satu taman. Dalam latihan ini, tiada fail disimpan.' : 'Tekan Eksport semula.', at: () => dalam('#dlg [data-v=terus]', '[data-a=export]'), ok: () => !!tour.saved, show: () => { tour.saved = 'terus'; } },
  { t: 'Pilih folder', x: () => 'Selepas ini app minta folder. Pilih Documents, buat satu folder, dan tekan Guna folder ini. Gambar tersusun ikut taman, lorong dan rumah. Lain kali pilih folder sama, dan gambar baru sahaja ditambah.' },
  { t: 'Ingat yang ini', x: () => 'Sebelum disimpan ke folder, gambar hanya ada dalam app. Simpan setiap kali habis kerja, dan jangan buang app atau padam data Chrome sebelum itu.' }
];
const T_MULA = { t: 'Jom belajar sambil buat', x: () => 'Kita snap tiga rumah latihan bersama-sama. Projek sebenar kau selamat, dan semua latihan dibuang selepas ini.', next: 'Mula' }, T_TAMAT = { t: 'Tahniah, dah pandai!', x: () => 'Itu sahaja caranya. Nak ulang, tekan Cara guna di skrin utama.', next: 'Selesai', last: true };
const T_BHG = { semua: [T_MULA, ...T_SNAP, ...T_BEL, ...T_SIAP, T_TAMAT], snap: [T_MULA, ...T_SNAP, T_TAMAT], bel: [...T_BEL, T_TAMAT], siap: [...T_SIAP, T_TAMAT] };
// Lapisan latihan mesti duduk dalam dialog yang terbuka, kerana dialog mengunci semua di luarnya.
const TL = document.createElement('div'); TL.id = 'tour'; TL.popover = 'manual';
TL.innerHTML = '<div id="tourHole"></div><i></i><i></i><i></i><i></i><section id="tourCard" aria-live="polite"><div id="tourBar"><b></b></div><h2></h2><p></p><div class="tb"><button type="button" data-t="skip">Keluar</button><button type="button" data-t="show">Tunjukkan</button><button type="button" class="p" data-t="next">Seterusnya</button></div></section>';
// Dialog memberi ruang kepada kad: di atas atau di bawahnya jika skrin menegak, di sebelahnya jika melintang.
function muatD(tepi, W, V, w, h) {
  const g = dlg.open && tour?.timer ? tepi ? { width: W - w - 24 + 'px', maxWidth: 'none', margin: 'auto 8px auto auto', maxHeight: V - 16 + 'px' } : { width: '', maxWidth: '', margin: '', maxHeight: V - h - (dlg.classList.contains('atas') ? 28 : 16) + 'px' } : { width: '', maxWidth: '', margin: '', maxHeight: '' };
  for (const k in g) if (dlg.style[k] !== g[k]) dlg.style[k] = g[k];
}
const TQ = q => TL.querySelector(q), langkahT = () => tour.ls[tour.i];
function atasT() { const ke = view.open ? view : dlg.open ? dlg : document.body; if (TL.parentNode !== ke) ke.append(TL); if (!TL.matches(':popover-open')) try { TL.showPopover(); } catch {} }
function letakT() {
  const s = langkahT(), e = s.at?.(), W = innerWidth, V = innerHeight, C = TQ('#tourCard'), H = TQ('#tourHole'), B = TL.querySelectorAll('i'), w = C.offsetWidth, h = C.offsetHeight, has = !!e?.getClientRects().length, tepi = W > V; muatD(tepi, W, V, w, h); let l = W / 2, t = V / 2, r = l, b = t, x = (W - w) / 2, y = (V - h) / 2;
  if (has) {
    let q = e.getBoundingClientRect(); const f = nampak('#page .foot'), dok = e.closest('.foot,.top,#cam'); if (!dok && e !== dlg && e !== page && (q.bottom > (f ? f.getBoundingClientRect().top : V) || q.top < 60)) { e.scrollIntoView({ block: 'center' }); q = e.getBoundingClientRect(); }
    const g = e === dlg || e === page || e === $('#vf') ? 0 : 5; l = Math.max(0, q.left - g); t = Math.max(0, q.top - g); r = Math.min(W, q.right + g); b = Math.min(V, q.bottom + g); const m = 10; x = (l + r - w) / 2;
    if (dlg.open) { const d = dlg.getBoundingClientRect(); if (tepi) { x = 8; y = (V - h) / 2; } else { x = (W - w) / 2; y = dlg.classList.contains('atas') ? d.bottom + 8 : d.top - h - 8; } } else if (e === $('#vf')) y = b - h - m; else if (t >= h + m) y = t - h - m; else if (V - b >= h + m) y = b + m; else if (W - r >= w + m) { x = r + m; y = (t + b - h) / 2; } else if (l >= w + m) { x = l - w - m; y = (t + b - h) / 2; } else y = (t + b) / 2 > V / 2 ? m : V - h - m;
    Object.assign(H.style, { left: l + 'px', top: t + 'px', width: r - l + 'px', height: b - t + 'px' });
  } H.className = has ? '' : 'none'; if (!has) H.removeAttribute('style');
  (has && !s.lock ? [[0, 0, W, t], [0, b, W, V - b], [0, t, l, b - t], [r, t, W - r, b - t]] : [[0, 0, W, V], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]).forEach(([a, c, d, f], n) => Object.assign(B[n].style, { left: a + 'px', top: c + 'px', width: Math.max(0, d) + 'px', height: Math.max(0, f) + 'px' }));
  C.style.left = Math.max(8, Math.min(W - w - 8, x)) + 'px'; C.style.top = Math.max(8, Math.min(V - h - 8, y)) + 'px';
}
function kadT() {
  const s = langkahT(), set = (e, k, v) => { if (e[k] !== v) e[k] = v; };
  set(TQ('h2'), 'textContent', tour.win ? 'Bagus!' : s.t); set(TQ('p'), 'textContent', tour.win ? s.t + ' dah siap.' : s.x()); TQ('#tourCard').classList.toggle('done', !!tour.win);
  set(TQ('[data-t=show]'), 'hidden', !s.ok || !!tour.win); set(TQ('[data-t=next]'), 'hidden', !!s.ok); set(TQ('[data-t=next]'), 'textContent', s.next || 'Seterusnya'); set(TQ('[data-t=skip]'), 'hidden', !!s.last); TQ('#tourBar b').style.width = 100 * tour.i / (tour.ls.length - 1) + '%';
}
async function pergiT(i) { tour.i = i; tour.win = 0; tour.sedia = false; const s = langkahT(), a = tour; try { await s.go?.(); } catch (e) { console.error(e); } if (tour !== a) return; tour.sedia = true; detikT(); }
function detikT() {
  if (!tour) return; const s = langkahT(); if (s.lupa) { if (!dlg.open) akhirT = 0; } else masaSifar(); // soalan terlupa Next hanya keluar pada langkahnya
  if (tour.win) { if (Date.now() > tour.win) { if (!s.keep && dlg.open) tutupD(); return void pergiT(tour.i + 1); } } else if (tour.sedia && s.ok?.()) tour.win = Date.now() + 900;
  atasT(); kadT(); letakT();
}
async function mulaLatihan(bhg) {
  if (tour || !T_BHG[bhg]) return; await Promise.allSettled(S.photos.map(p => p.saving)); tulisP(); (await openDB()).close(); _db = null;
  for (const p of S.photos) if (p.url) URL.revokeObjectURL(p.url);
  tour = { ls: T_BHG[bhg], i: 0, P, timer: 0 }; P = { ...P, last: {}, big: undefined, lid: null, hid: null }; undoStack = []; Object.assign(S, { proj: null, lanes: [], houses: [], photos: [], lid: null, hid: null, sel: null, free: false, isi: null, bukti: null });
  try { await buangDB(); if (bhg === 'bel' || bhg === 'siap') { await isiLatihan(bhg === 'siap'); await go('proj'); } else await go('home'); } catch (e) { await tamatLatihan(); return fail(e, 'Latihan tidak dapat dibuka'); }
  await pergiT(0); tour.timer = setInterval(detikT, 120);
}
const buangDB = () => new Promise(ok => { const r = indexedDB.deleteDatabase(DB_NAME + '-latihan'); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
async function tamatLatihan() {
  if (!tour) return; clearInterval(tour.timer); const a = tour; tour.ls = [{ t: 'Menutup latihan', x: () => '' }]; tour.i = 0; try { if (TL.matches(':popover-open')) TL.hidePopover(); } catch {} TL.remove(); if (view.open) view.close(); delete dlg.dataset.busy; tutupD(); dlg.removeAttribute('style'); camStop(); cerahTutup(); page.replaceChildren();
  await Promise.allSettled(S.photos.map(p => p.saving)); await new Promise(r => setTimeout(r, 60)); for (const p of S.photos) if (p.url) URL.revokeObjectURL(p.url);
  try { (await openDB()).close(); } catch {} _db = null; clearTimeout(saveT); saveT = 0; P = a.P; tour = null; undoStack = []; pick = null; semakLid = null; cerahK = ''; Object.assign(S, { proj: null, lanes: [], houses: [], photos: [], lid: null, hid: null, sel: null, free: false, isi: null, bukti: null }); $('#toast').className = ''; await buangDB(); await go('home');
}
TL.addEventListener('click', async e => {
  e.stopPropagation(); const t = e.target.closest('[data-t]')?.dataset.t; if (!t || !tour) return; const s = langkahT();
  if (t === 'skip') return tamatLatihan(); if (t === 'next') return s.last ? tamatLatihan() : pergiT(tour.i + 1);
  if (!tour.win && !tour.buat) { const a = tour; a.buat = true; try { await s.show(); } catch (x) { console.error(x); } a.buat = false; detikT(); }
});
A.caraGuna = async () => { const v = await sheet('<h2>Cara guna</h2><p>Belajar sambil buat dengan rumah latihan. Projek sebenar tidak disentuh.</p><button class="btn wide pri" data-v="semua">Semua, dari mula</button><button class="btn wide" data-v="snap">Snap depan rumah</button><button class="btn wide" data-v="bel">Lorong belakang</button><button class="btn wide" data-v="siap">Semak dan simpan</button><button class="btn wide plain" data-v="">Tutup</button>'); if (v) await mulaLatihan(v); };
addEventListener('resize', () => tour && requestAnimationFrame(detikT));

for (const [id, h] of Object.entries({ camBack: ic('back'), bUndo: `<span class="pu">${ic('undo')}Undo</span>`, bGal: ic('img') + '<span class="lg">Galeri</span>', bNat: ic('phone') + '<span class="lg">Kamera telefon</span>', bTorch: ic('torch') })) $('#' + id).innerHTML = h;
(async () => {
  try { if (P.pid && P.screen && P.screen !== 'home' && await loadProject(P.pid)) { S.hid = P.hid; if (P.screen === 'cam') return await shoot(P.lid, P.hid, 'proj'); return go(P.screen); } go('home'); }
  catch (e) { page.innerHTML = '<div class="empty"><h2>Storan tidak dapat dibuka</h2><p>Buka app ini dalam Chrome biasa, bukan mod Incognito, dan pastikan telefon masih ada ruang.</p></div>'; console.error(e); }
})();
