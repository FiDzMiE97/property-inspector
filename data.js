// Storan luar talian. Nama DB mesti unik: semua app di github.io yang sama berkongsi storan.
// Dalam folder /uji/ app ialah versi ujian: storan, tetapan dan cache berasingan daripada versi biasa.
const UJI = location.pathname.includes('/uji/') ? '-uji' : '', DB_NAME = 'property-inspector-v1' + UJI;
const LABELS = ['Depan', 'Sisi', 'Belakang', 'Plat'];
const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
const S = { proj: null, lanes: [], houses: [], photos: [], lid: null, hid: null, sel: null };

let _db, tour = null; // tour: latihan Cara guna sedang berjalan, dengan storan berasingan
function openDB() {
  return _db ||= new Promise((ok, no) => {
    const r = indexedDB.open(DB_NAME + (tour ? '-latihan' : ''), 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('projects', { keyPath: 'id' });
      for (const s of ['lanes', 'houses', 'photos']) d.createObjectStore(s, { keyPath: 'id' }).createIndex('pid', 'pid');
      d.createObjectStore('full'); // gambar penuh, kunci = id gambar
    };
    r.onsuccess = () => { r.result.onclose = () => _db = null; ok(r.result); };
    r.onerror = () => { _db = null; no(r.error); };
  });
}
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function tx(stores, fn) {
  const d = await openDB();
  return new Promise((ok, no) => {
    const t = d.transaction(stores, 'readwrite', { durability: 'strict' });
    t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error || new Error('Gagal simpan'));
    fn(t);
  });
}
const put = (store, v) => tx([store], t => t.objectStore(store).put(v));
const get = async (store, id) => req((await openDB()).transaction(store).objectStore(store).get(id));
const all = async store => req((await openDB()).transaction(store).objectStore(store).getAll());
const byPid = async (store, pid) => req((await openDB()).transaction(store).objectStore(store).index('pid').getAll(pid));

/* ---------- gambar ---------- */
const bare = p => ({ id: p.id, pid: p.pid, hid: p.hid, label: p.label, m: p.m || '', t: p.t, w: p.w, h: p.h, del: p.del || 0, thumb: p.thumb });
function addPhoto(p, blob) {
  return tx(['photos', 'full'], t => { t.objectStore('full').put(blob, p.id); t.objectStore('photos').put(bare(p)); });
}
async function putPhotos(list) {
  await Promise.allSettled(list.map(p => p.saving));
  list = list.filter(p => !p.failed);
  if (list.length) await tx(['photos'], t => list.forEach(p => t.objectStore('photos').put(bare(p))));
}
const thumbURL = p => p.url || (p.url = p.thumb ? URL.createObjectURL(p.thumb) : '');

