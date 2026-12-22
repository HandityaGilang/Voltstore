# VoltStore — server PC rumah

Panduan tanpa domain berbayar dan pemasangan Android: [PANDUAN-ANDROID.md](PANDUAN-ANDROID.md).

## Pembaruan dari GitHub

Tampilan sederhana (sebelumnya Dummy 2) kini menjadi tampilan utama `npm.cmd start`, tanpa tombol login demo atau data contoh. Di komputer server, hentikan aplikasi dengan Ctrl+C, jalankan `npm.cmd run backup`, lalu `git pull` dan `npm.cmd start`. Cloudflare tetap menggunakan http://127.0.0.1:8787. Tidak perlu memasang ulang PWA; tutup lalu buka kembali aplikasi.

Database dan akun yang sudah ada tetap digunakan dari `data/voltstore.sqlite` (atau DB_PATH yang sudah diatur). Jika ini instalasi pertama tanpa akun, jalankan `npm.cmd run setup` sekali sebelum start. Node.js minimal versi 24, tidak membutuhkan npm install. Jangan push database, konfigurasi privat, atau token tunnel. Pastikan seluruh perubahan source dan aset baru ikut commit.

Untuk mencoba data palsu saja: `npm.cmd run preview:2` (18811) atau `npm.cmd run preview:mobile` (18812/mobile-preview.html). Keduanya membuat database sementara terpisah; jangan gunakan perintah preview sebagai server toko.

## Versi operasional dan preview

Aplikasi operasional: `npm start`, alamat http://127.0.0.1:8787. UI berada di public/; memakai login dan SQLite. Database baru kosong, tanpa produk, transaksi, atau absensi contoh. Database yang sudah ada tidak dihapus. Buat owner pertama melalui `npm run setup` di PC pribadi; password pada prompt terminal terlihat. Buat pegawai berikutnya melalui menu Pegawai milik owner.

Preview lama pada port 8790 dan 8791 tetap menggunakan data contoh dan tidak tersambung ke database. Fitur operasional baru tidak berada pada kedua preview tersebut. PWA operasional memiliki manifest, ikon PNG, tombol pemasangan jika didukung browser, dan halaman koneksi terputus. Instalasi Android melalui HTTPS publik masih harus diuji di HP. Tidak ada APK atau transaksi offline.

## Aturan usaha

- Stok dan penjualan bersama. Hanya owner dapat menambah/edit produk, menambah kategori, dan mengimpor stok. Semua akun dapat menambah/mengurangi jumlah stok, membuka roll, menjual barang, dan mengunduh CSV stok. Tidak ada pemisahan stok atau laporan penjualan per cabang.
- Cabang absensi: 1 Maju Elektrik Rejosari, 2 Langgeng Sari, 3 Gebang. Pegawai memilih cabang saat masuk/izin; cabang keluar mengikuti catatan masuk.
- Owner membuat akun pegawai (nama, username, password 8–128 karakter). Password disimpan sebagai hash dan tidak ditampilkan kembali. Pengaturan ulang akun melalui setup lokal; restart server setelah perubahan password lokal.
- Absensi satu catatan per pegawai per tanggal WIB dari server. Masuk dan izin saling eksklusif. Izin membutuhkan alasan dan langsung dicatat, tanpa persetujuan owner. Keluar hanya setelah masuk di hari yang sama. Shift melewati tengah malam belum didukung.
- Laporan harian owner mencakup Hadir, Izin, Belum absen; Belum absen bukan otomatis alpa karena jadwal/libur belum tersedia. Pegawai hanya melihat absensinya sendiri. Catatan stok/penjualan dapat dilihat bersama.
- CSV UTF-8 dengan header dan angka terpisah dari satuan. Ekspor stok ringkas, rincian gulungan, penjualan, dan absensi. Di Excel gunakan Data > From Text/CSV, encoding UTF-8, delimiter comma jika kolom tidak otomatis terpisah. SKU sebaiknya diimpor sebagai Text. Format XLSX bergaya belum disediakan.

## Jalankan di PC rumah

