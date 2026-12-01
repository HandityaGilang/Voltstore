loginView=function(){simpleOriginal.loginView();const form=document.getElementById('login');form.insertAdjacentHTML('afterbegin','<span class="simple-demo-label">DUMMY 2 · DATA CONTOH</span>');form.insertAdjacentHTML('beforeend',`<div class="simple-demo-login"><p>Langsung coba tampilan</p><button type="button" class="btn" onclick="simpleDemoLogin('owner')">Sebagai owner</button><button type="button" class="btn" onclick="simpleDemoLogin('pegawai')">Sebagai pegawai</button></div>`);};
function simpleDemoLogin(username){const form=document.getElementById('login');form.elements.username.value=username;form.elements.password.value='PreviewVolt2026!';form.requestSubmit();}

document.querySelector('.sidefoot').innerHTML='<b>Preview</b><br>Data contoh terpisah dari toko';
if(!signedIn&&document.getElementById('login'))loginView();
