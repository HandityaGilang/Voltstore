import {ensureOrigins,addOrigin,reconcileOrigins} from './stock-origins.mjs';
import {mutate,cable,validMoney} from './store.mjs';
import {randomUUID} from 'node:crypto';
const check=(v,m)=>{if(!v)throw Error(m);};
export function manage(db,user,action,b){
 check(user.role==='owner','Hanya owner dapat melakukan tindakan ini');
 if(action==='notification'){
  const p=db.products.find(p=>p.id===b.id&&p.temporary);check(p,'Pemberitahuan tidak ditemukan');
  check(['done','delete'].includes(b.type),'Tindakan pemberitahuan tidak valid');
  const field=b.type==='done'?'notificationDoneAt':'notificationDeletedAt';
  if(p[field])return {ok:true};
  p[field]=new Date().toISOString();p.notificationBy=user.name;
 }else if(action==='sale-archive'){
  const sale=db.sales.find(s=>s.id===b.id);check(sale,'Nota tidak ditemukan');
  check(b.confirmed===true,'Konfirmasi penghapusan nota dari laporan diperlukan');
  if(sale.archivedAt)return {ok:true};
  sale.archivedAt=new Date().toISOString();sale.archivedBy=user.name;
 }else if(action==='supplier-credit-use'){
  const row=(db.damaged||[]).find(r=>r.id===b.id),settlement=row?.settlement;
  check(settlement?.type==='credit','Kredit supplier tidak ditemukan');
  check(typeof b.requestId==='string'&&/^[a-zA-Z0-9-]{16,80}$/.test(b.requestId),'ID penggunaan wajib');
  settlement.uses??=[];
  if(settlement.uses.some(u=>u.id===b.requestId))return {ok:true};
  const used=settlement.uses.reduce((n,u)=>n+u.amount,0);
  check(validMoney(b.amount,0.01)&&Math.abs(Math.round(b.amount*100)-b.amount*100)<1e-7&&b.amount<=Math.round((settlement.amount-used)*100)/100,'Nominal melebihi sisa kredit atau tidak valid');
  check(typeof b.reference==='string'&&b.reference.trim()&&b.reference.length<=150,'Nomor nota pembelian supplier wajib, maksimal 150 karakter');
  settlement.uses.push({id:b.requestId,amount:b.amount,reference:b.reference.trim(),at:new Date().toISOString(),by:user.name});
 }else if(action==='product-delete'){

  const p=db.products.find(p=>p.id===b.id);check(p&&!p.temporary,'Produk tidak ditemukan');p.archived=true;
 }else if(action==='category-delete'){
  check(!db.products.some(p=>!p.archived&&!p.temporary&&(p.categories||[p.cat]).includes(b.name)),'Kategori masih digunakan produk aktif');
  check(['Kabel','Lampu','Aksesori','Proteksi','Instalasi','Lainnya',...(db.categories||[])].includes(b.name),'Kategori tidak ditemukan');db.deletedCategories??=[];if(!db.deletedCategories.includes(b.name))db.deletedCategories.push(b.name);
 }else if(action==='product-review'){
  const p=db.products.find(p=>p.id===b.id&&p.temporary);check(p,'Produk sementara tidak ditemukan');if(p.reviewStatus!=='pending')return {ok:true};
  check(['approve','reject'].includes(b.decision),'Keputusan tidak valid');
  if(b.decision==='approve'){check(b.product?.unit==='pcs','Produk cepat menggunakan satuan pcs');const originalId=p.id;mutate(db,user,'product',{...b.product,id:null});const newProduct=db.products.at(-1);check(newProduct.id!==originalId,'Produk tidak valid');db.products.pop();Object.assign(p,newProduct,{id:originalId,sold:p.sold,temporary:false,reviewStatus:'approved',reviewedBy:user.name,reviewedAt:new Date().toISOString()});}
  else Object.assign(p,{reviewStatus:'rejected',reviewedBy:user.name,reviewedAt:new Date().toISOString()});
 }else if(action==='brand'){
  const name=String(b.name||'').trim();check(name&&name.length<=80,'Nama merek wajib, maksimal 80 karakter');db.brands??=[];check(![...db.brands,...db.products.map(p=>p.brand||'')].some(v=>v.toLowerCase()===name.toLowerCase()),'Merek sudah ada');db.brands.push(name);
 }else if(action==='category'){
  const name=String(b.name||'').trim();check(name&&name.length<=60&&name!=='Semua','Nama kategori tidak valid');
  db.categories??=[];if((db.deletedCategories||[]).includes(name)){db.deletedCategories=db.deletedCategories.filter(c=>c!==name);return {ok:true};}check(!['Kabel','Lampu','Aksesori','Proteksi','Instalasi','Lainnya',...db.categories].some(c=>c.toLowerCase()===name.toLowerCase()),'Kategori sudah ada');db.categories.push(name);
 }else if(action==='supplier-settle'){
  const row=(db.damaged||[]).find(r=>r.id===b.id);check(row,'Catatan rusak tidak ditemukan');
  if(row.settlement)return row;
  check(['credit','goods'].includes(b.type),'Pilih potongan pembelian atau barang');
  if(b.type==='credit')check(typeof b.amount==='number'&&Number.isFinite(b.amount)&&b.amount>0&&Math.abs(Math.round(b.amount*100)-b.amount*100)<1e-7,'Nominal potongan harus lebih dari nol, maksimal 2 desimal');
  else{
   const p=db.products.find(p=>p.id===row.productId);check(p,'Produk tidak ditemukan');
   check(!p.archived&&!p.temporary,'Penggantian barang belum dicatat: produk sudah dihapus atau belum disetujui. Produk tujuan harus aktif di stok utama.');
   check(row.unit===p.unit,'Satuan retur berbeda dari satuan produk saat ini; koreksi satuan produk sebelum menerima barang pengganti');ensureOrigins(p);if(cable(p)){let remaining=row.qty;while(remaining>0){const length=Math.min(remaining,p.rollLength);const roll={id:'SUP-'+randomUUID(),remaining:length};p.openedRolls.push(roll);addOrigin(p,length,row.supplier||'',roll.id,'supplier-replacement');remaining=Math.round((remaining-length)*1000)/1000;}p.stock=Math.round((p.sealedRolls*p.rollLength+p.openedRolls.reduce((n,r)=>n+r.remaining,0))*1000)/1000;}
   else{addOrigin(p,row.qty,row.supplier||'','stock','supplier-replacement');p.stock+=row.qty;}
  }
  row.settlement={type:b.type,amount:b.type==='credit'?b.amount:0,qty:b.type==='goods'?row.qty:0,at:new Date().toISOString(),by:user.name};
 }else throw Error('Tindakan tidak dikenal');
 const item=db.products.find(p=>p.id===b.id),supplierRow=(db.damaged||[]).find(r=>r.id===b.id);
 const detail=supplierRow?`${supplierRow.name} · ${supplierRow.supplier||'Supplier belum diisi'} · Nota ${supplierRow.saleId}`:item?item.name:b.name||b.id;
 const label=action==='notification'?(b.type==='done'?'Pemberitahuan ditandai selesai':'Pemberitahuan dihapus'):action==='product-review'?(b.decision==='approve'?'Produk sementara disetujui':'Produk sementara ditolak'):action==='supplier-settle'?(b.type==='goods'?'Barang pengganti supplier diterima':'Potongan supplier dicatat'):undefined;
 db.activities.unshift({action,label,detail,by:user.name,branch:'-',time:new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})});return {ok:true};
}
export function parseCsv(text){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}else cell+=c;}
 check(!quoted,'CSV memiliki kutip yang belum ditutup');if(cell||row.length){row.push(cell);rows.push(row);}return rows;
}
export function importStock(db,user,b){
 check(user.role==='owner','Impor stok hanya untuk owner');check(typeof b.csv==='string'&&b.csv.length<90000,'CSV maksimal 90 KB per impor');
 const [header,...rows]=parseCsv(b.csv.replace(/^\ufeff/,''));check(header&&rows.length&&rows.length<=500,'CSV harus berisi 1–500 baris');
 const required=['SKU','Nama barang','Kategori','Satuan','Stok total','Harga jual (Rp)','Batas minimum'];check(required.every(k=>header.includes(k)),'Gunakan format Download stok CSV');const seen=new Set();
 for(const cells of rows){check(cells.length===header.length,'Jumlah kolom CSV tidak sesuai');const r=Object.fromEntries(header.map((h,i)=>[h,cells[i].replace(/^'(?=[\s]*[=+@-]|[\t\r\n])/, '')]));
  const sku=r.SKU.trim();check(sku&&!seen.has(sku.toLowerCase()),'SKU kosong atau duplikat');seen.add(sku.toLowerCase());
  const numeric=k=>{check(r[k]!==undefined&&r[k].trim()!==''&&Number.isFinite(Number(r[k]))&&Number(r[k])>=0,'Angka tidak valid: '+k);return Number(r[k]);};
  const old=db.products.find(p=>p.sku.toLowerCase()===sku.toLowerCase()),stock=numeric('Stok total');
  const input={id:old?.id,incomplete:r.Kelengkapan===undefined?old?.incomplete:r.Kelengkapan.trim().toLowerCase()==='belum dilengkapi',noSku:r['Pakai SKU']===undefined?old?.noSku:r['Pakai SKU'].trim().toLowerCase()==='tidak',name:r['Nama barang'],sku,cat:r.Kategori,categories:r['Kategori tambahan']? [r.Kategori,...JSON.parse(r['Kategori tambahan'])]:old?.categories&&r.Kategori===old.cat?old.categories:undefined,unit:r.Satuan,price:numeric('Harga jual (Rp)'),min:numeric('Batas minimum'),stock,supplier:r.Supplier||'',brand:r.Merek??old?.brand??''};
  if(input.unit==='meter'&&(old?cable(old):Number(r['Panjang per roll (m)'])>0)){
   input.rollTracked=true;input.rollLength=numeric('Panjang per roll (m)');input.stock=numeric('Roll utuh');check(Number.isInteger(input.stock),'Jumlah roll harus bulat');
   const opened=numeric('Sisa meter terbuka'),count=numeric('Roll terbuka');
   check(Math.abs(stock-(input.stock*input.rollLength+opened))<0.001,'Total meter kabel tidak sesuai');
   check(old?Math.abs(old.openedRolls.reduce((n,x)=>n+x.remaining,0)-opened)<0.001&&old.openedRolls.length===count:opened===0&&count===0,'Rincian roll terbuka tidak boleh diganti dari CSV ringkas; kelola melalui detail stok');
  }
  const csvNoSku=input.noSku;mutate(db,user,'product',{...input,noSku:false});const p=db.products.find(p=>p.sku===sku);p.noSku=csvNoSku===true;if(cable(p)){p.sealedRolls=input.stock;p.stock=stock;}else p.stock=stock;reconcileOrigins(p);
 }
 db.activities.unshift({action:'stock-import',detail:rows.length+' baris; stok akhir diganti sesuai CSV',by:user.name,branch:'-',time:new Date().toISOString()});return {ok:true,count:rows.length};
}
