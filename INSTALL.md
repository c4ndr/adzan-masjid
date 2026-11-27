# Panduan Instalasi — Adzan Masjid (TV Jadwal Sholat + Manajemen Masjid)

Panduan ini untuk memasang aplikasi ini dari nol di STB (set-top box/Android TV box yang
di-reflash Armbian) atau mesin Linux apa pun (Debian/Ubuntu/Armbian), lalu memakainya sebagai
layar signage jadwal sholat masjid. Semua perintah diuji di Debian/Ubuntu-based (termasuk
Armbian, yang berbasis Debian) — arsitektur CPU (ARM/aarch64/armhf maupun x86_64) tidak
masalah, semua paket di bawah tersedia untuk keduanya.

Aplikasi ini **web app** (Next.js) + **database MySQL** — bukan file APK yang tinggal pasang.
Begitu server-nya jalan, layar TV tinggal buka browser (atau pakai APK WebView terpisah)
mengarah ke `http://<ip-server>:3004/display`.

**Masjid tanpa internet:** jadwal sholat & kalender Hijriah normalnya diambil online dari
Aladhan (sumber yang dipakai Kemenag), tapi kalau internet mati/tidak ada sama sekali, layar TV
otomatis beralih ke perhitungan lokal (astronomis, di perangkat sendiri) — akurasinya sudah
divalidasi sangat dekat (beda hitungan menit) dengan jadwal resmi. Supaya hitungan lokal ini
benar, pastikan **zona waktu sistem STB diset sesuai lokasi masjid** sebelum dipakai:

```bash
sudo timedatectl set-timezone Asia/Jakarta   # ganti sesuai lokasi: Asia/Makassar, Asia/Jayapura, dst.
```

## 1. Yang dibutuhkan

- STB/Linux board dengan Armbian (atau Debian/Ubuntu versi berapa pun yang masih didukung), RAM
  minimal 1 GB (2 GB lebih nyaman kalau databasenya juga di mesin yang sama).
- Akses `sudo` / root di mesin itu.
- Node.js **22** atau lebih baru.
- MySQL 8 atau MariaDB 10.6+ (bisa di mesin yang sama atau mesin lain di jaringan yang sama).
- Git.
- Koneksi internet (buat download paket & kode).

## 2. Langkah 1 — Siapkan sistem

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git build-essential
```

`build-essential` dibutuhkan karena beberapa dependency npm (bcryptjs dkk) kadang perlu
kompilasi native saat `npm install` di arsitektur ARM.

## 3. Langkah 2 — Install Node.js 22

Pakai repo resmi NodeSource (otomatis pilih build yang cocok untuk ARM/x86_64):

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v   # pastikan keluar v22.x.x
```

## 4. Langkah 3 — Install MySQL (atau MariaDB)

Pilih salah satu — kalau STB-nya ARM 32-bit lama, MariaDB biasanya lebih ringan & tersedia:

```bash
# MariaDB (disarankan untuk STB/ARM lama)
sudo apt install -y mariadb-server
sudo systemctl enable --now mariadb

# ATAU MySQL
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
```

Amankan instalasinya (set password root, dsb):

```bash
sudo mysql_secure_installation
```

## 5. Langkah 4 — Buat database & user

Masuk ke MySQL sebagai root:

```bash
sudo mysql
```

Jalankan (ganti `GANTI_PASSWORD_INI` dengan password acak yang kuat — simpan baik-baik, dipakai
lagi di langkah 7):

