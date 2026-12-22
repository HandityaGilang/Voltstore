import {findGuide,missing,clarify,welcome} from './guides.js';
const examples={
 attendance:['Cara absen masuk?','Bagaimana kalau izin?'],
 forecast:['Cara cek produk terlaris?'],
 home:['Gimana cara melakukan penjualan?','Cara mencetak nota?'],
 sale:['Cara masukin belanjaan?','Yang transfer gimana?'],
 receipts:['Cara mencetak nota?','Cara mencatat retur?'],
 stock:['Kenapa tombol Import CSV tidak muncul?','Cara ganti supplier?'],
 returns:['Cara mencatat retur?','Cara tindak lanjut supplier?']
};
const $=id=>document.getElementById(id);
const dialog=$('askPanel'),feed=$('askFeed'),input=$('askInput'),form=$('askForm');
let context={},pending,history=[];
function resetChat(){
 pending?.abort();pending=null;history=[];feed.replaceChildren();input.value='';
 form.querySelector('button').disabled=false;
}
$('askReset').onclick=()=>{resetChat();input.focus();};
function add(parent,tag,text,cls=''){
 const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el;
}
export function setHelp(page,role,name){
 if(context.page===page&&context.role===role)return;
 if(context.role!==role)resetChat();
 context={page,role};
 $('askContext').textContent=name+' · '+(role==='owner'?'Owner':'Pegawai');
 const chips=$('askExamples');chips.replaceChildren();
 for(const q of examples[page]||['Cara mencetak nota?','Cara menambah stok?']){
  const b=add(chips,'button',q);b.type='button';b.onclick=()=>{if(!pending){input.value=q;form.requestSubmit();}};
 }
}
$('askOpen').onclick=()=>{dialog.showModal();input.focus();};
$('askClose').onclick=()=>dialog.close();
dialog.onclose=()=>$('askOpen').focus({preventScroll:true});
form.onsubmit=async e=>{
 e.preventDefault();const question=input.value.trim();if(!question||pending)return;
 const controller=pending=new AbortController(),{page,role}=context;
 const timer=setTimeout(()=>controller.abort(),15000);
 input.value='';form.querySelector('button').disabled=true;
 add(feed,'p',question,'ask-user');const status=add(feed,'p','Mencari panduan…','ask-status');feed.scrollTop=feed.scrollHeight;
 let reply;
 try{
  const res=await fetch('/api/help',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,page,role,history}),signal:controller.signal});
  if(!res.ok)throw Error();reply=await res.json();if(typeof reply.answer!=='string')throw Error();
 }catch{
  const guide=findGuide(question,page,role,history);
  reply=guide?.mode==='welcome'?guide:guide?.clarify?{mode:'clarify',answer:clarify}:{mode:'offline',answer:guide?guide.steps.join('\n'):missing,source:guide};
 }finally{clearTimeout(timer);}
 if(pending!==controller)return;
 pending=null;form.querySelector('button').disabled=false;
 history=[...history,{role:'user',text:question},{role:'assistant',text:reply.answer,topic:reply.source?.title}].slice(-6);
 status.textContent=({welcome:'Tanya MJE',clarify:'Perlu sedikit konteks',ai:'Ringkasan Gemini',guide:'AI tidak tersedia · Panduan langsung',offline:'Layanan tidak terhubung · Panduan lokal',missing:'Pencarian panduan'})[reply.mode];
 const box=add(feed,'div','','ask-answer');
 add(box,'div',reply.answer);
 if(['welcome','clarify','missing'].includes(reply.mode)||reply.answer===missing){
  const choices=add(box,'div','','ask-choices');
  for(const label of welcome.choices){
   const option=add(choices,'button',label);
   option.type='button';
   option.onclick=()=>{if(!pending){input.value=label;form.requestSubmit();}};
  }
  add(box,'p',welcome.closing);
 }
 if(reply.source){const details=add(box,'details','');add(details,'summary','Sumber · '+reply.source.title);add(details,'q',reply.source.quote);}
 feed.scrollTop=Math.min(feed.scrollHeight,feed.scrollTop+status.getBoundingClientRect().top-feed.getBoundingClientRect().top);
};

const pages={'Beranda':'home','Penjualan':'sale','Stok Barang':'stock','Nota':'receipts','Laporan Penjualan':'receipts','Laporan Retur':'returns','Absensi':'attendance','Forecast Produk':'forecast'};
const bar=$('askBar');
function syncHelp(){
 const payment=document.querySelector('#view .simple-payment');
 const slot=document.getElementById('helpSlot');
 if(payment&&signedIn){payment.append(bar);bar.classList.add('at-payment');}
 else{slot.append(bar);bar.classList.remove('at-payment');}
 if(!signedIn){bar.hidden=true;dialog.close();context={};resetChat();return;}
 setHelp(pages[page]||'home',signedIn.role,simpleLabel(page));
 bar.hidden=false;
}
window.addEventListener('mje-help-sync',syncHelp);
if(typeof simpleLabel==='function')syncHelp();
