import {randomUUID} from 'node:crypto';
import {passwordHash, cable} from './store.mjs';

export const branches=['Maju Elektrik Rejosari','Langgeng Sari','Gebang'];
export const dayKey=(now=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(now);
const timeLabel=now=>now.toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour12:false});
const requireThat=(condition,message)=>{if(!condition)throw Error(message);};
export function createEmployee(store,user,b){
 requireThat(user.role==='owner','Akses owner diperlukan');
 const username=String(b.username||'').trim().toLowerCase(),name=String(b.name||'').trim();
 requireThat(/^[a-z0-9._-]{3,40}$/.test(username),'Username 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda minus');
 requireThat(name.length>0&&name.length<=100,'Nama wajib, maksimal 100 karakter');
 requireThat(typeof b.password==='string'&&b.password.length>=8&&b.password.length<=128,'Password harus 8–128 karakter');

 const hash=passwordHash(b.password);
 return store.transaction(db=>{
  requireThat(!store.sql.prepare('SELECT id FROM users WHERE username=?').get(username),'Username sudah digunakan');
  const id=randomUUID();
  store.sql.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(id,username,name,hash,'employee',-1,dayKey());
  db.activities.unshift({action:'employee-created',detail:username,by:user.name,userId:user.id,branch:'-',time:new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})});
  return {id,username,name,role:'employee'};
 });
}
export function recordAttendance(db,user,b,now=new Date()){
 requireThat(user.role==='employee','Absensi hanya untuk akun pegawai');
 requireThat(['in','leave','out','overtime'].includes(b.type),'Jenis absensi tidak valid');
 const date=dayKey(now);db.attendance??=[];
 const current=db.attendance.find(x=>x.userId===user.id&&x.date===date);
 if(b.type==='overtime'){
  requireThat(current?.status==='Hadir'&&!current.out,'Lembur hanya setelah masuk dan sebelum keluar');
  if(current.overtime)return current;
  current.overtime=now.toISOString();current.overtimeTime=timeLabel(now);
 }else if(b.type==='out'){
  requireThat(current?.status==='Hadir','Absen masuk dahulu pada hari yang sama');
  if(current.out)return current;
  current.out=now.toISOString();current.outTime=timeLabel(now);
 }else{
  if(current){requireThat(current.status===(b.type==='in'?'Hadir':'Izin'),'Absensi hari ini sudah tercatat');return current;}
  requireThat(Number.isInteger(b.branch)&&branches[b.branch],'Pilih cabang kehadiran');
  const reason=String(b.reason||'').trim();
  requireThat(b.type!=='leave'||(reason.length>0&&reason.length<=500),'Alasan izin wajib, maksimal 500 karakter');
  db.attendance.unshift({id:randomUUID(),userId:user.id,employee:user.name,date,branch:b.branch,status:b.type==='in'?'Hadir':'Izin',reason:b.type==='leave'?reason:'',in:b.type==='in'?now.toISOString():null,inTime:b.type==='in'?timeLabel(now):null,out:null,outTime:null});
 }
 db.activities.unshift({action:'attendance-'+b.type,detail:date,by:user.name,userId:user.id,branch:String((current?.branch??b.branch)+1),time:now.toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})});
 return db.attendance.find(x=>x.userId===user.id&&x.date===date);
}
export function attendanceReport(store,date){
 requireThat(/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,'Tanggal tidak valid');
 const records=(store.read().attendance||[]).filter(x=>x.date===date);
 return store.sql.prepare("SELECT id,username,name,branch FROM users WHERE role='employee' AND created_date<=? ORDER BY name").all(date).map(u=>{
  const row=records.find(x=>x.userId===u.id);
  return row?{...row,username:u.username}:{userId:u.id,employee:u.name,username:u.username,date,branch:null,status:'Belum absen',inTime:null,outTime:null,reason:''};
 });
}
export function csv(rows){
 return '\ufeff'+rows.map(row=>row.map(value=>{let s=String(value??'');if(/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(',')).join('\r\n')+'\r\n';
}
export function stockCsv(db,rolls=false){
 if(rolls)return csv([['SKU','Nama barang','ID gulungan terbuka','Sisa meter'],...db.products.filter(cable).flatMap(p=>p.openedRolls.map(r=>[p.sku,p.name,r.id,r.remaining]))]);
 return csv([['SKU','Nama barang','Supplier','Kategori','Satuan','Stok total','Harga jual (Rp)','Batas minimum','Status','Roll utuh','Panjang per roll (m)','Roll terbuka','Sisa meter terbuka','Merek','Pakai SKU','Kelengkapan','Kategori tambahan'],...db.products.map(p=>[p.sku,p.name,p.supplier||'',p.cat,p.unit,p.stock,p.price,p.min,p.stock<=p.min?'Stok rendah':'Aman',cable(p)?p.sealedRolls:'',cable(p)?p.rollLength:'',cable(p)?p.openedRolls.length:'',cable(p)?p.openedRolls.reduce((sum,r)=>sum+r.remaining,0):'',p.brand||'',p.noSku?'Tidak':'Ya',p.incomplete?'Belum dilengkapi':'Lengkap',JSON.stringify((p.categories||[p.cat]).filter(c=>c!==p.cat))])]);
}
