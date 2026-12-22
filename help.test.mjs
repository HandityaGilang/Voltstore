import test from 'node:test';
import assert from 'node:assert/strict';
import {answer} from './help.mjs';
const ask=(question,role='employee')=>answer({question,page:'sale',role},'');
test('Pegawai tidak mendapat instruksi impor sebagai pegawai',async()=>{
 const x=await ask('Kenapa tombol Import CSV tidak muncul?');
 assert.match(x.answer,/Hanya Owner/);assert.equal(x.source.title,'Impor CSV stok');assert.ok(x.answer.includes(x.source.quote));
 assert.match((await ask('Impor CSV','owner')).answer,/Import stok CSV/);
});
test('Pertanyaan mengalahkan halaman dan kata nota dalam retur',async()=>{
 assert.match((await ask('Cara mencetak nota?')).answer,/Pilih nota.*Cetak \/ Simpan PDF/);
 assert.match((await ask('Cara retur dari nota?')).answer,/Retur barang[\s\S]*Simpan retur/);
 assert.equal((await ask('Berapa suhu hari ini?')).answer,'Saya belum menemukan panduan untuk pertanyaan itu.');
 assert.match((await ask('Cara pakai halaman ini?')).answer,/Keranjang/);
});
test('Gemini hanya menerima pertanyaan dan langkah. Sumber lokal dan fallback saat gagal',async()=>{
 const q={question:'Cetak nota',role:'employee',page:'sale',customer:'private',sales:[123]};
 let payload;
 const x=await answer(q,'test',async(url,opts)=>{payload=JSON.parse(JSON.parse(opts.body).contents[0].parts[0].text);return Response.json({candidates:[{content:{parts:[{text:'Klik Cetak / PDF.'}]}}]});});
 assert.deepEqual(Object.keys(payload),['question','steps']);assert.equal(x.mode,'ai');assert.equal(x.source.quote,payload.steps[0]);
 for(const req of [async()=>{throw Error()},async()=>new Response('',{status:429})])assert.deepEqual(await answer(q,'test',req),await answer(q,''));
});

test('Bahasa santai, percakapan dan konteks halaman',async()=>{
 const history=[];
 const send=async question=>{
  const result=await answer({question,page:'home',role:'employee',history},'');
  history.push({role:'user',text:question},{role:'assistant',text:result.answer,topic:result.source?.title});
  return result.answer;
 };
 assert.match(await send('Ini gimana ya buat melakukan penjualan?'),/Jual → \+ Tambah barang/);
 assert.match(await send('terus pilih yang mana?'),/Cash untuk tunai/);
 assert.match(await send('Yang transfer gimana?'),/pilih Transfer/);
 assert.match(await send('Kok tombol impor nggak ada?'),/Hanya Owner/);
 history.length=0;
 assert.match(await send('Yang ini gimana?'),/Mau dibantu/);
 assert.match(await send('cara masukin barang yang dibeli gimana'),/Keranjang/);
 assert.match(await send('masukin belanjaan'),/Keranjang/);
 assert.match(await send('bayar lewat transfer'),/pilih Transfer/);
 assert.equal((await answer({question:'yang ini gimana?',page:'stock',role:'owner'},'')).source.title,'Menyesuaikan stok dan supplier');
});
test('Sapaan, kesulitan umum, pintasan dan prioritas tujuan',async()=>{
 for(const question of ['hai saya ga ngerti','Halo 👋','aku masih bingung nih','ini pertama kali saya pake','nggak mudeng sama sekali','tolong dong kak','belum paham','harus mulai dari mana?']){
  const reply=await ask(question);
  assert.equal(reply.mode,'welcome',question);
  assert.equal(reply.choices.length,5);
 }
 const reply=await ask('hai');
 for(const [i,label] of reply.choices.entries())assert.match((await ask(label)).source.title,[/Penjualan/,/stok/,/nota/,/pembayaran/,/Retur/][i]);
 assert.match((await ask('Hai kak bingung cara cetak nota')).answer,/Cetak/);
 assert.equal((await ask('Kapan kereta berikutnya?')).mode,'missing');
});
