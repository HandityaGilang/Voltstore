import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStore,mutate,recordInventorySnapshot} from './store.mjs';
import {returnSale} from './returns.mjs';
import {manage} from './management.mjs';
import './public/metrics.js';
const owner={id:'o',name:'Owner',role:'owner'},employee={id:'e',name:'Andi',role:'employee'};
function fixture(){const s=openStore(':memory:');s.transaction(db=>mutate(db,owner,'product',{name:'Lampu',sku:'L',cat:'Lampu',unit:'pcs',stock:10,min:2,price:20000,supplier:'Supplier A'}));const id=s.read().products[0].id;const sale=s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id,qty:3}]}));return {s,id,sale};}
test('Kredit supplier tidak menjadi kas/stok; pemakaian parsial, batas, akses dan retry',()=>{const {s,sale}=fixture();try{
 s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'Tukar',items:[{index:0,qty:1,condition:'sellable'}]}));const id=s.read().damaged[0].id;
 assert.throws(()=>s.transaction(db=>manage(db,owner,'supplier-settle',{id,type:'money',amount:25000})),/potongan/);
 s.transaction(db=>manage(db,owner,'supplier-settle',{id,type:'credit',amount:25000}));
 const body={id,amount:10000,reference:'SUP-01',requestId:'credit-use-test-0001'};
 assert.throws(()=>s.transaction(db=>manage(db,employee,'supplier-credit-use',body)),/owner/);
 for(let i=0;i<2;i++)s.transaction(db=>manage(db,owner,'supplier-credit-use',body));
 assert.equal(s.read().damaged[0].settlement.uses.length,1);
 const before=JSON.stringify(s.read());assert.throws(()=>s.transaction(db=>manage(db,owner,'supplier-credit-use',{...body,amount:16000,requestId:'credit-use-test-0002'})),/sisa/);assert.equal(JSON.stringify(s.read()),before);
 s.transaction(db=>manage(db,owner,'supplier-credit-use',{...body,amount:15000,reference:'SUP-02',requestId:'credit-use-test-0002'}));
 assert.equal(s.read().damaged[0].settlement.uses.reduce((n,u)=>n+u.amount,0),25000);
 assert.equal(s.read().products[0].stock,7);assert.equal(s.read().sales.length,1);
 }finally{s.sql.close();}});
test('Hapus nota mengurangi laporan tanpa pengurangan retur ganda dan riwayat tetap ada',()=>{const {s,sale}=fixture();try{
 assert.throws(()=>s.transaction(db=>manage(db,employee,'sale-archive',{id:sale.id,confirmed:true})),/owner/);
 assert.throws(()=>s.transaction(db=>manage(db,owner,'sale-archive',{id:sale.id})),/Konfirmasi/);
 s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'Rusak',items:[{index:0,qty:1,condition:'damaged'}]}));
 for(let i=0;i<2;i++)s.transaction(db=>manage(db,owner,'sale-archive',{id:sale.id,confirmed:true}));
 assert.equal(s.read().activities.filter(a=>a.action==='sale-archive').length,1);assert.equal(s.read().products[0].stock,7);
 assert.throws(()=>s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'Rusak',items:[{index:0,qty:1,condition:'damaged'}]})),/dihapus/);
 const row=VoltMetrics.series(s.read(),sale.date,7).at(-1);assert.equal(row.gross,0);assert.equal(row.credit,0);assert.equal(row.net,0);assert.equal(row.transactions,0);assert.ok(s.read().sales[0].archivedAt);assert.equal(s.read().damaged[0].saleId,sale.id);
 }finally{s.sql.close();}});
