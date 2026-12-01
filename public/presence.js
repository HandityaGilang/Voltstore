// Time is anchored to server UTC and advanced with the monotonic browser clock.
function createServerPresence(tick=()=>performance.now()){
 let anchor=null,received=0,failed=false,pending=0;
 return {accept(payload){const stamp=Date.parse(payload.serverTime);if(!Number.isFinite(stamp))return;anchor=stamp;received=tick();failed=false;if(Number.isInteger(payload.pendingCount))pending=payload.pendingCount;},fail(){failed=true;},read(){const elapsed=tick()-received;return {connected:anchor!==null&&!failed&&elapsed<10000,time:anchor===null?null:new Date(anchor+elapsed),pending};}};
}
const serverPresence=createServerPresence();
function paintServerPresence(){
 const state=serverPresence.read(),clock=document.getElementById('serverClock'),status=document.getElementById('serverConnection');
 if(clock)clock.textContent=state.time?state.time.toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour12:false})+' WIB':'--:--:-- WIB';
 if(status){status.textContent=state.connected?'Tersambung ke server':'Belum tersambung';status.dataset.connected=String(state.connected);}
 const badge=document.getElementById('ownerNotificationBadge'),button=document.getElementById('ownerNotificationButton');
 if(badge)badge.textContent=state.pending>99?'99+':String(state.pending);
 if(button)button.setAttribute('aria-label','Pemberitahuan, '+state.pending+' belum selesai');
 if(clock)clock.title=state.connected?'Waktu dari server':'Perkiraan dari waktu server terakhir; menunggu koneksi';
}
setInterval(paintServerPresence,1000);
window.addEventListener('offline',()=>{serverPresence.fail();paintServerPresence();});

function ensureHeaderPresence(){
 if(!document.getElementById('serverPresence'))document.querySelector('.topbar')?.insertAdjacentHTML('beforeend','<div class="server-presence" id="serverPresence"><span>Jam server <b id="serverClock">--:--:-- WIB</b></span><span id="serverConnection" data-connected="false" role="status">Belum tersambung</span></div>');
 paintServerPresence();
}
