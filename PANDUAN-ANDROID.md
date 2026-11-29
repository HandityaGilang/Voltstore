# VoltStore di Android dan PC rumah

PWA sudah disiapkan dalam public/. Database operasional tetap di data/voltstore.sqlite pada PC rumah. File database tidak diunggah ke penyedia tunnel. Permintaan web melewati penyedia tunnel; ini bukan sistem yang sama sekali tidak melibatkan pihak ketiga.

## Pilihan tanpa membeli domain

Gunakan ngrok Free untuk pilot terbatas. Akun mendapat satu alamat HTTPS tetap milik ngrok, tanpa port forwarding. Ini bukan jaminan layanan gratis tanpa batas: dokumentasi menyebut 20.000 request HTTP dan 1 GB transfer keluar per bulan serta halaman pengantar browser. Request termasuk file aplikasi dan API, bukan hanya transaksi. Periksa Usage dan ketentuan paket di dashboard sebelum dipakai rutin. Jika kuota habis, akses dapat berhenti; jangan mengaktifkan paket berbayar bila ingin tetap nol biaya layanan.

Sumber: https://ngrok.com/docs/pricing-limits/free-plan-limits dan https://ngrok.com/docs/gateway/domains

Satu anggota paket ngrok adalah pengelola akun ngrok, bukan jumlah akun pegawai di VoltStore. Pegawai tidak perlu akun ngrok atau VPN. Jangan membagikan akun pengelola ngrok.

Cloudflare Quick Tunnel tidak dipilih untuk pemasangan tetap karena alamat berubah saat tunnel dibuat ulang. Tailscale Personal tidak dipilih untuk toko karena paket Personal ditujukan untuk nonkomersial.

## 1. Siapkan akun asli di PC

Buka PowerShell di folder proyek:

```powershell
Set-Location -LiteralPath 'D:\Projek\Voltstore'
node --version
npm test
npm run setup
```

Gunakan Node.js 24 atau lebih baru. Isi username baru, nama Anda, peran owner, dan password minimal 8 karakter. Password pada prompt setup terlihat; lakukan sendiri pada PC pribadi. Jangan kirim password ke chat. Cabang tetap tidak diperlukan.

Perintah setup membuat database jika belum ada; tidak memasukkan 50 produk contoh. Setup pada username yang sudah ada memperbarui akun tersebut. Jangan memakai akun/password preview untuk operasional.

Jalankan satu server:

```powershell
$env:PORT = '8787'
$env:DB_PATH = Join-Path (Get-Location) 'data\voltstore.sqlite'
npm start
```

Biarkan terminal hidup. Buka http://127.0.0.1:8787 di PC, login owner, buat akun tiap anggota tim. Produk boleh kosong, kemudian tambah manual atau impor CSV dari menu Stok Barang.

## 2. Hubungkan internet tanpa port forwarding

1. Buat akun Free Anda di https://dashboard.ngrok.com/signup.
2. Pasang ngrok Windows melalui https://ngrok.com/download/windows, ikuti instruksi resminya. Pastikan perintah `ngrok version` berhasil di terminal baru.
3. Di dashboard ngrok, salin perintah Connect your account / add-authtoken dan jalankan langsung di PC. Token adalah rahasia; jangan kirim ke chat atau simpan dalam proyek. Bentuknya `ngrok config add-authtoken TOKEN_ANDA`.
4. Dengan server 8787 tetap hidup, buka terminal kedua:

```powershell
ngrok http 8787
```

5. Salin alamat HTTPS Forwarding yang muncul. Alamat yang otomatis ditetapkan akun Free tetap sama saat agent dimulai ulang. Tidak perlu opsi host-header atau mengganti host menjadi localhost.
6. Buka alamat itu di Chrome HP dengan data seluler. Lewati halaman pengantar Visit Site jika muncul pada alamat ngrok Anda; ini berbeda dari peringatan sertifikat browser. Jika browser memberi peringatan sertifikat, jangan lanjutkan sampai konfigurasi HTTPS benar.
7. Login menggunakan akun VoltStore. Uji satu transaksi, nota, dan absensi. Periksa hasil di PC. Alamat 127.0.0.1 pada HP menunjuk HP itu sendiri, bukan PC rumah.

ngrok membuat URL publik menuju aplikasi. Yang diekspos hanya port aplikasi, bukan SQLite atau seluruh folder. Database tetap lokal, tetapi trafik login/transaksi melewati ngrok. Tinjau pengaturan traffic inspection/retention ngrok dan nonaktifkan pencatatan isi permintaan yang tidak diperlukan sebelum memakai data asli.