test('Grafik lintas bulan, retur minggu berikutnya, nilai negatif, tanggal WIB dan stok tidak direkayasa',()=>{
 const db={products:[{stock:1,min:2}],sales:[{date:'2026-10-25',total:100},{date:'2026-11-01',total:20}],returns:[{date:'2026-11-01',credit:100}],damaged:[{date:'2026-11-01',settlement:{type:'credit',amount:30,at:'2026-10-31T18:00:00Z',uses:[{amount:10}]}}],inventorySnapshots:[{date:'2026-10-31',products:2,low:0}]};
 const rows=VoltMetrics.series(db,'2026-11-01',7);assert.equal(rows.length,7);assert.equal(rows[0].date,'2026-10-26');assert.equal(rows[0].products,null);assert.equal(rows.at(-2).products,2);assert.equal(rows.at(-1).products,1);assert.equal(rows.at(-1).low,1);assert.equal(rows.at(-1).net,-80);assert.equal(rows.at(-1).supplierCredit,30);assert.equal(rows.reduce((n,r)=>n+r.gross,0),20);
 assert.equal(VoltMetrics.series(db,'2026-11-01',14).reduce((n,r)=>n+r.gross,0),120);
 recordInventorySnapshot(db,'2026-11-01');recordInventorySnapshot(db,'2026-11-01');assert.equal(db.inventorySnapshots.length,2);
});
test('Retur kabel roll utuh dan terbuka masuk supplier dalam meter tanpa restock',()=>{const s=openStore(':memory:');try{
 s.transaction(db=>mutate(db,owner,'product',{name:'Kabel',sku:'K',cat:'Kabel',unit:'meter',stock:3,min:10,price:1000,rollLength:100}));const id=s.read().products[0].id;
 const sale=s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id,qty:2,saleMode:'roll'}]}));
 for(const condition of ['sellable','opened'])s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'Kembali',items:[{index:0,qty:1,condition}]}));
 assert.equal(s.read().products[0].stock,100);assert.equal(s.read().products[0].sealedRolls,1);assert.equal(s.read().products[0].openedRolls.length,0);assert.deepEqual(s.read().damaged.map(r=>r.qty),[100,100]);
 const row=s.read().damaged[0];for(let i=0;i<2;i++)s.transaction(db=>manage(db,owner,'supplier-settle',{id:row.id,type:'goods'}));assert.equal(s.read().products[0].stock,200);
 }finally{s.sql.close();}});


test('Nomor sederhana tetap unik setelah arsip, rollback, dan pembukaan ulang database',async()=>{
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const folder=mkdtempSync(join(tmpdir(),'voltstore-number-')),file=join(folder,'test.sqlite');let s=openStore(file);
 try{
  s.transaction(db=>mutate(db,owner,'product',{name:'Lampu',sku:'SEQ',cat:'Lampu',unit:'pcs',stock:20,min:1,price:1000}));const id=s.read().products[0].id;
  const sell=db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id,qty:1}]});
  const first=s.transaction(sell);assert.equal(first.id,'VS-000001');
  s.transaction(db=>manage(db,owner,'sale-archive',{id:first.id,confirmed:true}));
  assert.throws(()=>s.transaction(db=>{sell(db);throw Error('Rollback');}),/Rollback/);
  s.sql.close();s=openStore(file);const second=s.transaction(sell);assert.equal(second.id,'VS-000002');
  const other=openStore(file);try{assert.equal(other.transaction(sell).id,'VS-000003');}finally{other.sql.close();}
  const ret=s.transaction(db=>returnSale(db,employee,{saleId:second.id,type:'exchange',reason:'Tukar',items:[{index:0,qty:1,condition:'damaged'}],replacement:{customerType:'normal',items:[{id,qty:1}]}}));
  assert.equal(ret.id,'RET-000001');assert.equal(ret.replacementSaleId,'VS-000004');assert.equal(ret.saleId,second.id);
  assert.equal(new Set(s.read().sales.map(s=>s.id)).size,4);
  s.transaction(db=>{db.documentSequences.VS=1;});assert.equal(s.transaction(sell).id,'VS-000005');
 }finally{s.sql.close();rmSync(folder,{recursive:true,force:true});}
});
test('Nomor lama tidak diubah dan nomor besar tidak terpotong',async()=>{
 const {nextDocumentId}=await import('./store.mjs');const db={sales:[{id:'VS-1234567'},{id:'VS-uuid-lama'}]};
 assert.equal(nextDocumentId(db,'VS'),'VS-1234568');assert.equal(db.sales[1].id,'VS-uuid-lama');
});

