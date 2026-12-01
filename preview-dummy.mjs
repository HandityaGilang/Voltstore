process.env.VOLTSTORE_DEMO='1';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {returnSale} from './returns.mjs';
import {manage} from './management.mjs';
import {openStore,passwordHash,mutate,nextDocumentId} from './store.mjs';
process.env.DB_PATH=join(mkdtempSync(join(tmpdir(),'voltstore-preview-')),'preview.sqlite');
process.env.PORT=process.env.PORT||'8789';
const store=openStore(process.env.DB_PATH);
for(const role of ['owner','employee'])store.sql.prepare('INSERT INTO users(id,username,name,hash,role,branch) VALUES(?,?,?,?,?,?)').run(role,role==='owner'?'owner':'pegawai',role==='owner'?'Owner Preview':'Pegawai Preview',passwordHash('PreviewVolt2026!'),role,0);
const branches=['Maju Elektrik Rejosari','Langgeng Sari','Gebang'];
for(let i=1;i<=3;i++)store.sql.prepare('INSERT INTO users(id,username,name,hash,role,branch) VALUES(?,?,?,?,?,?)').run('demo-'+i,'demo'+i,['Andi Pratama','Budi Santoso','Siti Rahma'][i-1],passwordHash('PreviewVolt2026!'),'employee',i-1);
store.transaction(db=>{
 db.products=[{id:1,sku:'KBL-001',name:'Kabel NYM 2 x 1.5',cat:'Kabel',unit:'meter',price:6500,stock:493,min:100,rollLength:100,sealedRolls:4,openedRolls:[{id:'ROLL-A',remaining:65},{id:'ROLL-B',remaining:28}],sold:75},{id:2,sku:'LMP-001',name:'Lampu LED Philips 12W',cat:'Lampu',unit:'pcs',price:32000,stock:24,min:10,sold:30},{id:3,sku:'AKS-001',name:'Stop Kontak Broco',cat:'Aksesori',unit:'pcs',price:18000,stock:8,min:10,sold:20},{id:4,sku:'PRT-001',name:'MCB Schneider 6A',cat:'Proteksi',unit:'pcs',price:55000,stock:4,min:5,sold:12}];
 db.products.forEach((p,i)=>p.supplier=['PT Kabel Nusantara (contoh)','CV Sinar Terang (contoh)','CV Sumber Listrik (contoh)','CV Sumber Listrik (contoh)'][i]);
 // Harga, supplier, dan stok berikut hanya untuk simulasi tampilan.
 const catalog=[
  ['Kabel','KBL','PT Kabel Nusantara (contoh)',[
   ['Kabel NYA 1 x 1.5',2500],['Kabel NYA 1 x 2.5',4000],['Kabel NYM 2 x 2.5',10000],['Kabel NYM 3 x 1.5',9500],['Kabel NYM 3 x 2.5',14500],['Kabel NYY 2 x 2.5',16000],['Kabel NYY 3 x 4',32000],['Kabel NYMHY 2 x 0.75',4500],['Kabel Speaker 2 x 0.5',3000]]],
  ['Lampu','LMP','CV Sinar Terang (contoh)',[
   ['Lampu LED 5W Warm White',15000],['Lampu LED 7W Cool White',20000],['Lampu LED 9W Daylight',26000],['Lampu LED 15W',42000],['Lampu LED 18W',54000],['Lampu Downlight 6W',35000],['Lampu Downlight 12W',65000],['Lampu Sorot LED 30W',125000],['Lampu Emergency 9W',75000]]],
  ['Aksesori','AKS','CV Sumber Listrik (contoh)',[
   ['Saklar Tunggal',12000],['Saklar Ganda',18000],['Stop Kontak Tanam',22000],['Stop Kontak 3 Lubang',35000],['Steker Listrik Bulat',7000],['Steker T Arde',15000],['Fitting Lampu E27',6000],['Fitting Gantung E27',8000],['Terminal Kabel 12 Pin',12000]]],
  ['Proteksi','PRT','PT Aman Daya (contoh)',[
   ['MCB 1P 2A',48000],['MCB 1P 4A',50000],['MCB 1P 10A',57000],['MCB 1P 16A',60000],['MCB 1P 20A',62000],['RCCB 2P 25A 30mA',350000],['Sekring Tabung 10A',5000]]],
  ['Instalasi','INS','CV Mitra Instalasi (contoh)',[
   ['Pipa Conduit 20 mm',12000,'batang'],['Pipa Conduit 25 mm',18000,'batang'],['Knee Conduit 20 mm',2500],['Sok Conduit 20 mm',1500],['T-Dus 3 Cabang',5000],['Inbow Dus Bulat',3500],['Klem Pipa 20 mm',1000],['Box MCB 4 Grup',45000]]],
  ['Lainnya','OTH','CV Perkakas Jaya (contoh)',[
   ['Isolasi Listrik Hitam',7000,'roll'],['Cable Tie 20 cm',18000,'set'],['Tespen',12000],['Tang Kombinasi 8 Inci',65000]]]
 ];
 for(const [cat,prefix,supplier,items] of catalog){let seq=db.products.filter(p=>p.cat===cat).length;
  for(const [name,price,unit='pcs'] of items){const id=db.products.length+1,isCable=cat==='Kabel';
   const p={id,sku:prefix+'-'+String(++seq).padStart(3,'0'),name,cat,unit:isCable?'meter':unit,price,supplier,stock:id%11===0?0:id%7===0?3:15+(id*7)%86,min:isCable?100:10,sold:0};
   if(isCable){p.rollLength=100;p.sealedRolls=id%3;p.openedRolls=[{id:'DEMO-ROLL-'+id,remaining:20+id}];p.stock=p.sealedRolls*100+20+id;}
   db.products.push(p);
  }
 }
 db.sales=[];db.attendance=[];db.activities=[];
 for(let day=6;day>=0;day--){const d=new Date();d.setDate(d.getDate()-day);const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(d);
 for(let i=0;i<3;i++){const p=db.products[1+(day+i)%3],qty=1+(day+i)%5;db.sales.unshift({id:nextDocumentId(db,'VS'),date,time:(9+i)+':30:00',branch:null,employeeId:'demo-'+(i+1),employee:['Andi Pratama','Budi Santoso','Siti Rahma'][i],customerType:'Pelanggan Biasa',customer:'Pelanggan contoh',payment:'Tunai',items:[{productId:p.id,name:p.name,qty,unit:p.unit,price:p.price}],total:qty*p.price});
 const leave=day===0&&i===2;const entered=new Date(date+'T08:00:00+07:00');db.attendance.push({id:'ABS-'+day+'-'+i,userId:'demo-'+(i+1),employee:['Andi Pratama','Budi Santoso','Siti Rahma'][i],date,branch:i,status:leave?'Izin':'Hadir',reason:leave?'Keperluan keluarga (contoh)':'',in:leave?null:entered.toISOString(),inTime:leave?null:'08:00:00',out:!leave&&day>0?new Date(date+'T17:00:00+07:00').toISOString():null,outTime:!leave&&day>0?'17:00:00':null});}}
 const owner={id:'owner',name:'Owner Preview',role:'owner'};
 for(const [id,qty,type,amount] of [[2,2,null,0],[3,2,'credit',30000],[4,1,'goods',0]]){
  const sale=mutate(db,owner,'sale',{customerType:'normal',customer:'Pelanggan retur contoh',items:[{id,qty}]});
  returnSale(db,owner,{saleId:sale.id,type:'refund',reason:'Contoh barang rusak dari pelanggan',items:[{index:0,qty,condition:'damaged'}]});
  if(type)manage(db,owner,'supplier-settle',{id:db.damaged.at(-1).id,type,amount});
 }
 if(process.env.VOLTSTORE_UI==='simple'){
  const brands=['Philips','Broco','Schneider','Supreme','Panasonic'];
  db.products.forEach((p,i)=>{p.brand=brands[i%brands.length];p.supplierPrice=Math.round(p.price*.65);});
  db.sales.forEach((s,i)=>{s.customer=['Pak Budi','Bu Rina','Pelanggan umum','Toko Sinar Jaya'][i%4];s.payment=['Cash','Transfer','QRIS'][i%3];});
  for(const [name,price] of [['Adaptor lampu E27',18000],['Soket outdoor 16A',45000]])mutate(db,{id:'demo-1',name:'Andi Pratama',role:'employee'},'sale',{customerType:'normal',customer:'Pak Dedi',items:[{quick:true,name,price,qty:1}]});
  const credit=db.damaged.find(r=>r.settlement?.type==='credit');if(credit)manage(db,owner,'supplier-credit-use',{id:credit.id,requestId:'dummy-credit-use-0001',reference:'SUP-CONTOH-001',amount:10000});
  db.inventorySnapshots=[];for(let ago=6;ago>=0;ago--){const d=new Date();d.setUTCDate(d.getUTCDate()-ago);db.inventorySnapshots.push({date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(d),products:50,low:4+(ago%3)});}
 }
 db.activities.unshift({action:'Demo dimuat',detail:'Seluruh produk, penjualan, dan absensi ini adalah data palsu.',by:'Sistem preview',branch:'-',time:new Date().toLocaleString('id-ID')});
});
store.sql.close();
await import('./server.mjs');