```sql
CREATE DATABASE adzan_masjid CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'adzan_masjid'@'localhost' IDENTIFIED BY 'GANTI_PASSWORD_INI';
GRANT ALL PRIVILEGES ON adzan_masjid.* TO 'adzan_masjid'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

(Kalau nanti mau jalankan test otomatis proyek ini juga, buat satu lagi database bernama
`adzan_masjid_test` dengan grant yang sama — tidak wajib buat instalasi produksi biasa.)

## 6. Langkah 5 — Download kode aplikasi

Buat user khusus untuk menjalankan aplikasi ini (lebih aman daripada pakai root) — ganti
`adzanmasjid` dengan nama apa pun yang Anda suka, atau pakai user yang sudah ada:

```bash
sudo adduser adzanmasjid   # ikuti prompt-nya (password dkk)
sudo su - adzanmasjid
git clone <URL_REPO_GITHUB_ANDA> adzan-masjid
cd adzan-masjid
```

## 7. Langkah 6 — Konfigurasi `.env`

```bash
cp .env.example .env
nano .env
```

Isi minimal:

```env
DATABASE_URL="mysql://adzan_masjid:GANTI_PASSWORD_INI@localhost:3306/adzan_masjid"
SESSION_SECRET="..."
```

`SESSION_SECRET` harus string acak panjang (dipakai menandatangani sesi login) — generate dengan:

```bash
openssl rand -hex 32
```

Salin hasilnya ke `SESSION_SECRET`.

Kalau user Linux yang menjalankan aplikasi **bukan** `candra` (default), tambahkan juga dua
baris ini di `.env` (sesuaikan dengan home folder user Anda — lihat `.env.example` untuk
contoh lengkapnya):

```env
UPLOADS_DIR="/home/adzanmasjid/adzan-masjid-uploads"
ATTACHMENTS_DIR="/home/adzanmasjid/adzan-masjid-attachments"
```

## 8. Langkah 7 — Install dependencies

```bash
npm install
```

## 9. Langkah 8 — Migrasi database

```bash
npx prisma generate
npx prisma migrate deploy
```

Ini membuat semua tabel yang dibutuhkan di database `adzan_masjid` sesuai skema terbaru.

## 10. Langkah 9 — Build aplikasi

```bash
npm run build
```

Build Next.js versi "standalone" (server Node mandiri, tidak butuh `node_modules` penuh
saat jalan) — ada di `.next/standalone/`.

## 11. Langkah 10 — Buat masjid & akun admin pertama

Database masih kosong, belum ada data masjid ataupun akun login. Jalankan skrip interaktif ini
sekali saja:

```bash
node scripts/bootstrap-mosque.mjs
```

Ikuti pertanyaannya (nama masjid, alamat, nama Anda, email login, password — minimal 8
karakter). Setelah itu isi pos dana & kategori keuangan bawaan:

```bash
node scripts/seed-tahap2.mjs
```

## 12. Langkah 11 — Jalankan sebagai service (systemd)

Supaya aplikasi otomatis jalan tiap boot & otomatis restart kalau crash, buat service systemd.
Keluar dulu dari user `adzanmasjid` (`exit`), lalu sebagai root/sudo:

```bash
sudo nano /etc/systemd/system/adzan-masjid.service
```

Isi (sesuaikan `User`, `WorkingDirectory`, dan `Environment` dengan punya Anda — nilai
`DATABASE_URL`/`SESSION_SECRET` harus SAMA PERSIS dengan isi `.env` tadi):

```ini
[Unit]
Description=Adzan Masjid (Next.js standalone)
After=network.target mysql.service mariadb.service

[Service]
User=adzanmasjid
WorkingDirectory=/home/adzanmasjid/adzan-masjid/.next/standalone
Environment=PORT=3004
Environment=HOSTNAME=0.0.0.0
Environment=NODE_ENV=production
Environment=DATABASE_URL=mysql://adzan_masjid:GANTI_PASSWORD_INI@localhost:3306/adzan_masjid
Environment=SESSION_SECRET=ISI_DENGAN_YANG_SAMA_DI_ENV
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Catatan: `HOSTNAME=0.0.0.0` (bukan `127.0.0.1`) supaya bisa diakses dari TV/HP lain di jaringan
yang sama lewat IP STB — pakai `127.0.0.1` kalau mau hanya bisa diakses dari mesin itu sendiri
(misalnya kalau mau ditutupi oleh Nginx/tunnel, lihat langkah 15).