test('Suara hanya pemberitahuan baru; simpan, tombol, pemuatan ulang data dan toggle tetap senyap',async()=>{
 const {readFileSync}=await import('node:fs');const {runInNewContext}=await import('node:vm');
 const listeners={},storage=new Map();let played=0,toasts=0,clock=0;
 class FakeAudio {state='running';destination={};decodeAudioData(){return Promise.resolve({});}createGain(){return {gain:{},connect(){},disconnect(){}}}createBufferSource(){return {connect(){},disconnect(){},start(){played++}}}}
 const context={window:{AudioContext:FakeAudio},document:{hidden:false,addEventListener:(event,fn)=>listeners[event]=fn,getElementById:()=>null},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}),toast:()=>toasts++,Date:{now:()=>clock},setInterval:()=>0};
 runInNewContext(readFileSync(new URL('./public/sounds.js',import.meta.url),'utf8'),context);
 const state=(ids,role='owner')=>({user:{id:role,role},db:{reviewProducts:ids.map(id=>({id,reviewStatus:'pending'}))}});
 context.receiveReviewNotifications(state([1]));listeners.pointerdown();context.toast('Penjualan tersimpan');
 await new Promise(resolve=>setImmediate(resolve));assert.equal(played,0);
 context.receiveReviewNotifications(state([1,2]));await new Promise(resolve=>setImmediate(resolve));assert.equal(played,1);
 clock+=2000;context.receiveReviewNotifications(state([1,2]));assert.equal(played,1);
 context.toggleNotificationSound();context.receiveReviewNotifications(state([1,2,3]));assert.equal(played,1);assert.equal(storage.get('voltstore.sound'),'off');
 context.toggleNotificationSound();assert.equal(played,1);context.toast('Tombol simpan');assert.equal(played,1);
 context.receiveReviewNotifications(state([1,2,3,4]));await new Promise(resolve=>setImmediate(resolve));assert.equal(played,2);
 clock+=2000;context.receiveReviewNotifications(state([5],'employee'));assert.equal(played,2);
 context.window.AudioContext=class{constructor(){throw Error('No audio')}};
 const blocked={...context,localStorage:{getItem:()=>null,setItem(){}},toast:()=>toasts++};runInNewContext(readFileSync(new URL('./public/sounds.js',import.meta.url),'utf8'),blocked);assert.doesNotThrow(()=>{listeners.pointerdown();blocked.receiveReviewNotifications(state([]));blocked.receiveReviewNotifications(state([1]));});
});
test('Hapus nota lintas periode mengecualikan retur terkait, bukan nota pengganti atau catatan supplier',()=>{
 const db={products:[],sales:[{id:'A',date:'2026-11-01',total:100,archivedAt:'yes'},{id:'B',date:'2026-11-08',total:120,returnFrom:'A'}],returns:[{saleId:'A',date:'2026-11-08',credit:100}],damaged:[{saleId:'A',date:'2026-11-08'}]};
 const rows=VoltMetrics.series(db,'2026-11-08',14);assert.equal(rows.reduce((n,r)=>n+r.net,0),120);assert.equal(rows.at(-1).credit,0);assert.equal(rows.at(-1).supplierReturns,1);
 db.sales[1].archivedAt='yes';assert.equal(VoltMetrics.series(db,'2026-11-08',14).reduce((n,r)=>n+r.net,0),0);
});


