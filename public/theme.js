(function(){
 let saved='light';try{saved=localStorage.getItem('mje-theme')||'light';}catch{}
 document.documentElement.dataset.theme=saved==='dark'?'dark':'light';
})();
function themeIcon(dark){return '<img src="/assets/icons/theme-'+(dark?'sun':'moon')+'.svg" width="24" height="24" alt="" aria-hidden="true">';}
function themeButton(){const dark=document.documentElement.dataset.theme==='dark',label='Ganti ke tema '+(dark?'terang':'gelap');return '<button type="button" class="theme-toggle" aria-label="'+label+'" title="'+label+'" onclick="toggleTheme()">'+themeIcon(dark)+'</button>';}
function toggleTheme(){
 const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';
 try{localStorage.setItem('mje-theme',dark?'dark':'light');}catch{}
 document.querySelectorAll('.theme-toggle').forEach(button=>{const label='Ganti ke tema '+(dark?'terang':'gelap');button.innerHTML=themeIcon(dark);button.setAttribute('aria-label',label);button.setAttribute('title',label);});
}
