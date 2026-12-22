const guides=[
 ['stock','Impor CSV stok',/\b(csv|impor|import|ngimpor|mengimpor|unggah stok)\b/,[
 'Hanya Owner yang dapat mengakses Import stok CSV. Pegawai tidak melihat Kelola stok.',
 'Buka Stok barang → Kelola stok → Download stok CSV untuk melihat format.',
 'Periksa jumlah stok pada file. Pilih Import stok CSV, pilih file lalu tekan Import.']],
 ['returns','Tindak lanjut supplier',/tindak lanjut|potongan|retur.*supplier|supplier.*retur/,[
 'Hanya Owner yang dapat mencatat penggantian dari supplier.',
 'Buka Retur supplier → Catat penggantian. Pilih barang baru yang sama atau Potongan pembelian berikutnya.',
 'Isi nominal jika berupa potongan, lalu Simpan penyelesaian. Gunakan Catat pemakaian saat potongan dipakai.']],
 ['receipts','Menghapus nota',/arsip|hapus nota/,[
 'Hanya Owner yang bisa menghapus nota.',
 'Di Nota, pilih transaksi → Hapus nota. Baca dampak terhadap laporan sebelum memilih Hapus nota dan perbarui laporan.',
 'Untuk melihat arsip, centang Nota dihapus. Stok tidak kembali otomatis.']],
 ['returns','Retur pelanggan dari nota',/retur|tukar barang|pengembalian|refund|kembalikan barang|barang rusak/,[
 'Buka Nota, pilih transaksi aktif lalu Retur barang.',
 'Pilih barang dan isi jumlah, kondisi serta alasan. Pilih Uang kembali atau Tukar barang dan lengkapi barang pengganti jika perlu.',
 'Tekan Hitung dan periksa. Periksa selisih lalu pilih Simpan retur.',
 'Barang retur tidak masuk stok jual. Lihat asal supplier di Retur supplier.']],
 ['receipts','Membuka dan mencetak nota',/cetak|print|pdf|struk|nota/,[
 'Buka menu Nota dan cari nomor transaksi.',
 'Pilih nota, lalu tekan Cetak / Simpan PDF.',
 'Pilih printer atau Simpan sebagai PDF jika tersedia di dialog cetak browser.']],
 ['stock','Produk dan satuan jual',/satuan|tambah produk baru|buat produk|edit produk|produk cepat|belum lengkap/,[
 'Di Stok barang, Owner memilih + Produk atau membuka produk lalu Edit informasi produk.',
 'Pilih Satuan jual atau tekan + Satuan. Perubahan satuan tidak mengonversi jumlah atau harga.',
 'Isi kategori, supplier dan harga, lalu Simpan produk. Tandai Belum lengkap jika belum siap dijual.',
 'Pegawai dapat memilih + Produk cepat, mengisi nama dan harga lalu Kirim ke owner untuk diperiksa Owner.']],
 ['stock','Menyesuaikan stok dan supplier',/stok|stock|supplier|persediaan/,[
 'Di Stok barang, cari produk lalu pilih Detail atau buka kartu produk.',
 'Pilih Tambah stok atau Kurangi stok dan isi Jumlah.',
 'Untuk stok masuk, centang Ganti supplier untuk stok tambahan jika perlu. Hanya Owner dapat mengisi harga jual baru untuk seluruh stok.',
 'Klik Simpan penyesuaian. Untuk kabel gunakan Tambah 1 roll atau Buka 1 roll sesuai kebutuhan.']],
 ['sale','Penjualan dan pembayaran',/jual|keranjang|harga manual|tambah produk|tambah barang|transaksi|belanjaan|barang (yang |yg )?dibeli|kasir|checkout|masuk(in|kan) barang/,[
 'Buka Jual → + Tambah barang. Pilih barang dan atur jumlah di Keranjang.',
 'Pilih Cash, Transfer atau QRIS. Jika memakai Input harga manual, isi nama pembeli.',
 'Periksa harga dan metode pembayaran, lalu tekan Simpan pembayaran. Nota muncul setelah transaksi tersimpan.']]
];
const payments=['Cash','Transfer','QRIS'];
for(const method of payments){
 guides.push(['sale','Pembayaran dengan '+method,new RegExp(method==='Cash'?'cash|tunai':method.toLowerCase()),[
  'Di Jual, pilih '+method+' pada bagian Pembayaran.',
  'Pastikan barang dan jumlah di Keranjang sudah benar. Pastikan pembayaran diterima sebelum menyimpan.',
 'Periksa harga dan metode pembayaran, lalu tekan Simpan pembayaran. Nota muncul setelah transaksi tersimpan.'
 ]]);
}
guides.push(['sale','Memilih metode pembayaran',/bayar|pembayaran|metode/,[
 'Di Jual, lihat bagian Pembayaran setelah mengisi Keranjang.',
 'Pilih Cash untuk tunai, Transfer untuk transfer bank, atau QRIS untuk pembayaran QR.',
 'Periksa harga dan metode pembayaran, lalu tekan Simpan pembayaran. Nota muncul setelah transaksi tersimpan.'
]]);
const paymentGuides=guides.slice(8);
guides.push(['attendance','Absensi harian',/absen|izin|lembur|kehadiran/,[
 'Sebagai Pegawai, buka Absensi → Absen masuk dan pilih toko tempat bertugas.',
 'Setelah masuk, gunakan Absen keluar saat selesai. Jika tidak masuk, pilih Izin dan isi alasan.']],
 ['forecast','Forecast penjualan',/forecast|terlaris|peringkat produk/,[
 'Hanya Owner yang dapat membuka Forecast penjualan.',
 'Pilih periode dan satuan, lalu pilih 10 terlaris atau Semua terjual. Urutan berdasarkan nilai penjualan bersih setelah retur.']]);
