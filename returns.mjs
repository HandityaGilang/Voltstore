import {returnOrigins} from './stock-origins.mjs';
import {randomUUID} from 'node:crypto';
import {cable,mutate,nextDocumentId,validMoney} from './store.mjs';
import {dayKey} from './operations.mjs';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const round=n=>Math.round(n*1000)/1000;
export function returnSale(db,user,b){
 const sale=db.sales.find(s=>s.id===b.saleId);check(sale,'Nota tidak ditemukan');check(!sale.archivedAt,'Nota sudah dihapus dari perhitungan; retur baru tidak dapat dibuat');
 check(['refund','exchange'].includes(b.type),'Jenis retur tidak valid');
 check(typeof b.reason==='string'&&b.reason.trim().length>0&&b.reason.length<=500,'Alasan retur wajib, maksimal 500 karakter');
 check(Array.isArray(b.items)&&b.items.length>0&&b.items.length<=sale.items.length,'Pilih barang retur');
 db.returns??=[];db.damaged??=[];const seen=new Set();
 const items=b.items.map(x=>{
  check(Number.isInteger(x.index)&&sale.items[x.index]&&!seen.has(x.index),'Baris nota tidak valid atau duplikat');seen.add(x.index);
  const original=sale.items[x.index],p=db.products.find(p=>p.id===original.productId);check(p,'Produk tidak ditemukan');
  check(typeof x.qty==='number'&&Number.isFinite(x.qty)&&x.qty>0&&Math.abs(x.qty*1000-Math.round(x.qty*1000))<1e-7,'Jumlah retur tidak valid');
  check(original.unit==='meter'||Number.isInteger(x.qty),'Jumlah retur harus bulat');
  check(['sellable','damaged','opened'].includes(x.condition),'Kondisi barang tidak valid');
  check(x.condition!=='opened'||(cable(p)&&original.unit==='roll'),'Kondisi terbuka hanya untuk kabel roll');
  const previous=db.returns.filter(r=>r.saleId===sale.id).flatMap(r=>r.items).filter(i=>i.index===x.index).reduce((n,i)=>n+i.qty,0);
  check(round(previous+x.qty)<=original.qty,'Jumlah melebihi sisa yang dapat diretur');
  const physicalUnit=original.unit==='roll'&&original.metersPerRoll?'meter':original.unit;
  const physical=x.qty*(original.unit==='roll'&&original.metersPerRoll?original.metersPerRoll:1);
  // Every customer return is quarantined; only supplier replacement goods can restock.
  const allocations=returnOrigins({...original,supplier:original.supplier??p.supplier??''},previous*(original.unit==='roll'&&original.metersPerRoll?original.metersPerRoll:1),physical);
  for(const allocation of allocations)db.damaged.push({id:randomUUID(),productId:p.id,name:original.name,sku:p.sku,supplier:allocation.supplier,batchId:allocation.batchId,qty:allocation.qty,unit:physicalUnit,saleId:sale.id,date:dayKey(),condition:x.condition,returnType:b.type,destination:'supplier'});
  p.sold=Math.max(0,round((p.sold||0)-physical));
  return {index:x.index,productId:p.id,name:original.name,qty:x.qty,unit:original.unit,price:original.price,metersPerRoll:original.metersPerRoll,condition:x.condition,total:x.qty*original.price};
 });
 const credit=items.reduce((n,x)=>n+x.total,0);check(validMoney(credit),'Nilai retur tidak valid; maksimal Rp1 triliun');let replacement=null;
 if(b.type==='exchange'){
  check(Array.isArray(b.replacement?.items)&&b.replacement.items.length,'Pilih barang pengganti');
  replacement=mutate(db,user,'sale',{...b.replacement,customer:sale.customer||'Pembeli retur'});
  replacement.payment='Tukar barang / selisih tunai';replacement.returnFrom=sale.id;
 }
 const now=new Date(),record={id:nextDocumentId(db,'RET'),destination:'supplier',saleId:sale.id,customer:sale.customer,type:b.type,reason:b.reason.trim(),items,credit,replacementSaleId:replacement?.id||null,replacementTotal:replacement?.total||0,balance:(replacement?.total||0)-credit,date:dayKey(now),time:now.toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'}),employee:user.name,userId:user.id};
 db.returns.unshift(record);db.activities.unshift({action:'return',detail:record.id+' / '+sale.id,by:user.name,userId:user.id,branch:'-',time:now.toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})});return record;
}
