import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,Script} from 'node:vm';
import {openStore,mutate} from './store.mjs';
const source=readFileSync('public/catalog.js','utf8');
function context(extra={}){const c={esc:String,...extra};runInNewContext(source.slice(0,source.indexOf("let stockBrand=")),c);return c;}
test('Rupiah: grouping, nol awal, desimal, kosong dan roundtrip angka',()=>{
 const c=context();
 for(const [raw,formatted,n] of [['1000','Rp1.000',1000],['010000','Rp10.000',10000],['1000000','Rp1.000.000',1000000],['12500,50','Rp12.500,50',12500.5],['0','Rp0',0]]){assert.equal(c.rupiahText(raw),formatted);assert.equal(c.rupiahNumber(formatted),n);}
 for(const n of [0,0.01,100,1000,12345.67,1e12])assert.equal(c.rupiahNumber(c.rupiahValue(n)),n);
 assert.equal(c.rupiahText(''),'');assert.ok(Number.isNaN(c.rupiahNumber('')));assert.ok(Number.isNaN(c.rupiahNumber('-100')));
 const input={value:'Rp1234',selectionStart:6,setSelectionRange(a,b){this.caret=a;}};c.formatRupiahInput(input);assert.equal(input.value,'Rp1.234');assert.equal(input.caret,7);
 const s=openStore(':memory:');try{s.transaction(db=>mutate(db,{role:'owner'},'product',{name:'Rupiah QC',sku:'RP',cat:'Lampu',unit:'pcs',price:c.rupiahNumber('Rp10.000'),supplierPrice:c.rupiahNumber('Rp7.500,50'),stock:2,min:0}));assert.equal(s.read().products[0].price,10000);assert.equal(s.read().products[0].supplierPrice,7500.5);}finally{s.sql.close();}
});
test('Kategori dari editor: simpan dan pilih tanpa reset isian; gagal mempertahankan isian',async()=>{
 const input={value:'Perkakas',focus(){}},error={textContent:''},panel={hidden:false},select={options:[],add(o){this.options.push(o);},value:''};
 const form={elements:{cat:select,name:{value:'Produk belum disimpan'}},querySelector(q){return {'#productNewCategory':input,'#productCategoryError':error,'#productCategoryCreator':panel}[q];}};
 const calls=[];const c=context({busy:false,categories:['Semua','Lampu'],db:{},api:async(...args)=>calls.push(args),toast(){},Option:function(text,value){this.text=text;this.value=value;}});
 const button={form,disabled:false};await c.addProductCategory(button);
 assert.equal(calls[0][0],'category');assert.equal(select.value,'Perkakas');assert.equal(form.elements.name.value,'Produk belum disimpan');assert.equal(panel.hidden,true);assert.equal(button.disabled,false);
 input.value='Duplikat';panel.hidden=false;c.api=async()=>{throw Error('Kategori sudah ada');};await c.addProductCategory(button);
 assert.equal(error.textContent,'Kategori sudah ada');assert.equal(input.value,'Duplikat');assert.equal(select.value,'Perkakas');assert.equal(panel.hidden,false);assert.equal(c.busy,false);
});
test('Script dan handler HTML harga/kategori dapat diparse',()=>{
 const html=readFileSync('public/index.html','utf8');for(const [,js] of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new Script(js);
 const c={cartLineMarkup(){},setCartQty(){},stockDetail(){},openReturn(){},esc:String,categories:['Semua','Lampu'],db:{products:[]},document:{addEventListener(){},getElementById(){return this.root??=( {innerHTML:''});}},isCable(){return false;}};
 runInNewContext(source+';productEditorBeforeLayout();',c);const markup=c.document.root.innerHTML;
 assert.match(markup,/Buat kategori/);assert.match(markup,/name="price" type="text"/);assert.match(markup,/name="price"[^>]*value=""/);
 for(const [,handler] of markup.matchAll(/on\w+="([^"]*)"/g))new Script(handler);
});