Panduan resmi agent: https://ngrok.com/docs/start

## 3. Pasang di Android

1. Pakai Chrome Android terbaru, buka URL HTTPS ngrok yang sama. Jangan memakai mode incognito atau browser dalam WhatsApp.
2. Setelah halaman VoltStore terbuka, tekan Pasang aplikasi jika muncul, atau menu Chrome ⋮ > Tambahkan ke layar utama / Instal aplikasi. Nama menu dapat berbeda menurut versi Chrome.
3. Selesaikan pemasangan. Buka ikon VoltStore dari layar utama; tampilan standalone tidak menampilkan bilah alamat browser.
4. Login akun masing-masing. Untuk penggunaan berikutnya cukup buka ikon tersebut. Chrome tetap diperlukan sebagai mesin PWA; tidak perlu mengunduh APK atau menerbitkan di Play Store.

PWA memerlukan HTTPS. Jangan memasang dari alamat preview lokal. Jika hanya ada opsi shortcut, periksa HTTPS, halaman pengantar ngrok sudah dilalui, dan akses /manifest.webmanifest serta /sw.js tidak gagal. Uji pada HP asli; pemasangan Android belum bisa dinyatakan berhasil hanya berdasarkan tes desktop.

Sumber: https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid

## 4. Agar berjalan setelah PC restart

Setelah uji manual berhasil, atur Windows Task Scheduler. Jangan menjalankan npm start manual bersamaan dengan task server.

Task VoltStore Server:
- Trigger: At startup.
- Program: powershell.exe.
- Arguments: -NoProfile -WindowStyle Hidden -File "D:\Projek\Voltstore\run-server.ps1"
- Start in: D:\Projek\Voltstore
- Jalankan dengan akun Windows yang mempunyai akses folder; pilih Run whether user is logged on or not. Masukkan kredensial hanya di Windows.
- Jangan batasi durasi. Jika sudah berjalan, jangan mulai instance baru. Script mengunci port 8787 dan database operasional, mencatat log, dan memulai ulang Node saat berhenti.

Task ngrok:
- Gunakan akun Windows yang sama dengan yang menyimpan authtoken ngrok.
- Trigger: At startup, delay 30 detik.
- Program: path lengkap ngrok.exe dari `(Get-Command ngrok).Source`.
- Arguments: http 8787.
- Run whether user is logged on or not, tanpa batas durasi, restart jika gagal, jangan mulai instance kedua.
- Jalankan task dan periksa apakah URL HTTPS kembali aktif. Jangan menjalankan tunnel manual bersamaan dengan task.

Task otomatis belum didaftarkan oleh perubahan kode ini. Jika kebijakan PowerShell organisasi menolak skrip, selesaikan sesuai kebijakan tersebut; jangan mematikan perlindungan global.

Atur PC agar tidak sleep saat layanan dibutuhkan. Monitor boleh mati, PC dan router harus tetap hidup. Setelah listrik padam, PC mungkin perlu dinyalakan lagi. Uji reboot dan akses dari data seluler sebelum digunakan bersama tim.

## 5. Backup dan batas operasional

Jalankan `npm run backup` setiap selesai operasional. Jadwalkan harian melalui Task Scheduler: program path lengkap node.exe, argument "D:\Projek\Voltstore\backup.mjs", Start in folder proyek. Backup online konsisten tersimpan di backups/. Salin hasil backup ke media terpisah yang sudah dimiliki. Backup hanya di disk yang sama tidak melindungi dari kerusakan disk. Prosedur restore ada di README.md.

PC, server, tunnel, dan internet harus aktif. PWA tidak menyimpan transaksi atau absensi offline, dan tidak menyimpan data akun/transaksi ke cache service worker. Saat koneksi putus akan ada halaman pemberitahuan jika service worker sudah terpasang. Jika koneksi gagal setelah Simpan, periksa nota sebelum mengulang. Sesi login berakhir setelah 8 jam atau server restart.

Alamat publik, akun ngrok, startup Windows, backup terjadwal, dan pemasangan HP belum dikonfigurasi otomatis. Pencatatan QRIS/Transfer belum melakukan verifikasi pembayaran otomatis. Periksa Usage ngrok selama pilot; 20.000 request tidak sama dengan 20.000 transaksi.
