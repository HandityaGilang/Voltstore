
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
function soundIcon(){return `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>${notificationSound.isEnabled()?'<path d="M15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>':'<path d="m16 9 5 6m0-6-5 6"/>'}</svg>`;}
function notificationSoundButton(){return `<button id="soundToggle" type="button" title="Suara notifikasi" aria-label="Suara notifikasi" aria-pressed="${notificationSound.isEnabled()}" onclick="toggleNotificationSound()">${soundIcon()}</button>`;}
function toggleNotificationSound(){notificationSound.toggle();const button=document.getElementById('soundToggle');if(button){button.setAttribute('aria-pressed',String(notificationSound.isEnabled()));button.innerHTML=soundIcon();}}

// Only new pending items in the owner's Pemberitahuan menu trigger sound.
function createReviewTracker(){
 let userId=null,seen=new Set();
 return state=>{
  const pending=state.user.role==='owner'?(state.db.reviewProducts||[]).filter(p=>p.reviewStatus==='pending'&&!p.notificationDoneAt&&!p.notificationDeletedAt):[];
  if(userId!==state.user.id){userId=state.user.id;seen=new Set(pending.map(p=>p.id));return [];}
  const fresh=pending.filter(p=>!seen.has(p.id));pending.forEach(p=>seen.add(p.id));return fresh;
 };
}
const trackReviewNotifications=createReviewTracker();
function receiveReviewNotifications(state){
 const fresh=trackReviewNotifications(state);
 if(fresh.length){toast(fresh.length+' produk baru menunggu persetujuan di Pemberitahuan');notificationSound.play();}
}
