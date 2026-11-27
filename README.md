# Adzan Masjid

Signage jadwal sholat & pengumuman untuk TV masjid, plus panel manajemen keuangan masjid
(kas, program, aset, laporan) dalam satu sistem — Next.js + MySQL (Prisma).

- `/display` — tampilan untuk TV (jadwal sholat, hitung mundur iqomah, slide, bagan
  kepengurusan, dll). Dipasangkan ke akun masjid lewat kode pairing, bukan login manual.
- `/manajemen` — panel admin: keuangan & pos dana, program & anggaran, aset, jadwal petugas,
  tampilan & konten TV, laporan, kepengurusan masjid, dan pengaturan masjid.

## Instalasi

Lihat [`INSTALL.md`](./INSTALL.md) untuk panduan lengkap dari nol (termasuk cara pasang di
STB/Android TV box yang di-reflash Armbian).

## Development

```bash
npm install
cp .env.example .env   # isi DATABASE_URL & SESSION_SECRET
npx prisma generate
npx prisma migrate deploy
npm run dev
```

## Test

```bash
npm test
```

Test jalan terhadap database terpisah (`adzan_masjid_test`, lihat `.env.test`) — tidak pernah
menyentuh data produksi.
