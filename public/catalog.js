// Formatted rupiah is presentation only; requests always contain numeric amounts.
function rupiahText(value){
 const raw=String(value??'').replace(/^Rp\s*/i,'').replace(/\./g,'').replace(/[^0-9,]/g,'');
 if(!raw)return '';
 const [whole,...fraction]=raw.split(',');
 const digits=(whole||'0').replace(/^0+(?=\d)/,'');
 return 'Rp'+digits.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(fraction.length?','+fraction.join('').slice(0,2):'');
}
function rupiahNumber(value){
 const text=String(value??'').trim().replace(/^Rp\s*/i,'');
 if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{0,2})?$/.test(text))return NaN;
 return Number(text.replace(/\./g,'').replace(',','.'));
}
function rupiahValue(value){return value==null||value===''?'':rupiahText(String(value).replace('.',','));}
function formatRupiahInput(input){
 const before=input.value,position=input.selectionStart??before.length;
 const meaningful=before.slice(0,position).replace(/[^0-9,]/g,'').length;
 input.value=rupiahText(before);
 let cursor=input.value.length,count=0;
 for(let i=0;i<input.value.length;i++){if(/[0-9,]/.test(input.value[i]))count++;if(count===meaningful&&meaningful>0){cursor=i+1;break;}}
 input.setSelectionRange(cursor,cursor);
}
function rupiahInput(name,value='',attributes=''){
 return `<input name="${name}" type="text" inputmode="decimal" autocomplete="off" maxlength="24" placeholder="Rp0" value="${esc(rupiahValue(value))}" oninput="formatRupiahInput(this)" onfocus="if(rupiahNumber(this.value)===0)this.select()" ${attributes}>`;
}
async function addProductCategory(button){
 const form=button.form,input=form.querySelector('#productNewCategory'),error=form.querySelector('#productCategoryError'),select=form.elements.cat;
 const name=input.value.trim();if(!name){error.textContent='Isi nama kategori terlebih dahulu.';input.focus();return;}
 if(busy)return;busy=true;button.disabled=true;error.textContent='';
 try{
  await api('category',{name});
  if(!categories.includes(name))categories.push(name);
  db.categories??=[];if(!db.categories.includes(name))db.categories.push(name);
  db.deletedCategories=(db.deletedCategories||[]).filter(c=>c!==name);
  if(!Array.from(select.options).some(o=>o.value===name))select.add(new Option(name,name));
  select.value=name;input.value='';form.querySelector('#productCategoryCreator').hidden=true;
  toast('Kategori ditambahkan dan dipilih');
 }catch(e){error.textContent=e.message;}finally{busy=false;button.disabled=false;}
}
let stockBrand='',pickerBrand='',reviewTarget=null;
function brandFilter(picker){const cat=picker?pickerCategory:category,value=picker?pickerBrand:stockBrand;const brands=[...new Set(db.products.filter(p=>(cat==='Semua'||(p.categories||[p.cat]).includes(cat))&&p.brand).map(p=>p.brand))].sort();return `<div class="field brand-filter"><label>Merek / brand<select aria-label="Filter merek" onchange="${picker?'pickerBrand=this.value;drawProductPicker()':'stockBrand=this.value;stockPage=1;render()'}"><option value="">Semua merek</option>${brands.map(b=>`<option value="${esc(b)}" ${b===value?'selected':''}>${esc(b)}</option>`).join('')}</select></label></div>`;}
function deleteProduct(id){document.getElementById('modalRoot').innerHTML=`<div class="modalbg"><section class="modal"><h3>Hapus dari stok aktif?</h3><p>Nota dan riwayat tetap tersimpan. Produk ini tidak tersedia untuk penjualan baru.</p><button class="btn danger" onclick="action('product-delete',{id:${id}})">Hapus produk</button> <button class="btn" onclick="closeModal()">Batal</button></section></div>`;}
addCategory=function(){document.getElementById('modalRoot').innerHTML=`<div class="modalbg"><section class="modal"><div class="cardtitle"><h3>Kelola kategori</h3><button class="btn" onclick="closeModal()">Tutup</button></div><form onsubmit="event.preventDefault();action('category',{name:this.elements.name.value})"><div class="field"><label>Kategori baru</label><input name="name" maxlength="60" required placeholder="Contoh: Perkakas"></div><button class="btn primary">Tambah kategori</button></form><p class="muted">Kategori hanya dapat dihapus jika tidak dipakai produk aktif.</p>${categories.slice(1).map((c,i)=>`<div class="category-manage-row"><b>${esc(c)}</b><button class="btn danger" onclick="action('category-delete',{name:categories[${i+1}]})" ${db.products.some(p=>(p.categories||[p.cat]).includes(c))?'disabled':''}>Hapus</button></div>`).join('')}</section></div>`;};
openProductModal=function(id=null,reviewId=null){reviewTarget=reviewId;const p=id?db.products.find(p=>p.id===id):reviewId?(db.reviewProducts||[]).find(p=>p.id===reviewId):{};const product=p||{};const field=(name,label,value,type='text')=>['price','supplierPrice'].includes(name)?`<div class="field"><label for="prod-${name}">${label}</label>${rupiahInput(name,value,`id="prod-${name}" required`)}</div>`:`<div class="field"><label for="prod-${name}">${label}</label><input id="prod-${name}" name="${name}" type="${type}" ${type==='number'?'min="0" step="any"':''} value="${esc(value??'')}" ${['name','sku','price','supplierPrice','stock','min'].includes(name)?'required':''}></div>`;document.getElementById('modalRoot').innerHTML=`<div class="modalbg"><form class="modal product-editor" onsubmit="submitProductEditor(event,${id||'null'},${reviewId||'null'})"><div class="cardtitle"><h3>${reviewId?'Verifikasi produk cepat':id?'Edit produk':'Tambah produk'}</h3><button type="button" class="btn" onclick="closeModal()">Tutup</button></div><fieldset><legend>Identitas barang</legend><div class="formgrid">${field('name','Nama produk',product.name)}<div class="field"><label for="productSkuMode">Kode produk</label><select id="productSkuMode" name="skuMode" onchange="toggleProductSku(this)"><option value="yes" ${product.noSku?'':'selected'}>Pakai SKU</option><option value="no" ${product.noSku?'selected':''}>Tanpa SKU</option></select><div id="productSkuField" ${product.noSku?'hidden':''}>${field('sku','SKU unik',reviewId||product.noSku?'':product.sku)}</div><small>Tanpa SKU: kode internal dibuat otomatis untuk pencatatan dan CSV.</small></div>${productBrandField(product)}<div class="field"><label for="productCategory">Kategori utama</label><select id="productCategory" name="cat">${categories.slice(1).map(c=>`<option ${c===product.cat?'selected':''}>${esc(c)}</option>`).join('')}</select><div class="product-extra-categories"><span>Kategori tambahan (boleh lebih dari satu)</span>${categories.slice(1).map(c=>`<label class="login-show-password"><input type="checkbox" name="extraCategory" value="${esc(c)}" ${(product.categories||[]).includes(c)&&c!==product.cat?'checked':''}> ${esc(c)}</label>`).join('')}</div>${`<button type="button" class="btn" onclick="document.getElementById('productCategoryCreator').hidden=false;document.getElementById('productNewCategory').focus()">ï¼‹ Buat kategori</button><div id="productCategoryCreator" hidden><label for="productNewCategory">Nama kategori baru</label><input id="productNewCategory" maxlength="60" placeholder="Contoh: Perkakas" onkeydown="if(event.key==='Enter'){event.preventDefault();addProductCategory(this.parentElement.querySelector('button'))}"><button type="button" class="btn" onclick="addProductCategory(this)">Simpan kategori</button><p id="productCategoryError" class="form-error" role="alert"></p></div>`}</div><div class="field"><label>Satuan</label><select name="unit">${(reviewId?['pcs']:[...new Set(['pcs','meter','roll','batang','set',...db.products.map(x=>x.unit).filter(u=>u&&u!=='dus'),...(product.unit==='dus'?['dus']:[])])]).map(u=>`<option ${u===product.unit?'selected':''}>${u}</option>`).join('')}</select></div>${field('supplier','Nama supplier',product.supplier)}</div></fieldset><fieldset><legend>Harga per satuan</legend><label class="login-show-password"><input type="checkbox" id="productIncomplete" name="incomplete" ${product.incomplete?'checked':''} onchange="toggleIncompleteProduct(this)"> Belum dilengkapi (harga belum diketahui)</label><p class="muted">Stok tetap tercatat. Produk belum bisa dijual sampai tanda ini dilepas dan harga jual diisi.</p><div class="formgrid">${field('supplierPrice','Harga dari supplier (khusus owner)',product.supplierPrice??'','number')}${field('price','Harga jual',product.price??'','number')}</div></fieldset><fieldset><legend>Persediaan</legend><p class="muted">${id?'Jumlah stok lama tidak diubah di formulir ini; gunakan penyesuaian stok.':reviewId?'Isi sisa stok fisik saat ini. Pengajuan dari stok tidak membuat penjualan; transaksi yang sudah ada tidak dihitung ulang.':'Untuk kabel meteran, stok awal diisi dalam jumlah roll utuh.'}</p><div class="formgrid">${field('stock',reviewId?'Sisa stok fisik':'Stok awal / roll utuh',id?(isCable(product)?product.sealedRolls:product.stock):0,'number')}${field('min','Batas minimum',product.min||0,'number')}${!reviewId?field('rollLength','Panjang per roll (khusus kabel meter)',product.rollLength||100,'number'):''}</div></fieldset><button class="btn primary editor-save">${reviewId?'Setujui dan masukkan stok':'Simpan produk'}</button></form></div>`;};
async function submitProductEditor(event,id,reviewId){event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));data.incomplete=event.currentTarget.elements.incomplete.checked;data.confirmUnitChange=event.currentTarget.elements.confirmUnitChange?.checked===true;for(const key of ['price','supplierPrice','stock','min','rollLength'])data[key]=['price','supplierPrice'].includes(key)?(data.incomplete&&!data[key]?0:rupiahNumber(data[key])):Number(data[key]||0);if(!['price','supplierPrice'].every(k=>Number.isFinite(data[k])&&data[k]>=0&&data[k]<=1e12))return toast('Harga tidak valid atau melebihi batas');data.categories=[...new Set([data.cat,...new FormData(event.currentTarget).getAll('extraCategory')])];delete data.extraCategory;data.noSku=data.skuMode==='no';delete data.skuMode;data.id=id;await action(reviewId?'product-review':'product',reviewId?{id:reviewId,decision:'approve',product:data}:data);}
function reviewPage(){const rows=db.reviewProducts||[];return head('OWNER','Pemberitahuan produk',`${rows.filter(p=>p.reviewStatus==='pending').length} produk menunggu pemeriksaan`)+(rows.length?rows.map(p=>`<section class="card review-card"><h3>${esc(p.name)}</h3><p>${money(p.price)} / pcs · Terjual ${p.sold} pcs</p><p class="muted">Dibuat oleh ${esc(p.createdBy)} · ${esc(new Date(p.createdAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))}</p>${p.reviewStatus==='pending'?`<button class="btn primary" onclick="openProductModal(null,${p.id})">Lengkapi & setujui</button> <button class="btn" onclick="action('product-review',{id:${p.id},decision:'reject'})">Tidak masukkan ke stok</button>`:'<span class="badge">Tidak dimasukkan ke stok utama</span>'}</section>`).join(''):'<div class="card">Belum ada produk cepat.</div>');}
function openQuickProduct(){document.getElementById('modalRoot').innerHTML=`<div class="modalbg"><form class="modal" onsubmit="addQuickProduct(event)"><div class="cardtitle"><h3>Produk cepat</h3><button type="button" class="btn" onclick="drawProductPicker()">Kembali</button></div><p class="muted">Barang fisik belum terdaftar? Isi nama dan harga. Owner akan memeriksa setelah penjualan tersimpan.</p><div class="field"><label>Nama barang</label><input name="name" required maxlength="120"></div><div class="field"><label>Harga per pcs (Rp)</label>${rupiahInput('price','','required aria-label="Harga per pcs"')}</div><button class="btn primary">Tambah ke keranjang</button></form></div>`;}
function addQuickProduct(event){event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));const price=rupiahNumber(data.price);if(!Number.isFinite(price)||price<=0||price>1e12)return toast('Harga harus lebih dari nol dan tidak melebihi batas');cart.push({id:'quick-'+crypto.randomUUID(),quick:true,name:data.name.trim(),price:rupiahNumber(data.price),qty:1});closeModal();render();}
const originalCartLine=cartLineMarkup;
cartLineMarkup=function(x,i,p){if(!x.quick)return originalCartLine(x,i,p);return `<div class="cartline"><div><b>${esc(x.name)}</b><p class="muted">Produk sementara · ${money(x.price)} / pcs</p></div><div><input aria-label="Jumlah produk sementara" type="number" min="1" step="1" value="${x.qty}" onchange="setCartQty(${i},this.value)"><button class="btn danger" onclick="removeCart(${i})">Hapus</button></div></div>`;};
const originalSetQty=setCartQty;
setCartQty=function(i,value){if(!cart[i].quick)return originalSetQty(i,value);const qty=Number(value);if(!Number.isInteger(qty)||qty<1)return toast('Jumlah harus bulat dan lebih dari nol');cart[i].qty=qty;render();};
changeCustomerType=function(value){customerType=value;cart.forEach(x=>{if(x.quick)return;const p=db.products.find(p=>p.id===x.id);x.price=value==='reseller'?null:(isCable(p)&&x.saleMode==='roll'?p.price*p.rollLength:p.price);});render();};