1. Gunakan Node.js 24 atau lebih baru. Tidak perlu npm install.
2. Buka PowerShell di folder proyek, jalankan `npm test`.
3. Jalankan `npm run setup`, buat akun owner. Akun tidak memiliki cabang tetap; lokasi dipilih saat masuk/izin.
4. Jalankan `npm start`. Buka http://127.0.0.1:8787 dan login. Endpoint pemeriksaan: http://127.0.0.1:8787/health.
5. Buat pegawai melalui menu Pegawai. Produk/stok boleh tetap kosong dan diisi kemudian.
6. Uji terlebih dahulu memakai DB_PATH terpisah sebelum data operasional dimasukkan. Jangan memasukkan akun uji ke database toko.

Database default: data/voltstore.sqlite. DB_PATH dapat menunjuk path absolut lain. SQLite memakai WAL, synchronous FULL, dan transaksi atomik. Jalankan satu server aplikasi; jangan letakkan database aktif di folder sinkronisasi cloud atau drive jaringan. Data usaha masih disimpan sebagai satu dokumen JSON di SQLite; perlu pengujian volume sebelum histori menjadi besar.

## Akses HP tanpa port forwarding

Alur: HP pegawai -> HTTPS Cloudflare -> cloudflared di PC rumah -> http://127.0.0.1:8787 -> SQLite lokal.

1. Siapkan akun Cloudflare dan domain yang dikelola di akun itu.
2. Buat remotely-managed tunnel melalui dashboard Cloudflare. Pilih Windows dan jalankan instruksi instalasi connector/service yang diberikan dashboard pada PC rumah.
3. Tambahkan Published application route, misalnya toko.domain-anda, dengan Service URL http://127.0.0.1:8787.
4. Pastikan tunnel Healthy, kemudian uji login dari HP dengan data seluler.
5. Simpan token tunnel secara privat; jangan taruh dalam repository atau kirim melalui chat. Hanya publikasikan aplikasi HTTP, bukan file database atau folder proyek.

Tunnel memakai koneksi keluar, tidak memerlukan port forwarding. Firewall tetap aktif; pada jaringan ketat pastikan koneksi keluar cloudflared ke Cloudflare di port 7844 tersedia. Quick Tunnel melalui tunnel-preview.ps1 hanya untuk uji sementara: alamat berubah dan bukan alamat operasional tetap.

Panduan resmi: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/
Konsep koneksi keluar: https://developers.cloudflare.com/tunnel/configuration/

## Startup dan pemulihan proses

run-server.ps1 menulis log ke logs/ dan menjalankan ulang Node setelah proses berhenti (jeda 10 detik). Helper ini belum didaftarkan atau dijalankan otomatis.

Buat task Windows Task Scheduler pada PC rumah:
- Trigger: At startup.
- Program: powershell.exe.
- Arguments: -NoProfile -WindowStyle Hidden -File "PATH_PROYEK\run-server.ps1" (ganti PATH_PROYEK dengan path absolut).
- Start in: folder proyek.
- Pilih akun Windows khusus yang dapat membaca proyek dan menulis data/log; Run whether user is logged on or not. Masukkan kredensial hanya di Windows.
- Jangan batasi durasi task; jika task sudah berjalan, jangan mulai instance baru. Atur restart task saat gagal.
- Jika kebijakan eksekusi menolak skrip, gunakan kebijakan organisasi yang sesuai; jangan menonaktifkan perlindungan secara global.
- Jalankan cloudflared sebagai Windows service dengan startup otomatis sesuai dashboard.

Matikan sleep selama jam layanan, sinkronkan waktu Windows, gunakan koneksi stabil. UPS untuk PC dan router membantu menghadapi listrik padam. Atur restart setelah listrik kembali jika perangkat mendukungnya. Uji reboot tanpa login Windows sebelum dipakai toko. Pantau ukuran log dan ruang disk secara berkala.

## Backup dan restore

`npm run backup` membuat snapshot SQLite konsisten saat server hidup, lalu memeriksa integritasnya. Default backups/; BACKUP_DIR dapat diarahkan ke media cadangan terpisah. File backup berisi akun dan data bisnis: batasi akses.

Jadwalkan backup melalui Task Scheduler, minimal setiap hari setelah tutup, atau lebih sering sesuai toleransi kehilangan data. Program node.exe, argumen path absolut backup.mjs, Start in folder proyek. Untuk lokasi cadangan lain set BACKUP_DIR pada lingkungan task. Backup belum dijadwalkan otomatis; tidak ada penghapusan backup otomatis. Periksa ruang dan retensi berkala. Salinan pada disk yang sama tidak melindungi dari kerusakan disk, jadi salin snapshot selesai ke media terpisah.

