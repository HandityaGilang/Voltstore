import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve, dirname} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const port=Number(process.env.PORT||8787);
const url=`http://127.0.0.1:${port}`;
let child, timer, checking=false, state='', stopping=false, failures=0;
function status(next,text){if(state===next)return;state=next;console.log(`\n[${new Date().toLocaleTimeString('id-ID')}] ${text}\n`);}
async function healthy(){try{const r=await fetch(url+'/health',{signal:AbortSignal.timeout(2500)});return r.ok&&(await r.json()).ok===true;}catch{return false;}}
async function check(){if(checking||stopping)return;checking=true;const ok=await healthy();checking=false;if(stopping)return;if(ok){failures=0;status('ready',`SERVER SUDAH MENYALA\nBuka: ${url}\nBiarkan jendela ini terbuka. Tekan Ctrl+C untuk mematikan.\nStatus ini memeriksa aplikasi lokal, bukan koneksi Cloudflare/internet.`);}else if(++failures>=3){status('down','SERVER TIDAK MERESPONS\nAplikasi lokal belum dapat diakses. Periksa pesan kesalahan di jendela ini.');}}
if(await healthy()){
 status('existing','SERVER SUDAH MENYALA DI JENDELA/PROSES LAIN\nTidak menjalankan server kedua. Kelola server dari jendela asalnya.');
}else{
 status('starting','SEDANG MENYALAKAN SERVER MJE...');
 child=process.platform==='win32'?spawn(process.env.ComSpec||'cmd.exe',['/d','/s','/c','npm.cmd start'],{cwd:root,stdio:'inherit'}):spawn('npm',['start'],{cwd:root,stdio:'inherit'});
 child.on('error',e=>{stopping=true;clearInterval(timer);status('error','SERVER GAGAL DINYALAKAN: '+e.message);process.exitCode=1;});
 child.on('exit',(code)=>{stopping=true;clearInterval(timer);status('stopped',`SERVER BERHENTI${code?' / GAGAL (kode '+code+')':''}\nAplikasi dari proses ini tidak lagi melayani pengguna. Periksa pesan di atas jika berhenti sendiri.`);process.exitCode=code||0;});
 timer=setInterval(check,3000);
 process.on('SIGINT',()=>{
  if(stopping)return;stopping=true;clearInterval(timer);status('stopping','SEDANG MEMATIKAN SERVER...');
  if(process.platform==='win32'&&child.pid)spawn('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
  else child.kill('SIGTERM');
 });
}