function openStockQuickProduct(){
 document.getElementById('modalRoot').innerHTML='<div class="modalbg"><form class="modal" id="stockQuickForm" role="dialog" aria-modal="true" aria-labelledby="stockQuickTitle" onsubmit="submitStockQuickProduct(event)"><div class="cardtitle"><h3 id="stockQuickTitle">Produk cepat</h3><button type="button" class="btn" onclick="closeModal()">Tutup</button></div><p>Temukan barang yang belum terdaftar? Isi nama dan harga jual per pcs untuk diperiksa owner.</p><div class="field"><label for="stockQuickName">Nama barang</label><input id="stockQuickName" name="name" maxlength="120" required></div><div class="field"><label for="stockQuickPrice">Harga jual per pcs (Rp)</label>'+rupiahInput('price','','id="stockQuickPrice" required')+'</div><p class="muted">Tidak membuat nota atau penjualan. Produk masuk stok utama setelah owner melengkapi dan menyetujuinya.</p><p class="form-error" role="alert" id="stockQuickError"></p><button type="submit" class="btn primary">Kirim ke owner</button></form></div>';
 document.getElementById('stockQuickForm').dataset.requestId=crypto.randomUUID();document.getElementById('stockQuickName').focus();
}
async function submitStockQuickProduct(event){
 event.preventDefault();if(busy)return;const form=event.currentTarget,button=form.querySelector('button[type="submit"]'),error=form.querySelector('#stockQuickError');
 const data={name:form.elements.name.value.trim(),price:rupiahNumber(form.elements.price.value)},signature=JSON.stringify(data);
 if(!Number.isFinite(data.price)||data.price<=0||data.price>1e12){error.textContent='Harga harus lebih dari nol dan tidak melebihi batas';return;}
 if(form.dataset.signature&&form.dataset.signature!==signature)form.dataset.requestId=crypto.randomUUID();form.dataset.signature=signature;
 busy=true;button.disabled=true;error.textContent='';
 try{await api('quick-product',data,form.dataset.requestId);await refresh();toast('Produk cepat terkirim. Menunggu pemeriksaan owner.');}
 catch(e){error.textContent=e.message+' Jika koneksi terputus, coba kirim lagi tanpa mengubah isian.';}
 finally{busy=false;button.disabled=false;}
}
// Quantity controls retain the original input and its validation/change handlers.
function quantityMarkup(html){
 return html.replace(/<input\b[^>]*\btype="number"[^>]*>/g,tag=>{
  const attr=name=>tag.match(new RegExp('\\b'+name+'="([^"]*)"'))?.[1];
  const label=attr('aria-label')||'jumlah';
  const value=attr('value'),min=attr('min'),max=attr('max');
  const minus=value!==undefined&&value!==''&&min!==undefined&&Number(value)<=Number(min);
  const plus=value!==undefined&&value!==''&&max!==undefined&&Number(value)>=Number(max);
  return `<span class="quantity-stepper"><button type="button" class="quantity-button" aria-label="Kurangi ${label}" onpointerdown="event.preventDefault()" onclick="stepQuantity(this,-1)" ${minus?'disabled':''}>−</button>${tag}<button type="button" class="quantity-button" aria-label="Tambah ${label}" onpointerdown="event.preventDefault()" onclick="stepQuantity(this,1)" ${plus?'disabled':''}>+</button></span>`;
 });
}
function updateQuantityButtons(input){
 const group=input.closest('.quantity-stepper');if(!group)return;
 const buttons=group.querySelectorAll('button');
 buttons[0].disabled=input.disabled||(input.value!==''&&input.min!==''&&Number(input.value)<=Number(input.min));
 buttons[1].disabled=input.disabled||(input.value!==''&&input.max!==''&&Number(input.value)>=Number(input.max));
}
function stepQuantity(button,direction){
 const input=button.parentElement.querySelector('input');if(input.disabled||input.readOnly)return;
 const before=input.value;
 // Native stepping respects decimal step, minimum and maximum without floating-point drift.
 if(input.step==='any'){
  const min=input.min===''?0:Number(input.min),max=input.max===''?Infinity:Number(input.max);
  input.value=String(Math.min(max,Math.max(min,Number(input.value||0)+direction)));
 }else if(direction>0)input.stepUp();else input.stepDown();
 updateQuantityButtons(input);
 if(before!==input.value){input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
}
const cartLineBeforeStepper=cartLineMarkup;
cartLineMarkup=(...args)=>quantityMarkup(cartLineBeforeStepper(...args));
const productEditorBeforeStepper=openProductModal;
openProductModal=function(...args){productEditorBeforeStepper(...args);const root=document.getElementById('modalRoot');root.innerHTML=quantityMarkup(root.innerHTML);toggleProductSku(document.getElementById('productSkuMode'));toggleIncompleteProduct(document.getElementById('productIncomplete'));};
const stockDetailBeforeStepper=stockDetail;
stockDetail=function(...args){stockDetailBeforeStepper(...args);const root=document.getElementById('modalRoot');root.innerHTML=quantityMarkup(root.innerHTML);};
const returnBeforeStepper=openReturn;
openReturn=function(...args){returnBeforeStepper(...args);const root=document.getElementById('modalRoot');root.innerHTML=quantityMarkup(root.innerHTML);};
document.addEventListener('input',event=>{if(event.target.matches?.('.quantity-stepper input'))updateQuantityButtons(event.target);});

function toggleProductSku(select){if(!select)return;const input=document.getElementById('prod-sku'),hidden=select.value==='no';document.getElementById('productSkuField').hidden=hidden;input.required=!hidden;input.disabled=hidden;}

function toggleIncompleteProduct(input){if(!input)return;for(const id of ['prod-price','prod-supplierPrice'])document.getElementById(id).required=!input.checked;}

function productBrandField(product){
 const brands=[...new Set([...(db.brands||[]),...db.products.map(p=>p.brand),product.brand].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 return `<div class="field"><label for="productBrand">Merek / brand</label><select id="productBrand" name="brand"><option value="">Tanpa merek</option>${brands.map(b=>`<option value="${esc(b)}" ${b===product.brand?'selected':''}>${esc(b)}</option>`).join('')}</select><button type="button" class="btn" onclick="document.getElementById('productBrandCreator').hidden=false;document.getElementById('productNewBrand').focus()">+ Tambah merek</button><div id="productBrandCreator" hidden><label for="productNewBrand">Nama merek baru</label><input id="productNewBrand" maxlength="80" placeholder="Contoh: BROCO" onkeydown="if(event.key==='Enter'){event.preventDefault();addProductBrand(this.parentElement.querySelector('button'))}"><button type="button" class="btn" onclick="addProductBrand(this)">Simpan merek</button><p id="productBrandError" class="form-error" role="alert"></p></div></div>`;
}
async function addProductBrand(button){
 const form=button.form,input=form.querySelector('#productNewBrand'),error=form.querySelector('#productBrandError'),select=form.elements.brand,name=input.value.trim();
 if(!name){error.textContent='Isi nama merek terlebih dahulu.';input.focus();return;}
 if(busy)return;busy=true;button.disabled=true;error.textContent='';
 try{await api('brand',{name});db.brands??=[];if(!db.brands.includes(name))db.brands.push(name);select.add(new Option(name,name));select.value=name;input.value='';form.querySelector('#productBrandCreator').hidden=true;toast('Merek ditambahkan dan dipilih');}
 catch(e){error.textContent=e.message;}finally{busy=false;button.disabled=false;}
}
// Product editor layout: keep the existing validation and save handlers.
const productEditorBeforeLayout=openProductModal;
openProductModal=function(id=null,reviewId=null){
 productEditorBeforeLayout(id,reviewId);
 const form=document.querySelector('.product-editor');form.classList.add('product-editor-organized');
 const product=id?db.products.find(p=>p.id===id):null;
 const [identity,prices,stock]=form.querySelectorAll('fieldset'),grid=identity.querySelector('.formgrid');
 const field=name=>form.elements[name].closest('.field');
 const name=field('name'),categoryField=field('cat'),unit=field('unit'),skuMode=field('skuMode'),sku=document.getElementById('productSkuField'),brand=field('brand'),supplier=field('supplier');
 name.classList.add('editor-wide');name.querySelector('input').placeholder='Contoh: Kabel NYA 1,5 mm²';
 grid.append(name,categoryField,unit,skuMode,sku);sku.classList.add('editor-sku-cell');
 const hint=skuMode.querySelector('small');hint.classList.add('editor-code-hint');hint.textContent='Kode internal dibuat otomatis untuk pencatatan dan CSV.';
 const extras=categoryField.querySelector('.product-extra-categories'),extraBox=document.createElement('details');extraBox.className='editor-category-select editor-wide';extraBox.innerHTML='<summary>Kategori tambahan</summary>';extraBox.append(extras);
 const optional=document.createElement('details');optional.className='editor-optional';optional.innerHTML='<summary>Detail opsional · Merek, supplier, kategori tambahan</summary><div class="formgrid"></div>';optional.querySelector('.formgrid').append(brand,supplier,extraBox);identity.append(optional);
 function labelAction(container,text){const label=container.querySelector(':scope > label'),button=container.querySelector(':scope > button');if(!label||!button)return;const row=document.createElement('div');row.className='editor-label-row';container.prepend(row);row.append(label,button);button.textContent=text;button.classList.add('editor-text-button');}
 labelAction(categoryField,'+ Buat kategori');labelAction(brand,'+ Tambah merek');
 identity.querySelector('legend').textContent='Identitas produk';
 for(const [index,section] of [identity,prices,stock].entries()){const legend=section.querySelector('legend'),heading=document.createElement('h4');heading.className='editor-section-heading';heading.id='editor-section-'+index;heading.textContent=legend.textContent;legend.replaceWith(heading);section.setAttribute('aria-labelledby',heading.id);}
 field('supplierPrice').querySelector('label').textContent='Harga beli · khusus owner';
 unit.querySelector('label').textContent='Satuan jual';unit.querySelector('label').htmlFor='productUnit';form.elements.unit.id='productUnit';
 if(!reviewId){
  const addUnit=document.createElement('button');
  addUnit.type='button';addUnit.className='btn';unit.append(addUnit);labelAction(unit,'+ Satuan');
  addUnit.onclick=()=>{
   const value=prompt('Nama satuan baru, misalnya pack, pasang, atau lembar. Jumlah menggunakan bilangan bulat.');
   if(value===null)return;
   const u=value.trim().toLowerCase().replace(/\s+/g,' ');
   if(!/^[a-z][a-z0-9 .-]{0,23}$/.test(u)||['semua','dus'].includes(u))return alert('Gunakan 1-24 karakter, awali dengan huruf. Nama semua dan dus tidak tersedia.');
   const select=form.elements.unit;
   if(![...select.options].some(o=>o.value===u))select.add(new Option(u,u));
   select.value=u;select.dispatchEvent(new Event('change',{bubbles:true}));
  };
 }
 if(form.elements.rollLength)form.elements.rollLength.closest('.field').classList.add('editor-wide');

 const header=form.querySelector('.cardtitle'),title=header.querySelector('h3'),heading=document.createElement('div');heading.innerHTML='<p class="editor-context">Inventaris / Produk</p>';title.id='productEditorTitle';heading.append(title);header.prepend(heading);form.setAttribute('aria-labelledby',title.id);form.setAttribute('role','dialog');form.setAttribute('aria-modal','true');
 const priceGrid=prices.querySelector('.formgrid');priceGrid.prepend(field('price'));
 const priceNotice=prices.querySelector('p.muted');priceNotice.classList.add('editor-price-notice');priceNotice.setAttribute('role','status');
 const check=prices.querySelector('.login-show-password');check.classList.add('editor-price-toggle');
 let unitNotice=null;
 if(id){unitNotice=document.createElement('div');unitNotice.className='editor-unit-notice editor-wide';unitNotice.hidden=true;unitNotice.innerHTML='<p class="muted">Koreksi label satuan, bukan konversi isi kemasan. Jumlah stok, harga per satuan, dan batas minimum tidak dihitung ulang. Nota lama tetap memakai satuan saat transaksi.</p><label class="simple-check"><input type="checkbox" name="confirmUnitChange"> Saya sudah memeriksa satuan, jumlah stok, dan harga</label>';grid.append(unitNotice);}
 const sync=()=>{
  if(unitNotice){const changed=form.elements.unit.value!==product.unit;unitNotice.hidden=!changed;form.elements.confirmUnitChange.required=changed;if(!changed)form.elements.confirmUnitChange.checked=false;}
  const cableMode=product&&form.elements.unit.value===product.unit?isCable(product):form.elements.unit.value==='meter'&&(form.elements.cat.value==='Kabel'||[...form.querySelectorAll('[name="extraCategory"]:checked')].some(c=>c.value==='Kabel'));
  const roll=form.elements.rollLength;if(roll)roll.closest('.field').hidden=!cableMode;
  stock.querySelector('label[for="prod-stock"]').textContent=id?(cableMode?'Roll utuh saat ini':'Stok saat ini'):reviewId?'Sisa stok fisik':cableMode?'Stok awal (roll utuh)':'Stok awal';
  if(!id&&!reviewId)stock.querySelector('p.muted').textContent=cableMode?'Untuk kabel meteran, isi jumlah roll utuh.':'Isi jumlah barang yang tersedia saat mulai dicatat.';
  priceNotice.hidden=!form.elements.incomplete.checked;hint.hidden=form.elements.skuMode.value!=='no';
  const selected=[...extras.querySelectorAll('input:checked')].filter(c=>c.value!==form.elements.cat.value).map(c=>c.value);
  extraBox.querySelector('summary').textContent=selected.length?'Kategori tambahan · '+selected.join(', '):'Pilih kategori tambahan';
  for(const c of extras.querySelectorAll('input')){c.closest('label').hidden=c.value===form.elements.cat.value;}
 };
 form.addEventListener('change',event=>{if(event.target===form.elements.unit&&unitNotice)form.elements.confirmUnitChange.checked=false;sync();});
 // A new category is created asynchronously without rebuilding or losing this form.
 const observer=new MutationObserver(sync);observer.observe(form.elements.cat,{childList:true});
 if(id){const input=form.elements.stock;input.readOnly=true;input.closest('.quantity-stepper').querySelectorAll('button').forEach(b=>b.disabled=true);form.elements.unit.setAttribute('aria-label','Satuan jual');if(form.elements.rollLength){form.elements.rollLength.readOnly=true;form.elements.rollLength.closest('.quantity-stepper').querySelectorAll('button').forEach(b=>b.disabled=true);}stock.querySelector('p.muted').textContent='Jumlah stok ditampilkan untuk referensi. Tambah atau kurangi jumlah melalui penyesuaian stok.';}
 const footer=document.createElement('footer');footer.className='editor-footer';footer.innerHTML='<button type="button" class="btn" onclick="closeModal()">Batal</button>';footer.append(form.querySelector('.editor-save'));form.append(footer);
 form.querySelector('input[name="name"]').focus();sync();
};
