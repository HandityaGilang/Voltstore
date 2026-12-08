import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,mutate} from './store.mjs';
import {manage,importStock,parseCsv} from './management.mjs';
import {stockCsv,csv} from './operations.mjs';
import {returnSale} from './returns.mjs';
const owner={id:'o',name:'Owner',role:'owner'},employee={id:'e',name:'Andi',role:'employee'};
const product={name:'Lampu',sku:'L',cat:'Lampu',unit:'pcs',stock:10,price:20000,min:2};
test('Akses produk/kategori dibatasi, penyesuaian dan nama pelanggan tetap tersedia',()=>{
 const s=openStore(':memory:');try{
  assert.throws(()=>s.transaction(db=>mutate(db,employee,'product',product)),/owner/);
  assert.throws(()=>s.transaction(db=>manage(db,employee,'category',{name:'Baru'})),/owner/);
  s.transaction(db=>manage(db,owner,'category',{name:"Peralatan & O'Ring"}));
  s.transaction(db=>mutate(db,owner,'product',{...product,cat:"Peralatan & O'Ring"}));
  const id=s.read().products[0].id;
  assert.throws(()=>s.transaction(db=>mutate(db,employee,'product',{...product,id})),/owner/);
  s.transaction(db=>mutate(db,employee,'stock',{id,type:'in',qty:2}));
  s.transaction(db=>mutate(db,employee,'stock',{id,type:'out',qty:1}));
  const sale=s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',customer:'Ibu Rina',items:[{id,qty:1,price:1}]}));
  assert.equal(sale.customer,'Ibu Rina');assert.equal(sale.total,20000);assert.equal(s.read().products[0].stock,10);
 }finally{s.sql.close();}
});
test('CSV stok roundtrip, SKU baru, stok akhir, rollback seluruh file dan akses',()=>{
 const s=openStore(':memory:');try{
  s.transaction(db=>mutate(db,owner,'product',{...product,name:'=Lampu, "terang"'}));
  const exported=stockCsv(s.read());
  assert.throws(()=>s.transaction(db=>importStock(db,employee,{csv:exported})),/owner/);
  s.transaction(db=>importStock(db,owner,{csv:exported}));assert.equal(s.read().products[0].name,'=Lampu, "terang"');
  const rows=parseCsv(exported.replace(/^\ufeff/,''));rows[1][5]='25';rows.push([...rows[1]]);rows[2][0]='NEW';rows[2][5]='3';
  s.transaction(db=>importStock(db,owner,{csv:csv(rows)}));assert.deepEqual(s.read().products.map(p=>p.stock),[25,3]);
  const before=JSON.stringify(s.read());rows[1][5]='40';rows[2][6]='bukan angka';
  assert.throws(()=>s.transaction(db=>importStock(db,owner,{csv:csv(rows)})),/Angka/);assert.equal(JSON.stringify(s.read()),before);
 }finally{s.sql.close();}
});
test('CSV kabel mempertahankan gulungan terbuka dan pengurangan roll tidak negatif',()=>{
 const s=openStore(':memory:');try{
  s.transaction(db=>mutate(db,owner,'product',{...product,cat:'Kabel',unit:'meter',rollLength:100,stock:2}));const id=s.read().products[0].id;
  s.transaction(db=>mutate(db,employee,'open-roll',{id}));const rolls=s.read().products[0].openedRolls;
  s.transaction(db=>importStock(db,owner,{csv:stockCsv(db)}));assert.deepEqual(s.read().products[0].openedRolls,rolls);
  const rows=parseCsv(stockCsv(s.read()).replace(/^\ufeff/,''));rows[1][12]='50';rows[1][5]='150';
  assert.throws(()=>s.transaction(db=>importStock(db,owner,{csv:csv(rows)})),/terbuka/);
  s.transaction(db=>mutate(db,employee,'remove-roll',{id}));assert.equal(s.read().products[0].stock,100);
  assert.throws(()=>s.transaction(db=>mutate(db,employee,'remove-roll',{id})),/tersedia/);
 }finally{s.sql.close();}
});
test('Retur supplier potongan pembelian atau barang, owner saja dan pengulangan aman',()=>{
 const s=openStore(':memory:');try{
  s.transaction(db=>mutate(db,owner,'product',product));const id=s.read().products[0].id;
  const sale=s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id,qty:4}]}));
  for(let i=0;i<2;i++)s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'Rusak',items:[{index:0,qty:2,condition:'damaged'}]}));
  const [a,b]=s.read().damaged;
  assert.throws(()=>s.transaction(db=>manage(db,employee,'supplier-settle',{id:a.id,type:'goods'})),/owner/);
  assert.throws(()=>s.transaction(db=>manage(db,owner,'supplier-settle',{id:a.id,type:'credit',amount:0})),/Nominal/);
  s.transaction(db=>manage(db,owner,'supplier-settle',{id:a.id,type:'credit',amount:35000}));assert.equal(s.read().products[0].stock,6);
  for(let i=0;i<2;i++)s.transaction(db=>manage(db,owner,'supplier-settle',{id:b.id,type:'goods'}));
  assert.equal(s.read().products[0].stock,8);assert.equal(s.read().damaged[0].settlement.amount,35000);assert.equal(s.read().activities.filter(a=>a.action==='supplier-settle').length,2);
 }finally{s.sql.close();}
});