test('Sinkronisasi otomatis mendeteksi perubahan, menunda form, dan pulih setelah koneksi gagal',async()=>{
 const {readFileSync}=await import('node:fs');const {runInNewContext}=await import('node:vm');
 let checks=0,refreshes=0,revision=1,failure=false,editing=false;
 const modal={innerHTML:''};const listeners={};
 const context={serverPresence:{fail(){}},paintServerPresence(){},signedIn:{id:'owner'},busy:false,page:'Laporan Penjualan',refreshGeneration:0,serverRevision:1,serverToday:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date()),Date,Intl,
 document:{hidden:false,activeElement:{matches:()=>editing},getElementById:()=>modal,addEventListener:(e,f)=>listeners[e]=f},window:{addEventListener:(e,f)=>listeners[e]=f},setInterval:(fn,ms)=>assert.equal(ms,2000),
 api:async()=>{checks++;if(failure)throw Error('offline');return {revision};},refresh:async options=>{assert.equal(options.background,true);refreshes++;context.serverRevision=revision;}};
 runInNewContext(readFileSync(new URL('./public/sync.js',import.meta.url),'utf8'),context);
 await context.syncLatest();assert.equal(checks,1);assert.equal(refreshes,0);
 revision=2;await context.syncLatest();assert.equal(refreshes,1);
 modal.innerHTML='<form>Isian belum tersimpan</form>';revision=3;await context.syncLatest();assert.equal(refreshes,1);assert.equal(checks,3);
 modal.innerHTML='';editing=true;await context.syncLatest();assert.equal(checks,4);
 editing=false;context.page='Penjualan';await context.syncLatest();assert.equal(checks,5);
 context.page='Dashboard';failure=true;await context.syncLatest();assert.equal(refreshes,1);
 failure=false;await context.syncLatest();assert.equal(refreshes,2);
 context.api=async()=>{modal.innerHTML='Nota sedang dibuka';return {revision:4};};await context.syncLatest();assert.equal(refreshes,2);
 modal.innerHTML='';context.document.hidden=true;await context.syncLatest();assert.equal(refreshes,2);
});
test('Revisi sinkronisasi hanya berubah setelah transaksi berhasil',()=>{
 const s=openStore(':memory:');try{const before=s.revision;assert.throws(()=>s.transaction(()=>{throw Error('gagal');}));assert.equal(s.revision,before);s.transaction(db=>{db.categories=['Baru'];});assert.ok(s.revision>before);}finally{s.sql.close();}
});


test('Notification dismissal preserves transactions and stock',()=>{
 const {s}=fixture();try{
 s.transaction(db=>db.products.push({id:999,name:'Produk cepat',temporary:true,reviewStatus:'pending',stock:0}));
 const before=s.read();
 assert.throws(()=>s.transaction(db=>manage(db,employee,'notification',{id:999,type:'done'})),/owner/);
 for(const type of ['done','delete'])for(let i=0;i<2;i++)s.transaction(db=>manage(db,owner,'notification',{id:999,type}));
 const after=s.read(),p=after.products.find(p=>p.id===999);
 assert.ok(p.notificationDoneAt);assert.ok(p.notificationDeletedAt);assert.equal(p.reviewStatus,'pending');assert.equal(p.stock,0);
 assert.deepEqual(after.sales,before.sales);assert.deepEqual(after.products[0],before.products[0]);assert.equal(after.activities.filter(a=>a.action==='notification').length,2);
 }finally{s.sql.close();}
});
test('Server clock detects stale connection and recovers',async()=>{
 const {readFileSync}=await import('node:fs');const {runInNewContext}=await import('node:vm');
 const ctx={performance:{now:()=>0},setInterval(){},window:{addEventListener(){}},document:{getElementById:()=>null}};
 runInNewContext(readFileSync(new URL('./public/presence.js',import.meta.url),'utf8'),ctx);
 let tick=0;const p=ctx.createServerPresence(()=>tick);assert.equal(p.read().connected,false);
 p.accept({serverTime:'2026-12-01T00:00:00Z',pendingCount:2});tick=2000;
 assert.equal(p.read().time.toISOString(),'2026-12-01T00:00:02.000Z');assert.equal(p.read().pending,2);assert.equal(p.read().connected,true);
 tick=10000;assert.equal(p.read().connected,false);p.accept({serverTime:'2026-12-01T00:00:10Z',pendingCount:0});assert.equal(p.read().connected,true);
 p.fail();assert.equal(p.read().connected,false);
});


