import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openStore,mutate,passwordHash,verify} from './store.mjs';
test('Password disimpan sebagai hash dan diverifikasi',()=>{const hash=passwordHash('contoh-password-panjang');assert(!hash.includes('contoh'));assert(verify('contoh-password-panjang',hash));assert(!verify('salah',hash));});
test('Stok roll, rollback transaksi gagal, hak akses, harga dan cabang',()=>{
 const dir=mkdtempSync(join(tmpdir(),'voltstore-test-')),s=openStore(join(dir,'test.sqlite'));
 const owner={id:'o',name:'Owner',role:'owner',branch:0},employee={id:'e',name:'Andi',role:'employee',branch:1};
 const product={id:null,name:'Kabel',sku:'KBL-1',cat:'Kabel',unit:'meter',rollLength:500,price:1500,stock:2,min:100};
 try{
  s.transaction(db=>mutate(db,owner,'product',product));const id=s.read().products[0].id;
  s.transaction(db=>mutate(db,employee,'open-roll',{id}));let p=s.read().products[0];assert.equal(p.stock,1000);assert.equal(p.sealedRolls,1);const sourceRollId=p.openedRolls[0].id;
  const sale={branch:2,customerType:'normal',items:[{id,qty:35,saleMode:'meter',sourceRollId,price:1}]};
  const result=s.transaction(db=>mutate(db,employee,'sale',sale));assert.equal(result.branch,null);assert.equal(result.total,52500);assert.equal(s.read().products[0].stock,965);
  const before=JSON.stringify(s.read());assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{...sale,items:[...sale.items,{id,qty:9999,saleMode:'roll'}]})),/cukup/);assert.equal(JSON.stringify(s.read()),before);
  assert.throws(()=>s.transaction(db=>mutate(db,employee,'sale',{...sale,items:[{id,qty:-1}]})),/Jumlah/);
  s.sql.close();const reopened=openStore(join(dir,'test.sqlite'));assert.equal(reopened.read().products[0].stock,965);reopened.sql.close();
 }finally{try{s.sql.close();}catch{}rmSync(dir,{recursive:true,force:true});}
});
test('HTTP login, pembatasan API dan idempotensi penjualan',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'voltstore-http-')),file=join(dir,'db.sqlite'),db=openStore(file);
 db.sql.prepare('INSERT INTO users(id,username,name,hash,role,branch) VALUES(?,?,?,?,?,?)').run('e','andi','Andi',passwordHash('password-testing-123'),'employee',1);
 db.sql.prepare('INSERT INTO users(id,username,name,hash,role,branch) VALUES(?,?,?,?,?,?)').run('o','owner','Owner',passwordHash('owner-test-123'),'owner',-1);
 db.transaction(state=>mutate(state,{name:'Owner',role:'owner',branch:0},'product',{name:'Lampu',sku:'LED-1',cat:'Lampu',unit:'pcs',price:25000,stock:5,min:1}));const id=db.read().products[0].id;db.sql.close();
 const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{...process.env,DB_PATH:file,PORT:'18789'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',code=>reject(Error('Server exited '+code)));});
  const call=(path,data,cookie,key)=>fetch('http://127.0.0.1:18789/api/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...(key?{'Idempotency-Key':key}:{})},body:data?JSON.stringify(data):undefined});
  const home=await fetch('http://127.0.0.1:18789/');const html=await home.text();
  assert.ok(html.includes('class="simple-ui"'));assert.ok(html.includes('src="/simple.js"'));assert.ok(!html.includes('demo-login.js'));assert.ok(!html.includes('Dummy 2'));assert.equal(home.headers.get('x-frame-options'),'DENY');
  assert.equal((await fetch('http://127.0.0.1:18789/demo-login.js')).status,404);
  assert.equal((await fetch('http://127.0.0.1:18789/mobile-preview.html')).status,404);
  const ui=await(await fetch('http://127.0.0.1:18789/simple.js')).text();assert.ok(!ui.includes('PreviewVolt2026!'));assert.ok(!ui.includes('simpleDemoLogin'));
  for(const asset of ['/simple.css','/presence.js','/assets/icons/illustration-notification.svg'])assert.equal((await fetch('http://127.0.0.1:18789'+asset)).status,200);
  assert.equal((await call('state')).status,401);assert.equal((await call('updates')).status,401);
  const ownerLogin=await call('login',{username:'owner',password:'owner-test-123'}),ownerCookie=ownerLogin.headers.get('set-cookie').split(';')[0];
  const beforeUpdate=await(await call('updates',null,ownerCookie)).json();
  const audio=await fetch('http://127.0.0.1:18789/assets/sounds/volt-notification-marimba.wav');assert.equal(audio.status,200);assert.equal(audio.headers.get('content-type'),'audio/wav');assert.equal(Buffer.from(await audio.arrayBuffer()).subarray(0,4).toString(),'RIFF');
  const login=await call('login',{username:'andi',password:'password-testing-123'});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('product',{name:'Tidak boleh'},cookie)).status,400);
  const payload={customerType:'normal',branch:0,items:[{id,qty:2,price:1}]};
  const first=await(await call('sale',payload,cookie,'test-idempotency-123')).json();const second=await(await call('sale',payload,cookie,'test-idempotency-123')).json();assert.equal(first.id,second.id);assert.equal(first.total,50000);assert.equal(first.branch,null);
  const state=await(await call('state',null,cookie)).json();assert.equal(state.db.products[0].stock,3);assert.equal(state.db.sales.length,1);
  const afterUpdate=await(await call('updates',null,ownerCookie)).json();assert.ok(afterUpdate.revision>beforeUpdate.revision);
  const ownerState=await(await call('state',null,ownerCookie)).json();assert.equal(ownerState.revision,afterUpdate.revision);assert.equal(ownerState.db.sales[0].id,first.id);assert.equal(ownerState.db.products[0].stock,3);
  const beforeQuick=await(await call('state',null,ownerCookie)).json();
  assert.equal((await call('quick-product',{name:'Quick stok',price:12000},cookie)).status,400);
  const quickA=await call('quick-product',{name:'Quick stok',price:12000},cookie,'quick-stock-retry-0001');const quickB=await call('quick-product',{name:'Quick stok',price:12000},cookie,'quick-stock-retry-0001');assert.equal(quickA.status,200);assert.equal((await quickA.json()).id,(await quickB.json()).id);
  assert.equal((await call('help',{question:'stok',page:'stock'})).status,401);
  const reply=await call('help',{question:'Kok tombol impor nggak ada?',role:'owner',page:'stock'},cookie);
  assert.equal(reply.status,200);
  const info=await reply.json();assert.match(info.answer,/Hanya Owner/);assert.doesNotMatch(info.answer,/Pilih Owner/);
  assert.equal(info.source.title,'Impor CSV stok');
  const afterQuick=await(await call('state',null,ownerCookie)).json();assert.equal(afterQuick.pendingCount,beforeQuick.pendingCount+1);assert.equal(afterQuick.db.reviewProducts.filter(p=>p.name==='Quick stok').length,1);assert.deepEqual(afterQuick.db.sales,beforeQuick.db.sales);assert.deepEqual(afterQuick.db.products,beforeQuick.db.products);
  const employeeAfterQuick=await(await call('state',null,cookie)).json();assert.equal(employeeAfterQuick.db.products.some(p=>p.name==='Quick stok'),false);
  await call('logout',{},cookie);assert.equal((await call('state',null,cookie)).status,401);
 }finally{const done=once(child,'exit');child.kill();await done;rmSync(dir,{recursive:true,force:true});}
});
