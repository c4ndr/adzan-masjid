# Panduan CCTV — Adzan Masjid

Fitur CCTV menampilkan kamera masjid di halaman monitoring admin (`/manajemen/cctv`) dan,
opsional per-kamera, ikut tampil bergilir di layar TV (`/display`) bersama jadwal sholat.

Browser/WebView TV tidak bisa main RTSP (format standar DVR/NVR/kamera IP) secara langsung,
jadi ada relay di server: **mediamtx** menerima/mengubah RTSP jadi HLS, diteruskan ke
browser lewat proxy Next.js (`/api/manajemen/cctv-cameras/.../stream/...` untuk admin,
`/api/display/cctv/...` untuk TV — dua-duanya lewat `lib/manajemen/cctv.ts`).

```
Kamera/DVR/NVR (RTSP) → [ffmpeg transcode, kalau perlu] → mediamtx (HLS) → proxy Next.js → browser/TV
```

## 1. Prasyarat server (sekali saja, per mesin)

### 1.1 mediamtx (relay RTSP → HLS)

Tidak ada di apt — download binary resmi, taruh di `$HOME`, tidak perlu root:

```bash
mkdir -p ~/mediamtx && cd ~/mediamtx
curl -sL -o mediamtx.tar.gz "https://github.com/bluenviron/mediamtx/releases/latest/download/mediamtx_$(curl -s https://api.github.com/repos/bluenviron/mediamtx/releases/latest | grep -oP '"tag_name": "\K[^"]+')_linux_amd64.tar.gz"
tar xzf mediamtx.tar.gz && rm -f mediamtx.tar.gz
```

Edit `~/mediamtx/mediamtx.yml` — poin pentingnya:

```yaml
api: true
apiAddress: 127.0.0.1:9997   # cuma dipanggil Next.js di mesin yang sama, jangan diekspos

hls: true
hlsAddress: 127.0.0.1:8888   # idem — selalu lewat proxy Next.js, jangan diekspos langsung
hlsVariant: fmp4              # BUKAN "lowLatency" — segmen super pendeknya gampang
                               # bermasalah lewat proxy (lihat Troubleshooting #3)
hlsAlwaysRemux: true           # muxer selalu siap, tidak nunggu viewer pertama
hlsSegmentDuration: 2s          # samakan dengan GOP ffmpeg di bawah (-g)

# RTSP server internal: nyalakan HANYA kalau ada kamera yang butuh transcode (lihat 3.2),
# dikunci loopback — ffmpeg publish balik ke sini, tidak pernah diekspos ke luar
rtsp: true
rtspTransports: [tcp]
rtspAddress: 127.0.0.1:8554

# Matikan semua yang tidak dipakai
rtmp: false
webrtc: false
srt: false
moq: false   # defaultnya BUKAN loopback kalau tidak dimatikan manual

paths:
  all_others:
```

Systemd **user** service (tidak perlu sudo, pola sama semua service lain di server ini):

```bash
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/mediamtx.service <<'EOF'
[Unit]
Description=mediamtx (relay RTSP->HLS CCTV)
After=network.target

[Service]
WorkingDirectory=/home/candra/mediamtx
ExecStart=/home/candra/mediamtx/mediamtx /home/candra/mediamtx/mediamtx.yml
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now mediamtx.service
curl -s http://127.0.0.1:9997/v3/paths/list   # harus balas JSON kosong kalau sehat
```

### 1.2 ffmpeg (cuma perlu kalau ada kamera H.265 — lihat 3.2)

Juga tidak perlu root — static build:

```bash
mkdir -p ~/ffmpeg && cd ~/ffmpeg
curl -sLo ffmpeg.tar.xz https://johnvansickle.com/ffmpeg/releases/ffmpeg-release-amd64-static.tar.xz
tar xf ffmpeg.tar.xz --strip-components=1
rm -f ffmpeg.tar.xz
~/ffmpeg/ffmpeg -version
```

### 1.3 Env var aplikasi

`.env` butuh `CCTV_CREDENTIALS_KEY` (kunci AES-256-GCM 64 karakter hex, buat enkripsi RTSP
URL/password di database — lihat `.env.example`):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 2. Alur umum menambah kamera (lewat UI, kasus normal/H.264)

Untuk kamera yang **outputnya H.264** (kebanyakan NVR + kamera WiFi murah), tidak perlu
sentuh server/config sama sekali:

1. Login admin → **CCTV** (menu "Tampilan TV" di sidebar) → `/manajemen/cctv`.
2. **Tambah kamera**: isi nama + RTSP URL lengkap (`rtsp://user:password@ip:port/path`).
3. Simpan — backend otomatis enkripsi URL-nya dan daftarkan path ke mediamtx
   (`lib/manajemen/cctv.ts` → `registerMediamtxPath`, bikin path mediamtx mode `source:`
   biasa, tarik RTSP langsung tanpa transcode).
4. Cek tile monitoring di halaman yang sama — kalau videonya muncul, selesai.
5. Toggle "Sertakan di slide TV" kalau mau kamera itu ikut rotasi `/display`.

