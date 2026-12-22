import {ensureOrigins,addOrigin,takeOrigins} from './stock-origins.mjs';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export function passwordHash(password, salt = randomBytes(16).toString('hex')) { return `${salt}:${scryptSync(password,salt,64).toString('hex')}`; }
export function verify(password, saved) { const [salt, hash] = saved.split(':'); return timingSafeEqual(Buffer.from(hash,'hex'), scryptSync(password,salt,64)); }
export function openStore(file) {
 mkdirSync(dirname(file),{recursive:true}); const sql=new DatabaseSync(file);
 sql.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL, branch INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY, user_id TEXT NOT NULL, result TEXT NOT NULL);`);
 if(!sql.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='created_date'))sql.exec("ALTER TABLE users ADD COLUMN created_date TEXT NOT NULL DEFAULT '0000-01-01'");
 if(!sql.prepare('SELECT id FROM state').get()) sql.prepare('INSERT INTO state VALUES(1,?)').run(JSON.stringify({products:[],sales:[],activities:[]}));
 let revision=0;
 const read=()=>JSON.parse(sql.prepare('SELECT json FROM state WHERE id=1').get().json);
 function transaction(fn) {sql.exec('BEGIN IMMEDIATE');try{const db=read(),result=fn(db);recordInventorySnapshot(db);sql.prepare('UPDATE state SET json=? WHERE id=1').run(JSON.stringify(db));sql.exec('COMMIT');revision++;return result;}catch(e){sql.exec('ROLLBACK');throw e;}}
 transaction(()=>{}); // Start recording from today without inventing past inventory.
 return {sql,read,transaction,get revision(){return revision;}};
}
export const cable=p=>p.unit==='meter'&&p.rollLength>0;
const round=n=>Math.round(n*1000)/1000;
const number=(n,min=0)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=Number.MAX_SAFE_INTEGER/1000;
export const MAX_MONEY=1_000_000_000_000;
export const validMoney=(n,min=0)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=MAX_MONEY;
function check(ok,msg){if(!ok)throw Error(msg);}
function sync(p){if(cable(p))p.stock=round(p.sealedRolls*p.rollLength+p.openedRolls.reduce((a,r)=>a+r.remaining,0));}
export function mutate(db,user,action,b){
 const owner=user.role==='owner';let detail='',activityLabel='',result={ok:true};
 if(action==='quick-product'){
  check(['owner','employee'].includes(user.role),'Akses tidak diizinkan');
  check(typeof b.name==='string'&&b.name.trim()&&b.name.length<=120,'Nama produk wajib, maksimal 120 karakter');
  check(validMoney(b.price,0.01),'Harga jual tidak valid; maksimal Rp1 triliun');
  let id=Date.now();while(db.products.some(p=>p.id===id))id++;
  const p={id,sku:'TMP-'+randomUUID(),name:b.name.trim(),cat:'Lainnya',unit:'pcs',price:b.price,stock:0,min:0,sold:0,supplier:'',brand:'',temporary:true,reviewStatus:'pending',source:'stock',createdBy:user.name,createdById:user.id,createdAt:new Date().toISOString()};
  db.products.push(p);detail=p.name;activityLabel='Produk cepat diajukan dari stok';result={ok:true,id:p.id};
 }else if(action==='product'){
  check(owner,'Hanya owner dapat menambah atau mengedit produk');
  const old=db.products.find(p=>p.id===b.id);
  const incomplete=b.incomplete===true||(b.incomplete===undefined&&old?.incomplete===true);
  if(old?.incomplete&&!incomplete)check(validMoney(b.price,0.01),'Isi harga jual sebelum menandai lengkap');
  const noSku=b.noSku===true||(b.noSku===undefined&&old?.noSku===true);
  b={...b,sku:noSku?(old?.noSku?old.sku:'AUTO-'+randomUUID()):String(b.sku||'').trim()};
  check(typeof b.name==='string'&&b.name.trim()&&b.sku,'Nama dan SKU wajib jika memilih Pakai SKU');
  check(!db.products.some(p=>p.id!==b.id&&p.sku.toLowerCase()===b.sku.toLowerCase()),'SKU sudah dipakai');
  const selected=b.categories===undefined?(old?.categories&&b.cat===old.cat?old.categories:[b.cat]):b.categories;
  check(Array.isArray(selected)&&selected.length>0&&selected.length<=50&&selected.every(c=>typeof c==='string'),'Pilih minimal satu kategori');
  const productCategories=[...new Set(selected.map(c=>c.trim()))],allowed=['Kabel','Lampu','Aksesori','Proteksi','Instalasi','Lainnya',...(db.categories||[])];
  check(productCategories.every(c=>allowed.includes(c)&&!(db.deletedCategories||[]).includes(c))&&(typeof b.unit==='string'&&/^[a-z][a-z0-9 .-]{0,23}$/.test(b.unit)&&b.unit===b.unit.trim()&&(b.unit!=='dus'||old?.unit==='dus')&&b.unit!=='semua'),'Kategori atau satuan tidak valid');
  b={...b,cat:productCategories[0]};
  check(number(b.min)&&number(b.stock),'Angka tidak valid');check(validMoney(b.price),'Harga tidak valid; maksimal Rp1 triliun');
  let nextId=Date.now();while(db.products.some(p=>p.id===nextId))nextId++;
  const supplier=typeof b.supplier==='string'?b.supplier.trim():(old?.supplier||'');check(supplier.length<=150,'Nama supplier maksimal 150 karakter');
  const supplierPrice=b.supplierPrice??old?.supplierPrice??0,brand=String(b.brand??old?.brand??'').trim();check(validMoney(supplierPrice)&&brand.length<=80,'Harga supplier atau merek tidak valid');
  const p={id:old?.id||nextId,supplier,supplierPrice,brand,name:b.name.trim(),sku:b.sku.trim(),noSku,incomplete,cat:b.cat,categories:productCategories,unit:b.unit,price:b.price,min:b.min,stock:b.stock,rollLength:old?old.rollLength:((productCategories.includes('Kabel')||b.rollTracked===true)&&b.unit==='meter'?b.rollLength:null),sold:old?.sold||0};
  if(!cable(p)&&p.unit!=='meter')check(Number.isInteger(p.stock),'Stok awal harus bulat');
  if(!old&&productCategories.includes('Kabel')&&p.unit==='meter')check(number(p.rollLength,0.001),'Panjang roll tidak valid');
  if(old){
   if(old.unit!==p.unit){
    check(b.confirmUnitChange===true,'Konfirmasi koreksi satuan diperlukan');
    const changesTracking=cable(old)||(p.unit==='meter'&&(productCategories.includes('Kabel')||b.rollTracked===true));
    if(changesTracking){check(old.stock===0&&!db.sales.some(s=>s.items.some(i=>i.productId===old.id))&&!(db.damaged||[]).some(r=>r.productId===old.id),'Perubahan sistem kabel roll hanya untuk stok kosong tanpa riwayat transaksi; gunakan produk baru untuk konversi');p.rollLength=p.unit==='meter'?b.rollLength:null;if(p.unit==='meter')check(number(p.rollLength,0.001),'Panjang roll tidak valid');}
    if(p.unit!=='meter'){check(Number.isInteger(old.stock),'Stok pecahan tidak dapat memakai satuan bulat');ensureOrigins(old);check(old.stockOrigins.every(r=>Number.isInteger(r.remaining)),'Asal stok masih pecahan; gunakan produk terpisah untuk konversi');}
    db.activities.unshift({action:'unit-correction',label:'Satuan produk dikoreksi',detail:old.name+': '+old.unit+' menjadi '+p.unit+' (jumlah tetap '+old.stock+')',by:user.name,userId:user.id,branch:'-',time:new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})});
   }else check(b.rollLength==null||!cable(old)||b.rollLength===old.rollLength,'Panjang roll produk lama tidak boleh diubah; buat produk baru');
  }
  if(cable(p)){check(Number.isInteger(b.stock),'Jumlah roll harus bulat');p.sealedRolls=old?.sealedRolls??b.stock;p.openedRolls=old?.openedRolls??[];sync(p);}else if(old)p.stock=old.stock;
  if(old){ensureOrigins(old);Object.assign(old,p);}else{ensureOrigins(p);db.products.push(p);}detail=p.name;activityLabel=old?'Informasi produk diperbarui':'Produk baru ditambahkan';
 }else if(['stock','open-roll','add-roll','remove-roll'].includes(action)){
  const p=db.products.find(p=>p.id===b.id);check(p&&!p.archived&&!p.temporary,'Produk tidak tersedia');
  const incoming=action==='add-roll'||action==='stock'&&b.type==='in';
  if(b.newSalePrice!==undefined){
   check(owner&&incoming&&b.supplier!==undefined,'Hanya owner dapat mengganti harga jual saat menambah stok dengan supplier');
   check(validMoney(b.newSalePrice,0.01),'Harga jual baru tidak valid');
  }
  const supplier=incoming&&b.supplier!==undefined?b.supplier:p.supplier||'';check(typeof supplier==='string'&&supplier.length<=150&&(!incoming||b.supplier===undefined||supplier.trim()),'Nama supplier wajib, maksimal 150 karakter');ensureOrigins(p);
  if(action==='stock'){check(!cable(p),'Gunakan pengelolaan roll');check(number(b.qty,0.001)&&(p.unit==='meter'||Number.isInteger(b.qty)),'Jumlah tidak valid');check(['in','out'].includes(b.type),'Jenis perubahan tidak valid');const after=round(p.stock+(b.type==='in'?b.qty:-b.qty));check(after>=0,'Stok tidak cukup');detail=`${p.name}: ${p.stock} menjadi ${after} ${p.unit}`;if(b.type==='in'){addOrigin(p,b.qty,supplier.trim());p.supplier=supplier.trim();}else takeOrigins(p,b.qty);p.stock=after;activityLabel=b.type==='in'?'Stok ditambah':'Stok dikurangi';}
  else{check(cable(p),'Bukan produk kabel');if(action==='add-roll'){addOrigin(p,p.rollLength,supplier.trim(),'sealed');p.supplier=supplier.trim();p.sealedRolls++;}else{check(p.sealedRolls>0,'Roll utuh tidak tersedia');const origins=takeOrigins(p,p.rollLength,'sealed');p.sealedRolls--;if(action==='open-roll'){const r={id:randomUUID(),remaining:p.rollLength};p.openedRolls.push(r);for(const origin of origins)addOrigin(p,origin.qty,origin.supplier,r.id,'opened-roll');}}sync(p);detail=p.name;}
  if(b.newSalePrice!==undefined){detail+=' - Harga jual '+p.price+' menjadi '+b.newSalePrice;p.price=b.newSalePrice;}
 }else if(action==='sale'){
  check(Array.isArray(b.items)&&b.items.length>0&&b.items.length<=100,'Keranjang tidak valid');check(['normal','reseller'].includes(b.customerType),'Jenis pelanggan tidak valid');
  const reseller=b.customerType==='reseller';check(!reseller||(typeof b.customer==='string'&&b.customer.trim()),'Nama pembeli wajib');
  const selectedBranch=null;
  const payment=b.payment??'cash';check(['cash','transfer','qris'].includes(payment),'Metode pembayaran tidak valid');
  const items=b.items.map(x=>{
   if(x.quick===true){check(typeof x.name==='string'&&x.name.trim()&&x.name.length<=120&&validMoney(x.price,0.01)&&number(x.qty,1)&&Number.isInteger(x.qty)&&validMoney(x.price*x.qty),'Produk cepat: nama, harga, dan jumlah tidak valid');let id=Date.now();while(db.products.some(p=>p.id===id))id++;const p={id,sku:'TMP-'+randomUUID(),name:x.name.trim(),cat:'Lainnya',unit:'pcs',price:x.price,stock:0,min:0,sold:x.qty,supplier:'',brand:'',temporary:true,reviewStatus:'pending',createdBy:user.name,createdAt:new Date().toISOString()};db.products.push(p);return {productId:id,name:p.name,qty:x.qty,unit:'pcs',price:x.price,temporary:true,supplier:''};}
   const p=db.products.find(p=>p.id===x.id);check(p&&!p.archived&&!p.temporary,'Produk tidak tersedia');check(!p.incomplete,'Produk belum dilengkapi; isi harga terlebih dahulu');check(number(x.qty,0.001),'Jumlah tidak valid');const roll=cable(p)&&x.saleMode==='roll';check(cable(p)||Number.isInteger(x.qty),'Jumlah harus bulat');
   ensureOrigins(p);let supplierAllocations;const price=reseller?x.price:p.price*(roll?p.rollLength:1);check(validMoney(price,reseller?0.01:0),'Harga tidak valid; maksimal Rp1 triliun');check(validMoney(price*x.qty),'Subtotal tidak valid; maksimal Rp1 triliun');
   if(cable(p)){if(roll){check(Number.isInteger(x.qty)&&x.qty<=p.sealedRolls,'Roll utuh tidak cukup');supplierAllocations=takeOrigins(p,x.qty*p.rollLength,'sealed');p.sealedRolls-=x.qty;}else{const r=p.openedRolls.find(r=>r.id===x.sourceRollId);check(r&&x.qty<=r.remaining,'Sisa roll tidak cukup atau roll belum dipilih');supplierAllocations=takeOrigins(p,x.qty,r.id);r.remaining=round(r.remaining-x.qty);p.openedRolls=p.openedRolls.filter(r=>r.remaining>0);}sync(p);}else{check(x.qty<=p.stock,'Stok tidak cukup');supplierAllocations=takeOrigins(p,x.qty);p.stock=round(p.stock-x.qty);}
   p.sold=round(p.sold+x.qty*(roll?p.rollLength:1));return {productId:p.id,name:p.name,supplier:supplierAllocations[0]?.supplier||'',supplierAllocations,qty:x.qty,unit:roll?'roll':p.unit,price,saleMode:roll?'roll':'meter',sourceRollId:x.sourceRollId||null,metersPerRoll:roll?p.rollLength:null};});
  const now=new Date(),date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(now),time=now.toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta'});
  const total=items.reduce((a,x)=>a+x.qty*x.price,0);check(validMoney(total),'Total transaksi tidak valid; maksimal Rp1 triliun');
  const sale={id:nextDocumentId(db,'VS'),date,time,branch:selectedBranch,employeeId:user.id,employee:user.name,customerType:reseller?'Harga manual':'Pelanggan Biasa',customer:typeof b.customer==='string'&&b.customer.trim()?b.customer.trim().slice(0,100):'Pelanggan Biasa',payment:({cash:'Cash',transfer:'Transfer',qris:'QRIS'})[payment],items,total};db.sales.unshift(sale);detail=sale.id;result=sale;
 }else throw Error('Aksi tidak dikenal');
 db.activities.unshift({action,label:activityLabel||undefined,detail,by:user.name,userId:user.id,branch:'-',time:new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})});return result;
}

export function recordInventorySnapshot(db,date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())){
 const products=db.products.filter(p=>!p.archived&&!p.temporary);
 db.inventorySnapshots??=[];
 const row={date,products:products.length,low:products.filter(p=>p.stock<=p.min).length};
 const i=db.inventorySnapshots.findIndex(s=>s.date===date);
 if(i<0)db.inventorySnapshots.push(row);else db.inventorySnapshots[i]=row;
}

// Called only inside the same SQLite transaction as the document save.
export function nextDocumentId(db,prefix){
 if(!['VS','RET'].includes(prefix))throw Error('Jenis nomor dokumen tidak valid');
 const rows=prefix==='VS'?db.sales:(db.returns||[]);
 db.documentSequences??={};
 const pattern=new RegExp('^'+prefix+'-([0-9]+)$');
 const highest=rows.reduce((n,row)=>{const match=pattern.exec(row.id);return match?Math.max(n,Number(match[1])):n;},0);
 const next=Math.max(db.documentSequences[prefix]||0,highest)+1;
 if(!Number.isSafeInteger(next))throw Error('Nomor dokumen melebihi batas');
 db.documentSequences[prefix]=next;
 return prefix+'-'+String(next).padStart(6,'0');
}
