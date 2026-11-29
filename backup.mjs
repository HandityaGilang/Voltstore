import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(fileURLToPath(import.meta.url));
const source=resolve(process.env.DB_PATH||join(root,'data','voltstore.sqlite'));
const folder=resolve(process.env.BACKUP_DIR||join(root,'backups'));
if(!existsSync(source))throw Error('Database belum ada. Jalankan setup terlebih dahulu.');
mkdirSync(folder,{recursive:true});
const target=join(folder,'voltstore-'+new Date().toISOString().replaceAll(':','-')+'.sqlite');
const db=new DatabaseSync(source,{readOnly:true});
try{
 await backup(db,target);
 const copy=new DatabaseSync(target,{readOnly:true});
 try{const result=copy.prepare('PRAGMA integrity_check').get();if(Object.values(result)[0]!=='ok')throw Error('Backup gagal pemeriksaan integritas');}finally{copy.close();}
 console.log('Backup terverifikasi: '+target);
}finally{db.close();}
