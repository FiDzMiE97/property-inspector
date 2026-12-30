// App dibuka daripada salinan dalam telefon, jadi laju dan boleh guna tanpa internet.
// Versi baru dikesan dengan membanding kandungan fail di internet, jadi TIADA nombor versi untuk dinaikkan.
// Ia dipasang bila pengguna tekan Kemas kini, atau sendiri bila app dibuka semula. Fail baru app: tambah dalam F.
const P=location.pathname.includes('/uji/')?'pinsuji-':'pinspect-',C=P+'guna',N=P+'baru',F=['./','style.css','data.js','kamera.js','eksport.js','blok.js','app.js','manifest.webmanifest','icon-192.png','icon-512.png','icon-mask.png','fira-Medium.woff','fira-Bold.woff'],S=new URL('./',location.href).pathname;
const tarikh=r=>Date.parse(r?.headers.get('last-modified')||'')||0,versi=async()=>tarikh(await(await caches.open(C)).match('./'));
const ambil=async()=>{const r=await Promise.all(F.map(f=>fetch(new Request(f,{cache:'no-cache'}))));if(r.some(x=>!x.ok||x.redirected))throw Error('fail tidak lengkap');return r};
const isi=async(k,r)=>{const c=await caches.open(k);for(let i=F.length-1;i>=0;i--)await c.put(F[i],r[i])}; // './' ditulis akhir sekali sebagai tanda lengkap
const sama=(a,b)=>{if(a.byteLength!==b.byteLength)return false;a=new Uint8Array(a);b=new Uint8Array(b);for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true};
let kerja=null;const ikut=fn=>kerja=(kerja||Promise.resolve()).catch(()=>{}).then(fn); // satu kerja pada satu masa
const semak=()=>ikut(async()=>{const c=await caches.open(C),r=await ambil(),dulu=await c.match('./');
  if(!dulu){await isi(C,r);return'sama'}
  if(tarikh(r[0])&&tarikh(r[0])<tarikh(dulu))return'sama'; // pelayan beri salinan lebih lama
  let beza=false;for(let i=0;i<F.length&&!beza;i++){const a=await c.match(F[i]);beza=!a||!sama(await a.arrayBuffer(),await r[i].clone().arrayBuffer())}
  await caches.delete(N);if(!beza)return'sama';await isi(N,r);return'baru'});
const pakai=async()=>{if(!await caches.has(N))return;const n=await caches.open(N);if(!await n.match('./'))return;const r=await Promise.all(F.map(f=>n.match(f)));if(r.every(Boolean)){await isi(C,r);await caches.delete(N)}}; // tidak menunggu semakan, supaya line lemah tidak melambatkan app dibuka
// Telefon yang masih ada versi bernombor (pinspect-9 dan ke bawah) menunggu butang Kemas kini yang lama, iaitu mesej 'skip'.
addEventListener('install',e=>e.waitUntil(semak().then(()=>caches.keys()).then(k=>{if(!k.some(x=>/^pinspect-\d+$/.test(x)))return skipWaiting()})));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith(P)&&x!==C&&x!==N).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('message',e=>{const p=e.ports[0],t=e.data;if(t==='skip')return skipWaiting();if(!p)return;
  e.waitUntil((async()=>{let s='ok';try{if(t==='semak')s=await semak();else if(t==='pakai')await pakai()}catch(x){s='gagal'}p.postMessage({s,v:await versi().catch(()=>0)})})())});
addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(S))return;
  const n=u.pathname.slice(S.length),k=n===''||n==='index.html'?'./':n;if(!F.includes(k))return;
  e.respondWith((async()=>{
    if(k==='./'&&q.mode==='navigate'&&(await clients.matchAll({type:'window'})).length<2)await pakai().catch(()=>{});
    return await(await caches.open(C)).match(k)||fetch(q)})())});
