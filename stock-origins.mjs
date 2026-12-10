import {randomUUID} from 'node:crypto';
const round=n=>Math.round(n*1000)/1000;
const tracked=p=>p.unit==='meter'&&p.rollLength>0;
export function addOrigin(p,qty,supplier=p.supplier||'',location='stock',source='receipt'){
 p.stockOrigins??=[];if(qty<=0)return;
 const row={id:randomUUID(),supplier,remaining:round(qty),received:round(qty),location,source,at:new Date().toISOString()};p.stockOrigins.push(row);return row;
}
export function ensureOrigins(p){
 if(Array.isArray(p.stockOrigins))return;
 p.stockOrigins=[];
 if(tracked(p)){addOrigin(p,p.sealedRolls*p.rollLength,p.supplier||'','sealed','opening');for(const r of p.openedRolls)addOrigin(p,r.remaining,p.supplier||'',r.id,'opening');}
 else addOrigin(p,p.stock,p.supplier||'','stock','opening');
}
export function takeOrigins(p,qty,location='stock'){
 ensureOrigins(p);const rows=p.stockOrigins.filter(r=>r.location===location&&r.remaining>0);
 if(round(rows.reduce((n,r)=>n+r.remaining,0))<round(qty))throw Error('Data asal stok tidak sesuai; periksa stok produk');
 let remaining=round(qty);const result=[];
 for(const r of rows){if(!remaining)break;const used=Math.min(r.remaining,remaining);r.remaining=round(r.remaining-used);remaining=round(remaining-used);result.push({batchId:r.id,supplier:r.supplier,qty:used});}return result;
}
export function returnOrigins(item,offset,qty){
 const rows=item.supplierAllocations||[{supplier:item.supplier||'',qty:offset+qty}],result=[];let skip=round(offset),left=round(qty);
 for(const r of rows){const ignored=Math.min(skip,r.qty);skip=round(skip-ignored);const used=Math.min(left,round(r.qty-ignored));if(used>0){result.push({...r,qty:used});left=round(left-used);}if(!left)break;}
 if(left>0)throw Error('Asal supplier pada nota tidak sesuai');return result;
}
export function reconcileOrigins(p){
 ensureOrigins(p);const targets=tracked(p)?new Map([['sealed',p.sealedRolls*p.rollLength],...p.openedRolls.map(r=>[r.id,r.remaining])]):new Map([['stock',p.stock]]);
 for(const r of p.stockOrigins)if(!targets.has(r.location))targets.set(r.location,0);
 for(const [location,target] of targets){const current=round(p.stockOrigins.filter(r=>r.location===location).reduce((n,r)=>n+r.remaining,0)),diff=round(target-current);if(diff>0)addOrigin(p,diff,p.supplier||'',location,'csv-adjustment');else if(diff<0)takeOrigins(p,-diff,location);}
}
