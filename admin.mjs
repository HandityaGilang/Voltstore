import {createInterface} from 'node:readline/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {openStore,passwordHash} from './store.mjs';
const db=openStore(fileURLToPath(new URL('data/voltstore.sqlite',import.meta.url)));
const rl=createInterface({input:process.stdin,output:process.stdout});
try{
 console.log('Buat/perbarui akun lokal. Password diketik terlihat: jalankan di komputer pribadi.');
 const username=(await rl.question('Username: ')).trim().toLowerCase(),name=(await rl.question('Nama: ')).trim(),role=(await rl.question('Peran (owner/employee): ')).trim(),branch=-1,password=await rl.question('Password (minimal 8 karakter): ');
 if(!/^[a-z0-9._-]{3,40}$/.test(username)||!name||!['owner','employee'].includes(role)||password.length<8)throw Error('Input tidak valid');
 db.sql.prepare('INSERT INTO users(id,username,name,hash,role,branch) VALUES(?,?,?,?,?,?) ON CONFLICT(username) DO UPDATE SET name=excluded.name,hash=excluded.hash,role=excluded.role,branch=excluded.branch').run(randomUUID(),username,name,passwordHash(password),role,branch);console.log('Akun tersimpan. Restart server jika mengubah akun yang sedang login.');
}finally{rl.close();db.sql.close();}