**Kalau video tidak muncul ("Stream tidak tersedia")**, kemungkinan besar codec-nya bukan
H.264 (lihat bagian 3.2) — cek dulu sebelum curiga ke hal lain.

## 3. Menemukan RTSP URL yang benar (DVR/NVR)

Tiap merk/board DVR-NVR punya konvensi path RTSP sendiri-sendiri — tidak ada satu
format universal. Cara paling cepat cari tahu:

### 3.1 Cek dari dalam (kalau bisa akses CMS/app resminya)

- Buka software CMS resminya (XMEye, SmartPSS, iVMS, CMS generik, dst) → device yang sudah
  terhubung → cari menu "Modify"/"Remote Config"/ikon gerigi → **Network/RTSP** — kadang
  contoh URL-nya ditampilkan langsung di situ.
- Kalau tidak ada menu itu, coba cek web admin DVR-nya sendiri (bukan CMS) di browser —
  **tapi** banyak board lama mewajibkan plugin ActiveX cuma buat *apa pun* di halaman itu;
  kalau begitu, lewati saja, jangan install plugin asing yang tidak jelas keamanannya.

### 3.2 Cek manual lewat terminal (paling pasti)

Butuh `ffmpeg`/`ffprobe` (lihat 1.2) dan kredensial RTSP yang valid (username/password —
**beda** dari akun cloud app/P2P kalau ada, itu akun terpisah). Coba beberapa kandidat path
umum, satu-satu, lihat responsnya:

```bash
# Dahua-style (paling umum ditemukan di board OEM generik/Xiongmai/"H264DVR")
ffmpeg -rtsp_transport tcp -i 'rtsp://USER:PASS@IP:554/cam/realmonitor?channel=1&subtype=0' -frames:v 1 -update 1 test1.jpg

# Gaya numerik channel_stream (kadang DIABAIKAN diam-diam, selalu balik ke channel 1 —
# JANGAN percaya 200 OK doang, screenshot-nya WAJIB dibandingkan dulu!)
ffmpeg -rtsp_transport tcp -i 'rtsp://USER:PASS@IP:554/0_0' -frames:v 1 -update 1 test2.jpg

# Hikvision-style
ffmpeg -rtsp_transport tcp -i 'rtsp://USER:PASS@IP:554/Streaming/Channels/101' -frames:v 1 -update 1 test3.jpg
```

Ganti `channel=1` jadi `channel=2`, `3`, dst untuk tiap channel DVR/NVR multi-kamera —
**wajib buka & bandingkan isi `testN.jpg`-nya satu-satu** (jangan cuma percaya "200 OK"),
karena sebagian board diam-diam selalu balik ke channel 1 berapa pun angka yang diminta.

`Stream #0:0: Video: ...` di output `ffmpeg`/`ffprobe` menunjukkan codec-nya — ini yang
menentukan langkah berikutnya.

### 3.3 Kalau codec-nya H.264 → langsung lewat UI (bagian 2)

### 3.4 Kalau codec-nya H.265/HEVC → perlu transcode manual di mediamtx

Banyak board "HD Turbo H.265" / sejenisnya cuma kirim H.265 murni, tanpa sub-stream H.264 —
kebanyakan browser/WebView TV tidak bisa decode itu lewat hls.js. Solusinya: ffmpeg
transcode H.265→H.264 di server, lewat `runOnInit` di `~/mediamtx/mediamtx.yml` (BUKAN
`source:` biasa, dan BUKAN `runOnDemand` — lihat Troubleshooting #2 soal kenapa harus
`runOnInit`):

```yaml
paths:
  nama-stream-key:   # samakan dengan streamKey yang didaftarkan di /manajemen/cctv
    runOnInit: /home/candra/ffmpeg/ffmpeg -rtsp_transport tcp -i 'rtsp://USER:PASS@IP:554/path/yang/benar' -vf scale=640:-2 -c:v libx264 -preset veryfast -tune zerolatency -b:v 700k -maxrate 700k -bufsize 1000k -g 40 -c:a aac -b:a 48k -f rtsp rtsp://127.0.0.1:$RTSP_PORT/$MTX_PATH
    runOnInitRestart: true
```

Catatan nilai-nilai di atas (sesuaikan kalau perlu):
- `-vf scale=640:-2` — turunkan resolusi; buat tampilan slide TV/monitoring kecil, resolusi
  asli DVR (bisa 1920x1080 ke atas) cuma buang-buang bandwidth upload rumah.
- `-b:v 700k -maxrate 700k -bufsize 1000k` — batasi bitrate; tanpa ini, satu kamera bisa
  >3 Mbps, berat untuk beberapa kamera sekaligus.
- `-g 40` — keyframe tiap 40 frame (2 detik @20fps) — **harus cocok** dengan
  `hlsSegmentDuration` di config global (poin 1.1), supaya mediamtx tidak perlu meregangkan
  durasi segmen nunggu keyframe berikutnya.
