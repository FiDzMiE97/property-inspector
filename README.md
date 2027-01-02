# Property Inspector

App gambar tapak untuk telefon Android. Snap bebas, gambar tersusun ikut lorong dan nombor rumah, dan boleh ditanda Depan, Sisi, Belakang atau Plat bila-bila masa.

## Pasang
Buka alamat app dalam Chrome dan tekan **Pasang**. Selepas itu app boleh dibuka tanpa internet.

## Pusing blok
Pilihan untuk taman besar: depan Barisan 1, lorong belakang sekali jalan, kemudian depan Barisan 2. Kodnya dalam `blok.js`. Cara biasa kekal sebagai asal.

## Snap dan Next
Snap mengambil gambar rumah semasa, Next pindah ke rumah sebelah. Jika staff berjalan dan snap tanpa menekan Next, app bertanya sama ada gambar itu rumah baru. Hadnya dalam saat, diisi di skrin projek dan disimpan ikut projek (`proj.tanya`, `saatTanya` di `app.js`).

## Kamera
Auto ada tiga tahap (`SAIZ` di `kamera.js`): 2560 x 1920, 1920 x 1440 dan 1280 x 960. Ia turun jika preview bawah 18 bingkai sesaat (`camLaras`).

Chrome Android tidak memberi zum bawah 1×, jadi 0.5× membuka kamera belakang yang lain (`cariLensa`, `tukarLensa` di `kamera.js`). Butang itu disorok jika telefon tidak menunjukkannya. Lensa yang salah boleh ditukar dalam Tetapan. Tekan pada gambar dan seret matahari untuk cerah; jika kamera tidak menyokong pendedahan, app mencerahkan gambar sendiri (`cerahkan`). Cerah kembali automatik bila tukar rumah.

Fokus tekan (`fokusDi`) masih percubaan dan disimpan dalam satu commit berasingan. Untuk membuang fokus sahaja, `git revert` commit "Fokus tekan (percubaan)".

## Belakang
Mod biasa dan Pusing blok: satu gambar setiap sisi, kemudian app next sendiri. Gambar dari lorong belakang terus berlabel Belakang. Rumah yang tertinggal kekal sebagai kotak kosong (`bskip`: 1 tertinggal, 2 tak dapat snap, 3 tiada akses). Lorong boleh dimulakan dari belakang (`dulu` dalam `blok.js`): Rumah 1 ialah rumah pertama yang disnap di depan. Gambar bukti disimpan sekali dan disalin ke folder setiap rumah tiada akses semasa eksport.

## Data
Gambar disimpan dalam telefon sahaja. Eksport ZIP, PDF atau sandaran sebelum membuang app atau memadam data Chrome. Jangan muat naik gambar tapak ke repository ini.

## Simpan ke folder
`writeFolders` dalam `eksport.js` menulis beberapa gambar serentak dan langkau gambar yang sudah ada. Senarainya disimpan dalam `data-inspector.json` di folder projek; tanpanya, eksport seterusnya bermula dalam folder baru. Fail lama hanya dibuang jika staff menekan butangnya.

## Cara guna
Latihan dalam app ada di hujung `app.js` (`T_SNAP`, `T_BEL`, `T_SIAP`). Ia guna storan `-latihan` yang dipadam selepas tamat. Bila butang atau aliran app berubah, kemas kini langkahnya sekali.

## Kemas kini
Push sahaja, tiada nombor versi untuk dinaikkan. App membanding failnya dengan yang di internet dan menunjukkan **Versi baru sudah sedia** di senarai projek. Kalau butang tak ditekan, versi baru masuk sendiri bila app dibuka semula. Fail baru yang app perlukan mesti ditambah dalam `F` di `sw.js`.

## Kembali ke versi lama
Versi sebelum Pusing blok disimpan dalam cabang `versi-lama`, dan versi sebelum Snap dan Next disimpan dalam `versi-sebelum-snap-next`, dan versi sebelum laluan belakang baru dalam `versi-sebelum-belakang`, dan versi sebelum mula dari belakang dalam `versi-sebelum-mula-belakang`, dan versi sebelum pilihan Cepat, Biasa, Lambat dalam `versi-sebelum-tanya`, dan versi sebelum saat, 0.5× dan cerah dalam `versi-sebelum-cerah`, dan versi sebelum simpan ke folder yang boleh disambung dalam `versi-sebelum-folder`, dan versi sebelum label Belakang automatik dalam `versi-sebelum-label-belakang`, dan versi sebelum Cara guna dalam `versi-sebelum-cara-guna`. Pulihkan fail daripada cabang itu, tetapi **biarkan `blok.js`**, kerana telefon yang masih guna versi baru perlukannya untuk mengesan versi yang dipulihkan. Gambar dalam telefon tidak terjejas.

Fon: Fira Sans, lesen SIL Open Font License 1.1.
