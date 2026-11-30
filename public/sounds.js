
// Audio is unlocked by a real user gesture. Playback failure never interrupts a save.
const notificationSound=(()=>{
 let enabled=true,context=null,buffer=null,loading=null,lastPlayed=-Infinity;
 try{enabled=localStorage.getItem('voltstore.sound')!=='off';}catch{}
 const load=()=>{
  if(!loading)loading=fetch('/assets/sounds/volt-notification-marimba.wav')
   .then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();})
   .then(bytes=>context.decodeAudioData(bytes)).then(value=>buffer=value)
   .catch(()=>{loading=null;return null;});
  return loading;
 };
 const unlock=()=>{
  if(!enabled)return;
  try{
   const AudioEngine=window.AudioContext||window.webkitAudioContext;
   if(!AudioEngine)return;
   context??=new AudioEngine();
   if(context.state==='suspended')context.resume().catch(()=>{});
   if(!buffer)load();
  }catch{}
 };
 const play=async()=>{
  if(!enabled||document.hidden||!context||context.state!=='running')return;
  try{
   const ready=buffer||await load();
   if(!ready||!enabled||document.hidden||context.state!=='running'||Date.now()-lastPlayed<900)return;
   lastPlayed=Date.now();const source=context.createBufferSource(),gain=context.createGain();
   source.buffer=ready;gain.gain.value=.65;source.connect(gain);gain.connect(context.destination);
   source.onended=()=>{source.disconnect();gain.disconnect();};source.start();
  }catch{}
 };
 document.addEventListener('pointerdown',unlock,{passive:true});
 document.addEventListener('keydown',unlock,{passive:true});
 return {play,isEnabled:()=>enabled,toggle(){enabled=!enabled;try{localStorage.setItem('voltstore.sound',enabled?'on':'off');}catch{}if(enabled)unlock();return enabled;}};
})();
function notificationSoundButton(){return `<button id="soundToggle" type="button" aria-label="Suara notifikasi" aria-pressed="${notificationSound.isEnabled()}" onclick="toggleNotificationSound()">Suara: ${notificationSound.isEnabled()?'aktif':'mati'}</button>`;}
function toggleNotificationSound(){notificationSound.toggle();const button=document.getElementById('soundToggle');if(button){button.setAttribute('aria-pressed',String(notificationSound.isEnabled()));button.textContent='Suara: '+(notificationSound.isEnabled()?'aktif':'mati');}}

// Only new pending items in the owner's Pemberitahuan menu trigger sound.
function createReviewTracker(){
 let userId=null,seen=new Set();
 return state=>{
  const pending=state.user.role==='owner'?(state.db.reviewProducts||[]).filter(p=>p.reviewStatus==='pending'):[];
  if(userId!==state.user.id){userId=state.user.id;seen=new Set(pending.map(p=>p.id));return [];}
  const fresh=pending.filter(p=>!seen.has(p.id));pending.forEach(p=>seen.add(p.id));return fresh;
 };
}
const trackReviewNotifications=createReviewTracker();
function receiveReviewNotifications(state){
 const fresh=trackReviewNotifications(state);
 if(fresh.length){toast(fresh.length+' produk baru menunggu persetujuan di Pemberitahuan');notificationSound.play();}
}
let checkingNotifications=false;
setInterval(async()=>{
 if(checkingNotifications||document.hidden||!signedIn||signedIn.role!=='owner'||busy)return;
 checkingNotifications=true;
 try{
  const state=await api('state');
  if(state.user.id!==signedIn?.id)return;
  receiveReviewNotifications(state);db.reviewProducts=state.db.reviewProducts||[];
  renderNav();
 }catch{}finally{checkingNotifications=false;}
},30000);