test('Metode pembayaran tersimpan dan nilai di luar pilihan ditolak',()=>{const s=openStore(':memory:');try{s.transaction(db=>mutate(db,owner,'product',product));const id=s.read().products[0].id;for(const [payment,label] of [['cash','Cash'],['transfer','Transfer'],['qris','QRIS']]){const sale=s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',payment,items:[{id,qty:1}]}));assert.equal(sale.payment,label);}const before=JSON.stringify(s.read());assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',payment:'invalid',items:[{id,qty:1}]})),/Metode pembayaran/);assert.equal(JSON.stringify(s.read()),before);}finally{s.sql.close();}});

test('Produk cepat: penjualan atomik, penolakan, persetujuan dan histori tetap utuh',()=>{
 const s=openStore(':memory:');try{
  const payload={customerType:'normal',items:[{quick:true,name:'Prise neuve',price:15000,qty:2}]};
  const sale=s.transaction(db=>mutate(db,employee,'sale',payload));const id=sale.items[0].productId;
  assert.equal(sale.total,30000);assert.equal(s.read().products[0].temporary,true);
  assert.throws(()=>s.transaction(db=>manage(db,employee,'product-review',{id,decision:'reject'})),/owner/);
  const before=JSON.stringify(s.read());assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{...payload,items:[...payload.items,{id:999,qty:1}]})));assert.equal(JSON.stringify(s.read()),before);
  const body={id,decision:'approve',product:{...product,sku:'QUICK-1',stock:7,supplierPrice:9000,brand:'Brand A'}};
  s.transaction(db=>manage(db,owner,'product-review',body));assert.equal(s.read().products[0].id,id);assert.equal(s.read().products[0].stock,7);assert.equal(s.read().products[0].supplierPrice,9000);assert.equal(s.read().sales[0].items[0].name,'Prise neuve');
  assert.throws(()=>s.transaction(db=>manage(db,owner,'category-delete',{name:'Lampu'})),/aktif/);
  s.transaction(db=>manage(db,owner,'product-delete',{id}));assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id,qty:1}]})),/tersedia/);
  s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'Retur',items:[{index:0,qty:1,condition:'sellable'}]}));assert.equal(s.read().products[0].stock,7);
  s.transaction(db=>manage(db,owner,'category-delete',{name:'Lampu'}));assert.throws(()=>s.transaction(db=>mutate(db,owner,'product',{...product,sku:'NO'})),/Kategori/);
  s.transaction(db=>manage(db,owner,'category',{name:'Lampu'}));
  const next=s.transaction(db=>mutate(db,employee,'sale',payload));s.transaction(db=>manage(db,owner,'product-review',{id:next.items[0].productId,decision:'reject'}));assert.equal(s.read().products.at(-1).reviewStatus,'rejected');
 }finally{s.sql.close();}
});

