import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {openStore,verify,passwordHash,mutate} from './store.mjs';
import {dayKey,recordAttendance,createEmployee,attendanceReport,stockCsv,csv} from './operations.mjs';

function fixture(){const dir=mkdtempSync(join(tmpdir(),'voltstore-ops-')),file=join(dir,'db.sqlite'),store=openStore(file);return {store,file,close(){store.sql.close();rmSync(dir,{recursive:true,force:true});}};}
const owner={id:'o',name:'Pemilik',role:'owner',branch:0};
const input={username:'andi',name:'Andi',password:'uji-1234'};
test('Database kosong, akun hanya owner, hash tidak bocor, username unik',()=>{
 const f=fixture();try{
  assert.deepEqual({...f.store.read(),inventorySnapshots:[]},{products:[],sales:[],activities:[],inventorySnapshots:[]});
  assert.throws(()=>createEmployee(f.store,{role:'employee'},input),/owner/);
  assert.throws(()=>createEmployee(f.store,owner,{...input,password:'1234567'}),/8/);
  const employee=createEmployee(f.store,owner,{...input,role:'owner'});
  assert.equal(employee.role,'employee');assert.equal(employee.branch,undefined);assert.equal(employee.hash,undefined);assert.equal(employee.password,undefined);
  assert(verify(input.password,f.store.sql.prepare('SELECT hash FROM users WHERE id=?').get(employee.id).hash));
  assert.throws(()=>createEmployee(f.store,owner,{...input,username:'ANDI'}),/sudah/);
 }finally{f.close();}
});
test('Absensi atomik: WIB, masuk/izin eksklusif, keluar sesudah masuk, retry aman',()=>{
 const f=fixture();try{
  const e=createEmployee(f.store,owner,input),at=new Date('2026-11-27T02:00:00Z');
  const record=b=>f.store.transaction(db=>recordAttendance(db,e,b,at));
  assert.throws(()=>record({type:'out'}),/masuk/);
  assert.throws(()=>record({type:'leave',branch:0,reason:''}),/Alasan/);
  assert.throws(()=>record({type:'in',branch:9}),/cabang/);
  const first=record({type:'in',branch:2,date:'2000-01-01',userId:'another'});
  assert.equal(first.date,'2026-11-27');assert.equal(first.userId,e.id);assert.equal(first.branch,2);
  assert.equal(record({type:'in',branch:2}).id,first.id);
  assert.throws(()=>record({type:'leave',branch:0,reason:'Sakit'}),/sudah/);
  assert.equal(record({type:'overtime'}).overtime,at.toISOString());record({type:'overtime'});
  assert.equal(record({type:'out'}).out,at.toISOString());record({type:'out'});assert.throws(()=>record({type:'overtime'}),/sebelum keluar/);
  assert.equal(f.store.read().attendance.length,1);assert.equal(f.store.read().activities.filter(a=>a.action.startsWith('attendance-')).length,3);
  const next=new Date('2026-11-27T17:00:00Z');assert.equal(dayKey(next),'2026-11-28');
  f.store.transaction(db=>recordAttendance(db,e,{type:'leave',branch:1,reason:'Sakit'},next));
  assert.throws(()=>f.store.transaction(db=>recordAttendance(db,e,{type:'out'},next)),/masuk/);
  assert.throws(()=>f.store.transaction(db=>recordAttendance(db,owner,{type:'in',branch:0},at)),/pegawai/);
 }finally{f.close();}
});
test('Laporan harian memasukkan belum absen, ekspor rapi dan netralisasi formula',()=>{
 const f=fixture();try{
  const e=createEmployee(f.store,owner,input);createEmployee(f.store,owner,{...input,username:'budi',name:'Budi'});
  f.store.transaction(db=>recordAttendance(db,e,{type:'in',branch:1}));
  const rows=attendanceReport(f.store,dayKey());assert.equal(rows.length,2);assert.equal(rows.find(r=>r.username==='budi').status,'Belum absen');
  assert.throws(()=>attendanceReport(f.store,'2026-02-30'),/Tanggal/);
  f.store.transaction(db=>mutate(db,owner,'product',{name:'=HYPERLINK("x")',sku:'KBL',cat:'Kabel',unit:'meter',price:5000,stock:2,min:10,rollLength:100}));
  const p=f.store.read().products[0];f.store.transaction(db=>mutate(db,e,'open-roll',{id:p.id}));
  const output=stockCsv(f.store.read());assert(output.startsWith('\ufeff'));assert(output.includes("'=HYPERLINK"));assert(output.includes('\r\n'));assert(stockCsv(f.store.read(),true).includes('100'));
  assert(csv([['a,b','baris\nbaru','"quote"','+cmd']]).includes('"a,b"'));assert(csv([['+cmd']]).includes("'+cmd"));
 }finally{f.close();}
});
test('HTTP akun, hak akses, absensi, CSV, stok bersama dan backup saat server hidup',async()=>{
 const f=fixture();f.store.sql.prepare('INSERT INTO users(id,username,name,hash,role,branch) VALUES(?,?,?,?,?,?)').run(owner.id,'owner',owner.name,passwordHash(input.password),'owner',0);
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,DB_PATH:f.file,PORT:'18790'},stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',code=>reject(Error('Server exited '+code)));});
  const call=(path,body,cookie)=>fetch('http://127.0.0.1:18790'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});
  const login=async username=>(await call('/api/login',{username,password:input.password})).headers.get('set-cookie').split(';')[0];
  const manifestResponse=await call('/manifest.webmanifest');assert.equal(manifestResponse.status,200);const manifest=await manifestResponse.json();assert.equal(manifest.display,'standalone');
  for(const icon of manifest.icons){const response=await call(icon.src);assert.equal(response.headers.get('content-type'),'image/png');const bytes=Buffer.from(await response.arrayBuffer());const size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);}
  const worker=await call('/sw.js');assert.equal(worker.status,200);assert.equal(worker.headers.get('service-worker-allowed'),'/');assert((await (await call('/offline.html')).text()).includes('tidak disimpan secara offline'));
  assert.equal((await call('/api/stock.csv')).status,401);
  const oc=await login('owner');assert.equal((await call('/api/employees',input,oc)).status,201);
  const ec=await login('andi');assert.equal((await call('/api/employees',null,ec)).status,403);assert.equal((await call('/api/employees',{...input,username:'rogue'},ec)).status,403);
  assert.equal((await call('/api/attendance-report',null,ec)).status,403);assert.equal((await call('/api/attendance.csv',null,ec)).status,403);
  assert.equal((await call('/api/attendance',{type:'out'},ec)).status,400);
  const [one,two]=await Promise.all([call('/api/attendance',{type:'in',branch:2},ec),call('/api/attendance',{type:'in',branch:2},ec)]);
  assert.equal((await one.json()).id,(await two.json()).id);
  assert.equal((await call('/api/attendance',{type:'out'},ec)).status,200);
  const report=await (await call('/api/attendance-report?date='+dayKey(),null,oc)).json();assert.equal(report[0].status,'Hadir');assert(report[0].outTime);
  assert.equal((await call('/api/product',{name:'Lampu',sku:'LED',cat:'Lampu',unit:'pcs',price:25000,stock:8,min:2,supplierPrice:17000,brand:'Contoh'},oc)).status,200);
  const state=await (await call('/api/state',null,oc)).json();assert.equal(state.db.products.length,1);assert.equal(state.db.products[0].supplierPrice,17000);const employeeState=await(await call('/api/state',null,ec)).json();assert.equal(employeeState.db.products[0].supplierPrice,undefined);assert.equal(employeeState.db.products[0].brand,'Contoh');
  assert.equal((await call('/api/stock.csv',null,ec)).status,403);assert.equal((await call('/api/rolls.csv',null,ec)).status,403);assert.equal((await call('/api/rolls.csv',null,oc)).status,200);const stock=await call('/api/stock.csv',null,oc);assert.equal(stock.status,200);assert((await stock.text()).includes('Lampu'));
  assert.equal((await call('/health')).status,200);
  const backup=spawn(process.execPath,['backup.mjs'],{env:{...process.env,DB_PATH:f.file,BACKUP_DIR:join(f.file,'..','copies')},stdio:'pipe'});const [code]=await once(backup,'exit');assert.equal(code,0);
 }finally{const ended=once(child,'exit');child.kill();await ended;f.close();}
});