Restore:
1. Hentikan task server dan proses Node serta tunnel sementara.
2. Simpan seluruh folder data lama sebagai arsip, termasuk file WAL/SHM. Jangan menimpa database yang sedang aktif.
3. Buat folder data baru dan salin satu snapshot terverifikasi menjadi voltstore.sqlite. Jangan ikut memasang WAL/SHM lama.
4. Mulai server, periksa login/stok/absensi, lalu hidupkan kembali tunnel.
5. Uji restore di lokasi terpisah sebelum insiden sebenarnya.

## Batas dan pemeriksaan sebelum go-live

Server, internet rumah, dan cloudflared harus hidup agar HP dapat transaksi/absen. Tidak ada antrean transaksi offline. Sesi berakhir setelah 8 jam atau restart server. Penjualan memiliki ID transaksi untuk mencegah pencatatan ganda saat retry; setelah reload dengan hasil simpan tidak jelas, periksa riwayat sebelum transaksi ulang.

Uji pada dua HP: pengurangan stok bersamaan, akses pegawai vs owner, masuk/izin/keluar, pengulangan permintaan, ekspor CSV di Excel, putus jaringan, restart server, reboot PC, dan pemulihan backup. Tes otomatis tersedia melalui npm test; verifikasi browser/perangkat untuk fitur operasional baru masih diperlukan. Belum ada utang, penonaktifan akun melalui UI, absensi GPS, atau penghitungan gaji.

Domain/tunnel, startup Windows, backup terjadwal, dan akun owner asli belum dikonfigurasi oleh perubahan kode ini. Jangan menganggap alamat preview sebagai aplikasi operasional.


## Retur

Buka Nota (pegawai) atau Laporan Penjualan (owner), pilih Buka nota > Retur barang. Isi jumlah dari tiap baris nota, kondisi, alasan, dan penyelesaian. Periksa perhitungan sebelum Simpan retur. Seluruh pegawai dapat memproses tanpa persetujuan owner.

Nilai retur memakai harga asli. Jumlah maksimal dikurangi retur sebelumnya. Layak jual kembali ke stok; rusak masuk catatan damaged, bukan stok jual. Kabel meteran menjadi potongan baru. Roll layak jual harus masih tersegel; roll terbuka hanya dapat dicatat sepanjang masih utuh dan menjadi gulungan terbuka. Roll yang sudah terpotong tidak boleh dinyatakan utuh.

Tukar barang: satu jenis produk pengganti per pengajuan, harga standar saat ini; kabel pengganti roll utuh. Catatan retur dan nota pengganti disimpan atomik. Selisih positif dibayar pembeli, negatif dikembalikan toko. Tidak melakukan transfer uang otomatis. Nota asli tidak diubah. Bukti retur dapat dibuka kembali melalui Riwayat retur pada nota asal dan dicetak. Retur ulang dengan ID permintaan sama tidak menggandakan pencatatan.

Ringkasan seluruh periode menampilkan penjualan kotor, nilai retur, dan penjualan bersih. Nota pengganti masuk penjualan kotor; nilai barang asal dikurangi melalui catatan retur. Grafik harian dan forecast masih memakai penjualan kotor dan diberi penjelasan; belum ada laporan bersih harian atau penghitungan kerugian barang rusak.


## Supplier dan laporan barang rusak

Isi Supplier saat menambah/edit produk. Satu produk memiliki satu supplier utama. Transaksi baru menyimpan snapshot supplier; retur rusak memakai snapshot tersebut agar histori tidak berpindah saat supplier produk berubah. Nota lama tanpa snapshot menggunakan supplier produk saat retur. Data rusak lama tanpa supplier tetap masuk Belum ditentukan, tidak ditebak otomatis. Menu Laporan Retur tersedia bagi owner dan pegawai, berisi total per produk/satuan per supplier, detail asal nota, dan ekspor CSV. Barang rusak tidak masuk stok jual. Owner dapat menyelesaikan tiap catatan melalui Tindak lanjut: uang dengan nominal manual, atau barang yang sama untuk seluruh jumlah. Uang dicatat terpisah dari omzet dan tidak menambah stok; barang menambah stok satu kali. Kabel pengganti dicatat sebagai gulungan terbuka maksimal sepanjang roll produk. Status, waktu, dan pencatat tersimpan serta ikut ekspor CSV. Penyelesaian sebagian, barang berbeda, dan pelacakan pengiriman belum tersedia. Jika satu SKU berasal dari beberapa supplier sekaligus, diperlukan pencatatan batch pembelian sebelum pelacakan supplier bisa akurat.