test('Produk cepat dari stok tidak membuat nota, stok jual, atau omzet sampai disetujui',()=>{
 const s=openStore(':memory:');try{
 const before=s.read();const result=s.transaction(db=>mutate(db,employee,'quick-product',{name:'Adaptor baru',price:18000,stock:999,supplierPrice:1,temporary:false}));
 const p=s.read().products[0];assert.equal(p.id,result.id);assert.equal(p.source,'stock');assert.equal(p.temporary,true);assert.equal(p.stock,0);assert.equal(p.sold,0);assert.equal(p.supplierPrice,undefined);assert.deepEqual(s.read().sales,before.sales);
 assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id:p.id,qty:1}]})),/tersedia/);
 assert.throws(()=>s.transaction(db=>manage(db,employee,'product-review',{id:p.id,decision:'approve'})),/owner/);
 s.transaction(db=>manage(db,owner,'product-review',{id:p.id,decision:'approve',product:{...product,name:p.name,sku:'APPROVED-STOCK',stock:5,price:18000}}));
 assert.equal(s.read().products[0].temporary,false);assert.equal(s.read().products[0].stock,5);assert.equal(s.read().products[0].sold,0);assert.equal(s.read().sales.length,0);
 }finally{s.sql.close();}
});
test('Validasi produk cepat stok dan penolakan tidak mengubah penjualan',()=>{
 const s=openStore(':memory:');try{
 for(const data of [{name:'',price:10},{name:'A',price:0},{name:'A',price:1e308},{name:'x'.repeat(121),price:10}]){const before=s.read();assert.throws(()=>s.transaction(db=>mutate(db,employee,'quick-product',data)));assert.deepEqual(s.read(),before);}
 const result=s.transaction(db=>mutate(db,employee,'quick-product',{name:'Test',price:1000}));s.transaction(db=>manage(db,owner,'product-review',{id:result.id,decision:'reject'}));assert.equal(s.read().products[0].reviewStatus,'rejected');assert.equal(s.read().sales.length,0);
 }finally{s.sql.close();}
});

test('Tanpa SKU: kode internal unik, edit stabil, CSV tidak menggandakan, dan bisa diberi SKU',()=>{
 const s=openStore(':memory:');try{
  for(let i=0;i<2;i++)s.transaction(db=>mutate(db,owner,'product',{...product,sku:'',noSku:true}));
  const [a,b]=s.read().products;assert.notEqual(a.sku,b.sku);assert.equal(a.noSku,true);
  s.transaction(db=>mutate(db,owner,'product',{...a,name:'Lampu tanpa kode',sku:'',noSku:true}));assert.equal(s.read().products[0].sku,a.sku);
  s.transaction(db=>importStock(db,owner,{csv:stockCsv(s.read())}));assert.equal(s.read().products.length,2);assert.equal(s.read().products[0].noSku,true);assert.equal(s.read().products[0].sku,a.sku);
  const target=openStore(':memory:');try{target.transaction(db=>importStock(db,owner,{csv:stockCsv(s.read())}));target.transaction(db=>importStock(db,owner,{csv:stockCsv(target.read())}));assert.equal(target.read().products.length,2);assert.equal(target.read().products[0].noSku,true);}finally{target.sql.close();}
  s.transaction(db=>mutate(db,owner,'product',{...s.read().products[0],sku:'LAMP-NEW',noSku:false}));assert.equal(s.read().products[0].sku,'LAMP-NEW');assert.equal(s.read().products[0].noSku,false);
  assert.throws(()=>s.transaction(db=>mutate(db,owner,'product',{...product,sku:'',noSku:false})),/SKU/);
 }finally{s.sql.close();}
});

