
const activityNames={'quick-product':'Produk cepat diajukan dari stok',sale:'Penjualan dicatat',product:'Produk diperbarui',stock:'Stok disesuaikan','open-roll':'Roll kabel dibuka','add-roll':'Stok roll ditambah','remove-roll':'Stok roll dikurangi',return:'Retur pelanggan dicatat','employee-created':'Akun baru dibuat','attendance-in':'Absen masuk','attendance-out':'Absen keluar','attendance-leave':'Izin dicatat','attendance-overtime':'Mulai lembur',category:'Kategori ditambahkan','category-delete':'Kategori dihapus','product-delete':'Produk diarsipkan','product-review':'Produk sementara ditinjau','supplier-settle':'Penggantian supplier dicatat','supplier-credit-use':'Potongan supplier digunakan','sale-archive':'Nota dihapus dari perhitungan','stock-import':'Stok diperbarui dari CSV'};
function activityDetail(a){
 const text=String(a.detail??'');
 if(['product-delete','product-review'].includes(a.action))return db.products.concat(db.reviewProducts||[]).find(p=>String(p.id)===text)?.name||text;
 if(['supplier-settle','supplier-credit-use'].includes(a.action)){
  const row=(db.damaged||[]).find(r=>r.id===text);
  if(row)return `${row.name} · ${row.supplier||'Supplier belum diisi'} · Nota ${row.saleId}`;
 }
 return text;
}
function activityTime(time){return /^\d{4}-\d{2}-\d{2}T/.test(time)?new Date(time).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}):time;}
historyPage=()=>head('CATATAN TOKO','Riwayat aktivitas','Lihat apa yang berubah, kapan, dan siapa yang mencatatnya.')+`<div class="card">${table(['Waktu (WIB)','Kegiatan','Keterangan','Dicatat oleh','Toko'],db.activities.map(a=>`<tr><td>${esc(activityTime(a.time))}</td><td><b>${esc(a.label||activityNames[a.action]||a.action)}</b></td><td>${esc(activityDetail(a))}</td><td>${esc(a.by)}</td><td>${esc(a.action.startsWith('attendance-')?branches[Number(a.branch)-1]||a.branch:a.branch==='-'?'Semua toko':a.branch)}</td></tr>`).join(''))}</div>`;
