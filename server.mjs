import {renderAppHtml} from './preview-ui.mjs';
import {manage,importStock} from './management.mjs';
import {returnSale} from './returns.mjs';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {openStore,verify,mutate} from './store.mjs';
import {createEmployee,recordAttendance,attendanceReport,dayKey,stockCsv,csv,branches} from './operations.mjs';
import {help} from './help.mjs';
const root=fileURLToPath(new URL('.',import.meta.url));
if(!process.env.GEMINI_API_KEY){
 try{const config=process.getBuiltinModule('node:util').parseEnv(readFileSync(root+'.env','utf8'));
 for(const key of ['GEMINI_API_KEY','GEMINI_MODEL'])if(config[key]&&!process.env[key])process.env[key]=config[key];
 }catch(e){if(e.code!=='ENOENT')console.warn('Konfigurasi bantuan tidak terbaca.');}
}
const store=openStore(process.env.DB_PATH||root+'data/voltstore.sqlite');
const sessions=new Map(),attempts=new Map();
const demoMode=process.env.VOLTSTORE_DEMO==='1';
const mobilePreview=demoMode&&process.env.VOLTSTORE_MOBILE_PREVIEW==='1'&&process.env.VOLTSTORE_UI==='simple';
const port=Number(process.env.PORT||8787);
const tokenHash=t=>createHash('sha256').update(t).digest('hex');
function send(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));}
async function body(req){let text='';for await(const chunk of req){text+=chunk;if(text.length>100000)throw Error('Permintaan terlalu besar');}return JSON.parse(text||'{}');}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options',mobilePreview?'SAMEORIGIN':'DENY');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'".replace("frame-ancestors 'none'",mobilePreview?"frame-ancestors 'self'":"frame-ancestors 'none'"));
 try{
  const url=new URL(req.url,'http://localhost'),path=url.pathname;
  if(mobilePreview&&path==='/mobile-preview.html'&&req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(readFileSync(root+'public/mobile-preview.html'));}
  if(req.method==='GET'&&/^\/assets\/icons\/[a-z-]+\.svg$/.test(path)){try{const svg=readFileSync(root+'public'+path);res.writeHead(200,{'Content-Type':'image/svg+xml'});return res.end(svg);}catch{return send(res,404,{error:'Aset tidak ditemukan'});}}
  if(demoMode&&path==='/demo-login.js'&&req.method==='GET'){res.setHeader('Content-Type','text/javascript; charset=utf-8');return res.end(readFileSync(root+'public/demo-login.js'));}
  if(req.method==='GET'&&/^\/assets\/products\/(cable|lamp|accessory|protection|installation|other|show-images|hide-images)-v1\.png$/.test(path)){try{const image=readFileSync(root+'public'+path);res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'});return res.end(image);}catch{return send(res,404,{error:'Aset tidak ditemukan'});}}
  const pwaFiles={'/chat.js':'text/javascript; charset=utf-8','/guides.js':'text/javascript; charset=utf-8','/chat.css':'text/css; charset=utf-8','/theme.js':'text/javascript; charset=utf-8','/theme.css':'text/css; charset=utf-8','/assets/brand/mje-logo-v2.png':'image/png','/assets/pwa/mje-v2-192.png':'image/png','/assets/pwa/mje-v2-512.png':'image/png','/presence.js':'text/javascript; charset=utf-8','/simple.js':'text/javascript; charset=utf-8','/simple.css':'text/css; charset=utf-8','/sync.js':'text/javascript; charset=utf-8','/sounds.js':'text/javascript; charset=utf-8','/activity.js':'text/javascript; charset=utf-8','/assets/sounds/volt-notification-marimba.wav':'audio/wav','/metrics.js':'text/javascript; charset=utf-8','/manifest.webmanifest':'application/manifest+json; charset=utf-8','/sw.js':'text/javascript; charset=utf-8','/pwa.js':'text/javascript; charset=utf-8','/catalog.js':'text/javascript; charset=utf-8','/offline.html':'text/html; charset=utf-8','/assets/pwa/icon-192.png':'image/png','/assets/pwa/icon-512.png':'image/png'};
  if(req.method==='GET'&&Object.hasOwn(pwaFiles,path)){res.setHeader('Content-Type',pwaFiles[path]);if(path==='/sw.js')res.setHeader('Service-Worker-Allowed','/');return res.end(readFileSync(root+'public'+path));}
  if(path==='/health'&&req.method==='GET'){store.sql.prepare('SELECT 1').get();return send(res,200,{ok:true});}
  if(req.method==='GET'&&(path==='/'||path==='/client.js'||path==='/live.css')){res.setHeader('Content-Type',path==='/'?'text/html; charset=utf-8':path==='/live.css'?'text/css; charset=utf-8':'text/javascript; charset=utf-8');const file=readFileSync(root+'public/'+(path==='/'?'index.html':path.slice(1)));res.end(path==='/'?renderAppHtml(file.toString('utf8'),demoMode?process.env.VOLTSTORE_UI:'simple',demoMode):file);return;}
  if(!path.startsWith('/api/'))return send(res,404,{error:'Tidak ditemukan'});
  // Browsers must make same-origin requests; native clients use the same web origin.
  if(req.headers.origin){const origin=new URL(req.headers.origin);if(origin.host!==req.headers.host)return send(res,403,{error:'Origin ditolak'});}
  if(path==='/api/login'&&req.method==='POST'){
   const b=await body(req),key=String(b.username||'').toLowerCase(),now=Date.now(),a=attempts.get(key)||{n:0,until:now+600000};if(a.until<now){a.n=0;a.until=now+600000;}if(a.n>=8)return send(res,429,{error:'Terlalu banyak percobaan. Tunggu 10 menit.'});a.n++;attempts.set(key,a);
   const u=store.sql.prepare('SELECT * FROM users WHERE username=?').get(key);if(!u||typeof b.password!=='string'||!verify(b.password,u.hash))return send(res,401,{error:'Username atau password salah'});
   attempts.delete(key);const token=randomBytes(32).toString('hex');sessions.set(tokenHash(token),{id:u.id,expires:now+8*3600000});const secure=req.headers['x-forwarded-proto']==='https';res.setHeader('Set-Cookie',`session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure?'; Secure':''}`);return send(res,200,{ok:true});
  }
  const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('session='))?.slice(8)||'';
  const session=sessions.get(tokenHash(token)),u=session&&session.expires>Date.now()?store.sql.prepare('SELECT id,username,name,role FROM users WHERE id=?').get(session.id):null;
  if(!u)return send(res,401,{error:'Silakan login'});
  if(path==='/api/help'){
   if(!session.helpLimit||Date.now()>=session.helpLimit.until)session.helpLimit={until:Date.now()+60000,count:0};
   if(++session.helpLimit.count>15)return send(res,429,{error:'Tunggu sebentar sebelum bertanya lagi.'});
   return await help(req,res,u.role);
  }
  if(path==='/api/logout'&&req.method==='POST'){sessions.delete(tokenHash(token));res.setHeader('Set-Cookie','session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(res,200,{ok:true});}
  if(path==='/api/updates'&&req.method==='GET')return send(res,200,{revision:store.revision,serverTime:new Date().toISOString(),today:dayKey(),pendingCount:u.role==='owner'?store.read().products.filter(p=>p.temporary&&p.reviewStatus==='pending'&&!p.notificationDoneAt&&!p.notificationDeletedAt).length:0});
  if(path==='/api/state'&&req.method==='GET'){const db=store.read();db.attendance??=[];if(u.role!=='owner'){db.attendance=db.attendance.filter(a=>a.userId===u.id);}else db.reviewProducts=db.products.filter(p=>p.temporary);db.products=db.products.filter(p=>!p.temporary&&!p.archived);if(u.role!=='owner')db.products.forEach(p=>delete p.supplierPrice);return send(res,200,{user:u,db,today:dayKey(),revision:store.revision,serverTime:new Date().toISOString(),pendingCount:u.role==='owner'?db.reviewProducts.filter(p=>p.reviewStatus==='pending'&&!p.notificationDoneAt&&!p.notificationDeletedAt).length:0});}
  if(path==='/api/employees'&&req.method==='GET'){if(u.role!=='owner')return send(res,403,{error:'Akses owner diperlukan'});return send(res,200,store.sql.prepare("SELECT id,username,name FROM users WHERE role='employee' ORDER BY name").all());}
  if(path==='/api/attendance-report'&&req.method==='GET'){if(u.role!=='owner')return send(res,403,{error:'Akses owner diperlukan'});return send(res,200,attendanceReport(store,url.searchParams.get('date')||dayKey()));}
  if(['/api/stock.csv','/api/rolls.csv','/api/attendance.csv'].includes(path)&&req.method==='GET'){
   if(u.role!=='owner')return send(res,403,{error:'Download CSV hanya untuk owner'});
   let content,filename;
   if(path==='/api/attendance.csv'){
    if(u.role!=='owner')return send(res,403,{error:'Akses owner diperlukan'});
    const date=url.searchParams.get('date')||dayKey(),rows=attendanceReport(store,date);
    content=csv([['Tanggal','Pegawai','Username','Cabang kehadiran','Status','Masuk (WIB)','Keluar (WIB)','Mulai lembur (WIB)','Alasan izin'],...rows.map(r=>[r.date,r.employee,r.username,branches[r.branch]||'',r.status,r.inTime,r.outTime,r.overtimeTime,r.reason])]);filename='absensi-'+date+'.csv';
   }else{content=stockCsv({...store.read(),products:store.read().products.filter(p=>!p.temporary&&!p.archived)},path==='/api/rolls.csv');filename=path==='/api/rolls.csv'?'gulungan-terbuka.csv':'stok-gabungan.csv';}
   res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="${filename}"`});return res.end(content);
  }
  if(req.method==='POST'){
   const action=path.slice(5),b=await body(req);let result;
   if(['notification','category','brand','supplier-settle','supplier-credit-use','sale-archive','product-delete','category-delete','product-review'].includes(action))return send(res,200,store.transaction(db=>manage(db,u,action,b)));
   if(action==='stock-import')return send(res,200,store.transaction(db=>importStock(db,u,b)));
   if(action==='employees'){if(u.role!=='owner')return send(res,403,{error:'Akses owner diperlukan'});return send(res,201,createEmployee(store,u,b));}
   if(action==='attendance')return send(res,200,store.transaction(db=>recordAttendance(db,u,b)));
   if(action==='sale'||action==='return'||action==='quick-product'){const key=req.headers['idempotency-key'];if(typeof key!=='string'||!/^[a-zA-Z0-9-]{16,80}$/.test(key))throw Error('ID transaksi wajib');
    result=store.transaction(db=>{const old=store.sql.prepare('SELECT * FROM requests WHERE id=?').get(key);if(old){if(old.user_id!==u.id)throw Error('ID transaksi tidak valid');return JSON.parse(old.result);}const sale=action==='return'?returnSale(db,u,b):mutate(db,u,action,b);store.sql.prepare('INSERT INTO requests VALUES(?,?,?)').run(key,u.id,JSON.stringify(sale));return sale;});
   }else result=store.transaction(db=>mutate(db,u,action,b));return send(res,200,result);
  }
  send(res,404,{error:'Tidak ditemukan'});
 }catch(e){console.error(e.message);send(res,400,{error:e.message});}
});
server.requestTimeout=15000;server.listen(port,'127.0.0.1',()=>console.log(`VoltStore: http://127.0.0.1:${port}`));
setInterval(()=>{const now=Date.now();for(const[k,v]of sessions)if(v.expires<now)sessions.delete(k);for(const[k,v]of attempts)if(v.until<now)attempts.delete(k);},60000).unref();
