let installPrompt=null;
const installButton=document.createElement('button');
installButton.className='btn pwa-install';installButton.textContent='Pasang aplikasi';installButton.hidden=true;
document.body.append(installButton);
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;if(!matchMedia('(display-mode: standalone)').matches)installButton.hidden=false;});
installButton.addEventListener('click',async()=>{if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;installButton.hidden=true;});
window.addEventListener('appinstalled',()=>{installPrompt=null;installButton.hidden=true;});
if('serviceWorker' in navigator&&window.isSecureContext){navigator.serviceWorker.register('/sw.js').catch(error=>console.warn('PWA belum aktif:',error.message));}