Aktifkan & jalankan:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now adzan-masjid.service
sudo systemctl status adzan-masjid.service
```

Cek log kalau ada masalah:

```bash
sudo journalctl -u adzan-masjid.service -f
```

## 13. Langkah 12 — Buka & login pertama kali

Dari browser di jaringan yang sama, buka:

```
http://<ip-stb-ini>:3004/manajemen/login
```

Login pakai email & password yang dibuat di langkah 10. Dari situ Anda bisa atur profil masjid
(lokasi untuk hitung jadwal sholat, logo, dll) di menu **Pengaturan Masjid**.

## 14. Langkah 13 — Pasang ke layar TV

Buka di TV (lewat browser TV, atau perangkat apa pun yang terhubung ke TV):

```
http://<ip-stb-ini>:3004/display
```

Pertama kali dibuka, layar akan menampilkan **kode 6 karakter + QR** ("belum terhubung").
Dari HP/komputer admin, buka **Tampilan TV → tab Perangkat**, lalu:
- Scan QR-nya (otomatis mengisi kodenya), atau
- Ketik manual kode 6 karakter itu,

lalu beri nama perangkat & klik hubungkan. Layar TV otomatis lanjut menampilkan jadwal sholat
begitu dipasangkan — tidak perlu ketik token panjang apa pun di TV-nya.

## 15. Langkah 14 (opsional) — STB jadi signage mandiri (mode kios)

Kalau STB ini sekaligus yang menampilkan ke TV (bukan cuma server), pasang browser ringan dan
suruh jalan otomatis saat boot:

```bash
sudo apt install -y chromium
```

Buat file autostart (sesuaikan kalau desktop environment-nya beda — contoh ini untuk X11/LXDE
yang umum dipakai image Armbian desktop):

```bash
mkdir -p ~/.config/autostart
cat > ~/.config/autostart/adzan-kiosk.desktop <<'EOF'
[Desktop Entry]
Type=Application
Name=Adzan Masjid Kiosk
Exec=chromium --kiosk --noerrdialogs --disable-infobars --incognito http://localhost:3004/display
X-GNOME-Autostart-enabled=true
EOF
```

Kalau STB-nya berbasis Android (bukan Armbian penuh), lebih gampang pakai APK WebView yang
sudah ada di project `adzan-masjid-tv` (Capacitor) — build APK-nya lalu install biasa lewat
ADB, arahkan ke `http://<ip-stb-ini>:3004/display` (ubah base URL di kode Capacitor-nya sesuai
alamat server Anda).

## 16. Langkah 15 (opsional) — Akses dari luar jaringan lokal

Kalau cuma dipakai di jaringan masjid sendiri, langkah di atas sudah cukup — lewati bagian ini.
Kalau admin perlu kelola dari luar (HP di luar wifi masjid), ada 2 opsi umum:

**a) Reverse proxy + domain sendiri (Nginx + Let's Encrypt)**

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
```

Contoh config Nginx (`/etc/nginx/sites-available/adzan-masjid`):

```nginx
server {
    listen 80;
    server_name adzan.domain-anda.com;
    location / {
        proxy_pass http://127.0.0.1:3004;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/adzan-masjid /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d adzan.domain-anda.com
```

Kalau pakai jalur ini, ganti `HOSTNAME` di service systemd (langkah 12) kembali ke `127.0.0.1`
supaya port 3004 tidak langsung bisa diakses publik tanpa lewat Nginx.

**b) Cloudflare Tunnel** (tidak perlu buka port router sama sekali, domain lewat Cloudflare) —
ikuti panduan resmi [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
lalu arahkan ingress-nya ke `http://localhost:3004`.

## 17. Update aplikasi di kemudian hari

```bash
cd ~/adzan-masjid
git pull
npm install
npx prisma migrate deploy
npm run build
sudo systemctl restart adzan-masjid.service
```

## 18. Troubleshooting singkat

- **Service tidak mau jalan** → `sudo journalctl -u adzan-masjid.service -n 50` buat lihat error
  terakhir. Paling sering: `DATABASE_URL` salah, atau folder `UPLOADS_DIR` tidak bisa ditulis
  user yang menjalankan service.
- **`/display` nyangkut di "Memuat..."** → cek lokasi masjid (lat/long) sudah diisi di
  **Pengaturan Masjid**, jadwal sholat tidak bisa dihitung tanpa itu.
- **`prisma migrate deploy` gagal minta "reset"** → JANGAN pernah pilih reset kalau databasenya
  sudah ada isi penting. Backup dulu (`mysqldump`) lalu cari tahu migrasi mana yang bentrok.
- **Upload file/gambar gagal** → pastikan folder `UPLOADS_DIR` ada & writable:
  `sudo -u adzanmasjid mkdir -p /home/adzanmasjid/adzan-masjid-uploads`.