/* ---------- projek ---------- */
async function loadProject(pid) {
  await Promise.allSettled(S.photos.map(p => p.saving)); // gambar yang masih disimpan mesti masuk DB dahulu
  for (const p of S.photos) if (p.url?.startsWith('blob:')) URL.revokeObjectURL(p.url);
  const proj = await get('projects', pid);
  if (!proj) return false;
  const [l, h, p] = await Promise.all(['lanes', 'houses', 'photos'].map(s => byPid(s, pid)));
  Object.assign(S, { proj, lanes: l.sort((a, b) => a.order - b.order), houses: h, photos: p, lid: null, hid: null, sel: null });
  return true;
}
const lane = id => S.lanes.find(l => l.id === id);
const house = id => S.houses.find(h => h.id === id);
const laneName = l => l?.name || 'Tanpa nama lorong';
const housesOf = lid => S.houses.filter(h => h.lid === lid).sort((a, b) => a.order - b.order);
const photosOf = hid => S.photos.filter(p => p.hid === hid && !p.del && p.m !== 'X').sort((a, b) => a.t - b.t);
// p.m ialah sisi semasa snap: A dari depan, B dari lorong belakang, X gambar bukti belakang tiada akses. Ia bukan label dan tidak ditunjuk pada gambar.
const sisi = p => p.m || (p.label === 'Belakang' ? 'B' : 'A');
// Bilangan gambar setiap rumah mengikut sisi, dikira sekali untuk semua rumah.
const kiraRumah = () => { const m = new Map(); for (const p of S.photos) if (!p.del && p.m !== 'X') { let s = m.get(p.hid); if (!s) m.set(p.hid, s = { n: 0, A: 0, B: 0 }); s.n++; s[sisi(p)]++; } return m; };
const ikutSisi = ps => [...ps].sort((a, b) => (sisi(a) > sisi(b)) - (sisi(a) < sisi(b)) || a.t - b.t); // depan dahulu, kemudian ikut masa
const filled = lid => housesOf(lid).filter(h => photosOf(h.id).length);
const lanePhotos = lid => { const s = new Set(housesOf(lid).map(h => h.id)); return S.photos.filter(p => !p.del && p.m !== 'X' && s.has(p.hid)); };
// Gambar bukti disimpan sekali sahaja dan disalin ke setiap folder rumah semasa eksport. h.bskip: 1 tertinggal, 2 tak dapat snap, 3 tiada akses.
const adaB = h => photosOf(h.id).some(p => sisi(p) === 'B'), buktiOf = h => h.bskip === 3 && !adaB(h) ? (h.bukti || []).map(i => S.photos.find(p => p.id === i && !p.del)).filter(Boolean) : [];
const statusB = h => adaB(h) ? 'Ada' : ['', 'Tertinggal', 'Tidak dapat snap', 'Tiada akses'][h.bskip || 0];
const houseName = h => h.no || 'Rumah ' + (housesOf(h.lid).indexOf(h) + 1);
const unsaved = l => lanePhotos(l.id).length > 0 && (l.changed || 0) > (l.saved || 0);

async function touch(lid) { const l = lane(lid); if (l) { l.changed = Date.now(); await put('lanes', l); } }
async function newLane(name = '') {
  const l = { id: uid(), pid: S.proj.id, name: name.trim(), order: (S.lanes.at(-1)?.order || 0) + 1, step: 0, changed: 0, saved: 0 };
  S.lanes.push(l); await put('lanes', l); return l;
}
async function newHouse(lid, after) {
  const hs = housesOf(lid), i = after ? hs.indexOf(after) : hs.length - 1, a = hs[i], b = hs[i + 1];
  const h = { id: uid(), pid: S.proj.id, lid, no: '', auto: false, note: '', order: !a ? 1 : b ? (a.order + b.order) / 2 : a.order + 1 };
  S.houses.push(h); await put('houses', h); return h;
}
async function removeHouses(ids) {
  S.houses = S.houses.filter(h => !ids.includes(h.id));
  await tx(['houses'], t => ids.forEach(i => t.objectStore('houses').delete(i)));
}
async function wipePhotos(list) {
  const ids = new Set(list.map(p => p.id));
  await tx(['photos', 'full'], t => ids.forEach(i => { t.objectStore('photos').delete(i); t.objectStore('full').delete(i); }));
  S.photos = S.photos.filter(p => !ids.has(p.id));
}
async function deleteLane(lid) {
  const hs = housesOf(lid).map(h => h.id);
  await wipePhotos(S.photos.filter(p => hs.includes(p.hid))); await removeHouses(hs);
  S.lanes = S.lanes.filter(l => l.id !== lid);
  await tx(['lanes'], t => t.objectStore('lanes').delete(lid));
}
async function deleteProject(pid) {
  const [l, h, p] = await Promise.all(['lanes', 'houses', 'photos'].map(s => byPid(s, pid)));
  await tx(['projects', 'lanes', 'houses', 'photos', 'full'], t => {
    t.objectStore('projects').delete(pid); t.objectStore('full').delete('folder:' + pid);
    l.forEach(x => t.objectStore('lanes').delete(x.id)); h.forEach(x => t.objectStore('houses').delete(x.id));
    p.forEach(x => { t.objectStore('photos').delete(x.id); t.objectStore('full').delete(x.id); });
  });
}
async function space() {
  try { const e = await navigator.storage.estimate(); return { free: e.quota - e.usage, shots: Math.floor((e.quota - e.usage) / [2.3e6, 1.3e6, .7e6][tahap()]) }; } catch { return null; }
}