test('Produk belum lengkap: stok tercatat, jual diblokir, CSV menjaga status, lengkapi membuka penjualan',()=>{
 const s=openStore(':memory:');try{
  s.transaction(db=>mutate(db,owner,'product',{...product,incomplete:true,price:0,supplierPrice:0}));
  let p=s.read().products[0];assert.equal(p.stock,10);
  for(const customerType of ['normal','reseller'])assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{customerType,customer:'QC',items:[{id:p.id,qty:1,price:20000}]})),/belum dilengkapi/);
  assert.equal(s.read().sales.length,0);assert.equal(s.read().products[0].stock,10);
  s.transaction(db=>importStock(db,owner,{csv:stockCsv(s.read())}));assert.equal(s.read().products[0].incomplete,true);
  assert.throws(()=>s.transaction(db=>mutate(db,owner,'product',{...p,incomplete:false})),/harga jual/);
  s.transaction(db=>mutate(db,owner,'product',{...p,incomplete:false,price:20000}));
  s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id:p.id,qty:1}]}));assert.equal(s.read().products[0].stock,9);assert.equal(s.read().sales[0].total,20000);
 }finally{s.sql.close();}
});

test('Kategori produk dapat diedit lebih dari satu, filter data dan CSV mempertahankan pilihan',()=>{
 const s=openStore(':memory:');try{
  s.transaction(db=>mutate(db,owner,'product',product));let p=s.read().products[0];
  const sale=s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id:p.id,qty:1}]}));
  s.transaction(db=>mutate(db,owner,'product',{...p,cat:'Aksesori',categories:['Aksesori','Instalasi']}));p=s.read().products[0];assert.equal(p.cat,'Aksesori');assert.deepEqual(p.categories,['Aksesori','Instalasi']);assert.equal(p.stock,9);assert.deepEqual(s.read().sales[0],sale);
  assert.throws(()=>s.transaction(db=>manage(db,owner,'category-delete',{name:'Instalasi'})),/digunakan/);
  assert.throws(()=>s.transaction(db=>mutate(db,owner,'product',{...p,categories:['Tidak ada']})),/Kategori/);
  s.transaction(db=>importStock(db,owner,{csv:stockCsv(s.read())}));assert.deepEqual(s.read().products[0].categories,['Aksesori','Instalasi']);
  s.transaction(db=>manage(db,owner,'brand',{name:'BROCO'}));assert.deepEqual(s.read().brands,['BROCO']);assert.throws(()=>s.transaction(db=>manage(db,owner,'brand',{name:'broco'})),/sudah ada/);assert.throws(()=>s.transaction(db=>manage(db,employee,'brand',{name:'X'})),/owner/);
 }finally{s.sql.close();}
});
test('Edit kategori kabel tidak menghapus gulungan; CSV baru tetap mempertahankan mode roll',()=>{
 const s=openStore(':memory:'),target=openStore(':memory:');try{
  s.transaction(db=>mutate(db,owner,'product',{...product,sku:'WIRE',cat:'Kabel',unit:'meter',rollLength:100,stock:2}));let p=s.read().products[0];
  s.transaction(db=>mutate(db,owner,'product',{...p,cat:'Instalasi',categories:['Instalasi','Aksesori']}));p=s.read().products[0];assert.equal(p.stock,200);assert.equal(p.sealedRolls,2);assert.equal(p.rollLength,100);
  target.transaction(db=>importStock(db,owner,{csv:stockCsv(s.read())}));let copy=target.read().products[0];assert.equal(copy.sealedRolls,2);assert.equal(copy.stock,200);assert.deepEqual(copy.categories,['Instalasi','Aksesori']);
  target.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id:copy.id,qty:1,saleMode:'roll'}]}));assert.equal(target.read().products[0].stock,100);
 }finally{s.sql.close();target.sql.close();}
});