- Field `rtspUrlEncrypted` yang disimpan lewat form admin tetap diisi dengan URL **asli**
  (RTSP sumber, H.265) untuk dokumentasi/referensi — path mediamtx yang sebenarnya dipakai
  mengikuti definisi `runOnInit` manual ini, BUKAN hasil `registerMediamtxPath()` otomatis
  (keterbatasan saat ini, lihat Troubleshooting #1).

Setelah edit, restart: `systemctl --user restart mediamtx.service`, lalu cek
`curl http://127.0.0.1:9997/v3/paths/get/nama-stream-key` — field `"ready": true` berarti
transcode-nya jalan.

## 4. Menambah kamera WiFi/IP standalone (bukan dari DVR)

Konsepnya sama persis dengan bagian 3, dengan tambahan ini:

1. **Jalur jaringan** — kamera itu harus bisa dijangkau server ini. Kalau di jaringan lokal
   yang berbeda (mis. di lokasi lain, atau di belakang router/ONT yang belum ada jalurnya),
   perlu port-forward baru di router/ONT di lokasi kamera itu (TCP port RTSP-nya, biasanya
   554) mengarah ke IP lokal kamera.
2. **Aktifkan RTSP lokal** — kamera WiFi murah yang dijual dengan app cloud (V380, CamHi,
   Yoosee, Tapo, EZVIZ, dll) **biasanya tetap punya RTSP lokal**, walau disembunyikan di
   menu "Advanced/Pengaturan Lanjutan" app-nya (toggle "Enable RTSP" + password RTSP
   terpisah dari login app/cloud). Device yang benar-benar cloud-only tanpa opsi ini jauh
   lebih jarang, tapi ada.
3. Cek codec-nya (bagian 3.2) — kamera WiFi konsumer kebanyakan H.264 (lebih mudah dari DVR
   di atas), tapi tetap wajib dicek, jangan diasumsikan.

## 5. Troubleshooting

1. **Kamera baru ditambah lewat UI tapi stream-nya tidak pernah transcode (H.265 tetap
   tidak jalan)** — ini keterbatasan arsitektur saat ini: `registerMediamtxPath()` di
   `lib/manajemen/cctv.ts` cuma bikin path mode `source:` biasa (RTSP langsung), belum ada
   opsi "transcode" dari UI. Untuk kamera H.265, WAJIB tambah manual ke `mediamtx.yml`
   seperti bagian 3.4, lalu restart mediamtx — belum otomatis dari form admin.

2. **Layar TV kedip-kedip / sering blank hitam waktu CCTV tampil** — dua penyebab yang
   pernah ketemu, cek urutan ini:
   - **Cold-start on-demand**: kalau path mediamtx pakai `runOnDemand` (bukan `runOnInit`)
     dan rotasi slide TV-nya lebih lama dari total `runOnDemandCloseAfter`, ffmpeg-nya mati
     tiap kali gantian kamera lalu harus nyala dingin lagi pas gilirannya tiba — hls.js
     keburu dapat manifest kosong. Fix: pakai `runOnInit` (selalu nyala) kalau kameranya
     memang rutin masuk rotasi TV.
   - **Bug React di `components/display/cctv-slide.tsx`**: kalau `onAdvance` (atau callback
     apa pun yang berubah tiap render, mis. karena ada jam yang update tiap detik di
     halaman) masuk dependency array `useEffect` yang bikin koneksi `hls.js`, efeknya
     dibongkar-pasang ulang setiap kali parent re-render — persis gejala ini. Simpan
     callback seperti itu di `useRef` (lihat `onAdvanceRef` di file yang sama), jangan
     taruh langsung di dependency array.

3. **"Stream tidak tersedia" padahal mediamtx sehat (`ready: true` di API-nya)** —
   mediamtx menaruh `?session=<uuid>` di URL playlist/segmen turunan HLS-nya sendiri
   (wajib, bukan cuma cookie). Proxy (`proxyHlsSegment` di `lib/manajemen/cctv.ts`) WAJIB
   meneruskan query string asli (`req.nextUrl.search`) ke mediamtx — kalau ada yang
   mengubah proxy ini di kemudian hari dan lupa teruskan query string, gejalanya persis
   begini.

4. **DVR board generik ("H264DVR", Xiongmai/XMEye-family) auth RTSP-nya beda dari akun
   CMS/web** — jangan asumsikan password yang sudah terbukti jalan di satu tempat (CMS,
   web admin) otomatis jalan juga di RTSP; kadang beda tabel akun. Uji dulu pakai `ffmpeg`
   manual (bagian 3.2) sebelum masukkan ke form admin.

5. **Path RTSP playback/rekaman (bukan live)** — belum didukung. DVR board seperti di atas
   ternyata mengabaikan parameter waktu (`starttime=...`) di URL RTSP playback-style dan
   diam-diam balik ke live view. Melihat rekaman lama butuh bicara protokol native DVR-nya
   (biasanya port 34567, dipakai software CMS resmi) — bukan RTSP biasa, belum
   diimplementasikan.