## Impor stok dan pelanggan

Owner: Stok Barang > Download stok CSV, ubah berkas, lalu Import CSV. SKU yang sama diperbarui; SKU baru dibuat. Stok total mengganti jumlah akhir, bukan menambahnya. Maksimal 500 baris/90 KB; semua baris divalidasi dalam satu transaksi, kegagalan membatalkan seluruh impor. Buat kategori baru terlebih dahulu. CSV gulungan hanya laporan, bukan format impor. Kabel lama mempertahankan ID dan sisa gulungan terbuka; CSV ringkas hanya mengubah roll utuh. Kabel baru harus tanpa gulungan terbuka.

Harga standar menyediakan nama pelanggan opsional; harga manual tetap wajib nama pembeli dan harga per barang.

## Katalog, merek, dan produk cepat

Form produk owner terbagi menjadi identitas, harga, dan persediaan. Harga supplier hanya dikirim ke owner melalui API; CSV stok bersama tidak memuat harga supplier. Merek tersedia sebagai filter stok dan pemilih produk, serta kolom Merek di CSV. Satuan dus tidak tersedia untuk produk baru; data lama tetap dapat dibaca.

Hapus produk menyembunyikannya dari katalog aktif, tanpa menghapus nota dan riwayat retur. Kategori dapat dihapus jika tidak dipakai produk aktif. Kategori bawaan juga dapat disembunyikan dan ditambahkan kembali melalui nama yang sama.

Penjualan > Tambah produk > Tidak menemukan barang? Produk cepat hanya meminta nama dan harga per pcs. Jumlah dapat diubah di keranjang. Setelah penjualan tersimpan, server menyimpan produk sementara untuk menjaga nota/retur, tetapi tidak menampilkannya di stok utama. Owner menerima antrean dalam menu Pemberitahuan, bukan push notification Android. Daftar diperbarui saat aplikasi dimuat ulang/diaktifkan kembali.

Persetujuan owner membutuhkan SKU unik, kategori, harga supplier/jual dan sisa stok fisik. Persetujuan mempertahankan ID referensi nota dan tidak mengurangi stok baru dengan penjualan lama. Penolakan hanya menolak masuk katalog, tidak membatalkan omzet atau nota. Produk cepat saat ini memakai pcs dan persetujuan membuat entri katalog baru, belum menggabungkan dengan SKU lain. Retur layak jual sebelum verifikasi tersimpan pada catatan sementara; owner harus menghitungnya dalam sisa stok fisik saat persetujuan.

Perubahan katalog ini membutuhkan restart server Node dan refresh PWA. Database operasional tidak perlu dihapus atau dibuat ulang.

## Tanya MJE

Setelah masuk, tekan ikon percakapan bertanda tanya di kanan bawah. Di menu Jual, cari tombol di bawah pembayaran. Panduan lokal tersedia tanpa API key. Chat baru menghapus konteks percakapan. Pertanyaan tidak menjalankan transaksi.

Untuk Gemini, isi GEMINI_API_KEY pada environment server atau salin .env.example menjadi .env di folder aplikasi pada PC server lalu isi kunci di sana. Jalankan ulang npm.cmd start. File .env tidak ikut Git. Gunakan kunci tersendiri untuk server toko. Model bawaan gemini-3.1-flash-lite dapat diganti melalui GEMINI_MODEL.

POST /api/help memerlukan sesi login, menggunakan peran dari server, dan dibatasi 15 permintaan per menit per sesi. Chat memakai maksimal tiga pasang pesan terakhir. Pertanyaan yang belum dikenali dapat dikirim setelah penyaringan ke Gemini bersama judul topik sebelumnya. Ringkasan menggunakan langkah panduan. Jangan ketik informasi pribadi atau transaksi karena penyaringan teks tidak sempurna. Chat tidak membaca database penjualan untuk menjawab pertanyaan.
