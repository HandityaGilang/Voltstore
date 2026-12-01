// Small revision check; full data is fetched only when a committed change exists.
const autoSyncPages=new Set(['Dashboard','Laporan Penjualan','Nota','Forecast Produk','Pemberitahuan','Riwayat Aktivitas','Stok Barang','Laporan Retur','Laporan Absensi','Beranda','Absensi']);
function canAutoSync(){
 if(document.hidden||!signedIn||busy||!autoSyncPages.has(page))return false;
 if(document.getElementById('modalRoot')?.innerHTML.trim())return false;
 const focused=document.activeElement;
 return !focused?.matches('input,textarea,select,[contenteditable="true"]');
}
let syncingLatest=false;
async function syncLatest(){
 if(syncingLatest||!canAutoSync())return;
 syncingLatest=true;
 const userId=signedIn.id,generation=refreshGeneration;
 try{
  const latest=await api('updates');
  if(!canAutoSync()||signedIn.id!==userId||refreshGeneration!==generation)return;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date());
  if(latest.revision!==serverRevision||today!==serverToday)await refresh({background:true});
 }catch{/* Retry next tick. Failed network requests never erase the current screen. */}
 finally{syncingLatest=false;}
}
setInterval(syncLatest,2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncLatest();});
window.addEventListener('online',syncLatest);