test('Batas uang berlaku pada produk, supplier, harga manual, quick, roll dan total; rollback utuh',()=>{
 const s=openStore(':memory:');try{
 const p={name:'QC',sku:'MONEY',cat:'Lampu',unit:'pcs',stock:10,min:1,price:600000000000};
 for(const bad of [{...p,price:1e308},{...p,supplierPrice:1e308}])assert.throws(()=>s.transaction(db=>mutate(db,owner,'product',bad)));
 s.transaction(db=>mutate(db,owner,'product',p));const id=s.read().products[0].id;
 const cases=[{customerType:'reseller',customer:'QC',items:[{id,qty:1,price:1e308}]},{customerType:'normal',items:[{quick:true,name:'QC',qty:2,price:1e308}]},{customerType:'normal',items:[{id,qty:1},{id,qty:1}]},{customerType:'normal',items:[{quick:true,name:'QC',qty:2,price:600000000000}]}];
 for(const input of cases){const before=s.read();assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',input)));assert.deepEqual(s.read(),before);}
 s.transaction(db=>mutate(db,owner,'product',{...p,sku:'ROLL',cat:'Kabel',unit:'meter',rollLength:100,price:20000000000,stock:1}));const roll=s.read().products.at(-1),before=s.read();
 assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{customerType:'normal',items:[{id:roll.id,qty:1,saleMode:'roll'}]})));assert.deepEqual(s.read(),before);
 const accepted=s.transaction(db=>mutate(db,employee,'sale',{customerType:'reseller',customer:'QC',items:[{id,qty:1,price:1000000000000}]}));assert.equal(accepted.total,1000000000000);
 }finally{s.sql.close();}
});
test('Penggantian supplier ke produk archived atau sementara ditolak tanpa menutup laporan',()=>{
 const {s,sale,id}=fixture();try{
 s.transaction(db=>returnSale(db,employee,{saleId:sale.id,type:'refund',reason:'QC',items:[{index:0,qty:1,condition:'damaged'}]}));const row=s.read().damaged[0];
 for(const field of ['archived','temporary']){
 s.transaction(db=>{const p=db.products.find(p=>p.id===id);p.archived=false;p.temporary=false;p[field]=true;});const before=s.read();
 assert.throws(()=>s.transaction(db=>manage(db,owner,'supplier-settle',{id:row.id,type:'goods'})),/Produk tujuan harus aktif/);assert.deepEqual(s.read(),before);assert.equal(s.read().damaged[0].settlement,undefined);
 }
 }finally{s.sql.close();}
});
test('Forecast bersih: parsial, tanggal retur, nota dihapus, kabel dan ranking',()=>{
 const db={products:[{id:1,name:'Lampu',unit:'pcs',stock:3},{id:2,name:'Kabel',unit:'meter',rollLength:100,stock:0}],sales:[{id:'A',date:'2026-11-25',items:[{productId:1,qty:3,price:20000,unit:'pcs'}]},{id:'B',date:'2026-12-01',items:[{productId:2,qty:2,price:100000,unit:'roll',metersPerRoll:100}]}],returns:[{saleId:'A',date:'2026-12-01',items:[{productId:1,qty:1,price:20000,unit:'pcs'}]},{saleId:'B',date:'2026-12-01',items:[{productId:2,qty:1,price:100000,unit:'roll',metersPerRoll:100}]}]};
 let rows=VoltMetrics.forecast(db,'2026-11-25','2026-12-01',7);assert.deepEqual(rows.map(r=>[r.p.id,r.qty,r.revenue]),[[2,100,100000],[1,2,40000]]);
 assert.equal(VoltMetrics.forecast(db,'2026-11-25','2026-11-30',6)[0].qty,3);
 rows=VoltMetrics.forecast(db,'2026-12-01','2026-12-01',1);assert.deepEqual(rows.map(r=>r.p.id),[2]);
 db.sales[0].archivedAt='yes';assert.equal(VoltMetrics.forecast(db,'2026-11-25','2026-12-01',7,'pcs').length,0);
 db.returns[1].items[0].qty=2;assert.equal(VoltMetrics.forecast(db,'2026-11-25','2026-12-01',7).length,0);
});