const contextual=new Map([['attendance',guides.at(-2)],['forecast',guides.at(-1)],['sale',guides[7]],['stock',guides[6]],['receipts',guides[4]],['returns',guides[3]]]);
const vagueWords=new Set('yang yg terus lalu nah trus ini itu di sini disini halaman menu tombol cara caranya pakai pake gimana gmn bagaimana ya nih dong buat menggunakan bantu panduan pilih dipilih mana selanjutnya setelah lanjut apa klik saya harus kalo kalau kok aja'.split(' '));
export const missing='Saya belum menemukan panduan untuk pertanyaan itu.';
export const clarify='Mau dibantu soal penjualan, pembayaran, nota, stok, impor CSV, atau retur?';
export const welcome={
 mode:'welcome',
 answer:'Hai! 👋 Tenang, saya bantu pelan-pelan. Kamu sedang ingin melakukan apa?',
 choices:['🛒 Melakukan penjualan','📦 Memasukkan stok barang','🧾 Mencetak nota','💳 Mencatat pembayaran','🔄 Melakukan retur'],
 closing:'Kamu juga boleh langsung ceritakan kesulitannya.'
};
function needsOrientation(q){
 const words=q.normalize('NFKC').replace(/(.)\1{2,}/gu,'$1').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 const greeting=/^(?:ha+i+|ha+lo+|he+llo*|hi+|hey+|hei|p|permisi|assalamualaikum|selamat|pagi|siang|sore|malam|min|admin|kak|bang|bot|voltstore|dong|tes|test|ada|orang|di|sini)$/;
 const lost=/\b(?:bingung|binggung|bngung|bngng|kebingungan|blank|awam|pemula|gaptek|tersesat|kesulitan|stuck|buntu|ribet|pusing|help|tolong|bantu\w*|ajarin|ajari|panduin|tuntun\w*|bingungin|lost|confused)\b/;
 const uncertain=/\b(?:belum|blm|tidak|tak|g+a+k*|g|gk|ngg?a+k*|ngk|engg?a+k*|ndak|kurang|gak|ga)\s*(?:(?:begitu|terlalu|paham banget|pernah|bisa|tau|tahu)\s+)?(?:ngerti|mengerti|mudeng|paham|faham|tau|tahu|bisa|kenal|ngeh|pake|pakai|mengenal|berpengalaman|dipahami|dipake|pahaminnya)/;
 const starting=/baru (?:pertama|di sini|disini|coba|mencoba|pakai|pake|gunain|belajar|masuk)|pertama kali|mulai (?:nya )?(?:dari|di|gimana)|dari mana|cara (?:pakai|pake|menggunakan|gunain)|cara kerja|harus (?:apa|ngapain)|bisa apa|apa aja|apa saja|ini (?:apaan|buat apa)|gimana (?:pake|pakai|caranya)/;
 return words.split(' ').every(word=>greeting.test(word))||lost.test(words)||uncertain.test(words)||starting.test(words);
}
export function findGuide(question,page,role,history=[]){
 const q=question.toLowerCase().replace(/[?!.,]/g,' ').trim().replace(/\s+/g,' ');
 const last=history.findLast(m=>m.role==='assistant');
 const prior=guides.find(g=>g[1]===last?.topic)||
  (!last&&guides.find(g=>g[2].test(history.findLast(m=>m.role==='user')?.text.toLowerCase()||'')));
 const here=contextual.get(page);
 const payment=paymentGuides.find(g=>g[2].test(q));
 let match=guides.slice(-2).find(g=>g[2].test(q))||guides.find(g=>g[2].test(q));
 if(payment&&(!match||match[0]==='sale')&&!q.includes('harga manual'))match=payment;
 if(!match&&/^(bantu|tolong|help|bantu dong|bantu saya|bantu aku)$/.test(q))return welcome;
 if(!match&&q&&q.split(' ').every(word=>vagueWords.has(word))){
  match=(/di sini|disini|halaman ini|menu ini/.test(q)?here:prior)||here;
  if(!match)return {clarify:true};
  if(match===contextual.get('sale')&&/pilih|mana|selanjutnya|lanjut|terus/.test(q))match=paymentGuides.at(-1);
 }
 if(!match&&needsOrientation(q))return welcome;
 if(!match)return null;
 return guideFor(match,role);
}
export const titles=guides.map(g=>g[1]);
export function fromTitle(title,role){
 const match=guides.find(g=>g[1]===title);
 return match?guideFor(match,role):null;
}
function guideFor(match,role){
 const [,title,,steps]=match;
 const text=role==='employee'&&steps[0].startsWith('Hanya Owner')?[steps[0].split(' Buka Nota')[0],'Minta Owner melakukan tindakan tersebut.']:steps;
 return {title,steps:text,quote:text[0]};
}
