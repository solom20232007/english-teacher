// The browser's own voices, and our own microphone recorder.
const syn=window.speechSynthesis;let sf=()=>{},pf=()=>{},tok=0,stopCur=null;
const voices=()=>(syn?.getVoices()||[]).filter(v=>/^en/i.test(v.lang));
const WOMAN=/Ava|Aria|Jenny|Emma|Michelle|Ana|Sonia|Libby|Maisie|Zira|Susan|Hazel|Female|Samantha|Google US English/i,MAN=/Andrew|Brian|Guy|Christopher|Eric|Roger|Steffan|Ryan|Thomas|David|Mark|George|Male/i;
const man=v=>MAN.test(v.name)&&!/Female/i.test(v.name);
function best(t){const v=voices(),k=t==='adam'?man:x=>WOMAN.test(x.name)&&!man(x);const rank=x=>(/Natural/i.test(x.name)?4:0)+(/Google/i.test(x.name)?2:0)+(x.lang.replace('_','-')==='en-US'?1:0);
 const c=v.filter(k).sort((a,b)=>rank(b)-rank(a));return c[0]||v[0]||null}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const has=!!(syn&&window.SpeechSynthesisUtterance),MUTE='aiteacher.mute';
const muted=v=>{try{if(v===undefined)return Date.now()-(+localStorage.getItem(MUTE)||0)<14*864e5;v?localStorage.setItem(MUTE,Date.now()):localStorage.removeItem(MUTE)}catch{return false}};
let good=null,dead=!has||muted(),net=null,log=[];
// speak one sentence with one browser voice (null = whatever the browser picks)
const one=(p,v,rate,my,st)=>new Promise(res=>{if(my!==tok)return res('stopped');
 const u=window.__u=new SpeechSynthesisUtterance(p.t);if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';u.rate=rate;let on=0,quiet=0,over=false;const born=performance.now(),max=p.t.length/8/rate*1000+6000;
 const end=(x,why)=>{if(over)return;over=true;clearInterval(iv);if(my===tok)stopCur=null;if(x==='silent')log.push((v?.name||'default')+': '+why);res(x)};stopCur=()=>end('stopped');
 u.onstart=()=>{if(over)return;on=performance.now();if(!st.t0){st.t0=on;sf({state:'speaking'});pf({ms:0})}pf({ci:p.at})};
 u.onboundary=e=>{if(!over)pf({ci:p.at+e.charIndex})};
 u.onend=()=>end(on?'ok':'silent','ended early');u.onerror=e=>end(on?'ok':'silent',e.error||'error');
 // some voices never report the end, so watch the engine as well
 const iv=setInterval(()=>{const n=performance.now();if(!on&&n-born>4500)return end('silent','no start');if(on&&n-on>max)return end('ok');if(on&&!syn.speaking&&!syn.pending){if(++quiet>4)end('ok')}else quiet=0},200);
 syn.resume();syn.speak(u)});
async function browserSpeak(parts,{voice,rate,teacher},my){
 const all=voices(),pick=all.find(x=>x.name===voice)||best(teacher);
 // the chosen voice, then the ones installed on this computer, then the rest, then the browser's default
 let order=[...new Set([good,pick,...all.filter(v=>v.localService).slice(0,3),...all.filter(v=>!v.localService).slice(0,2),null])];if(good)order=[good,...order.filter(v=>v!==good)];else order=order.filter((v,i)=>v||i===order.length-1);
 if(voice&&pick&&pick.name===voice&&good!==pick)order=[pick,...order.filter(v=>v!==pick)];
 const st={t0:0};let v,n=0,late=0;
 for(v of order){const r=await one(parts[0],v,rate,my,st);if(r==='stopped'||my!==tok)throw{code:'stopped'};if(r==='ok'){n=1;break}syn.cancel();if(/no start$/.test(log.at(-1))&&++late>2)break;await wait(250)}
 if(!n){if(net){dead=true;muted(true)}throw{code:'silent'}}good=v;
 for(const p of parts.slice(1)){const r=await one(p,v,rate,my,st);if(r==='stopped'||my!==tok)throw{code:'stopped'};if(r==='silent')syn.cancel()}
 return{playedMs:performance.now()-st.t0,voice:v?.name||'browser default'}}
const store=new Map();
async function clip(text,name){const k=name+'|'+text;if(store.has(k))return store.get(k);const url='https://voice.local/'+encodeURIComponent(k).slice(0,1800);let c=null;
 try{c=await caches.open('aiteacher-voice');const h=await c.match(url);if(h){const b=await h.blob();store.set(k,b);return b}}catch{}
 const b=await net(text,name);store.set(k,b);if(store.size>60)store.delete(store.keys().next().value);if(url.length<1800)c?.put(url,new Response(b)).catch(()=>{});return b}
let au=null;
async function netSpeak(text,{rate,teacher},my){
 const b=await clip(text,teacher==='adam'?'Charon':'Leda');if(my!==tok)throw{code:'stopped'};
 au??=new Audio();const u=URL.createObjectURL(b);au.src=u;au.playbackRate=au.defaultPlaybackRate=rate;au.preservesPitch=true;const t0=performance.now();
 try{await new Promise((res,rej)=>{let iv;const end=(ok,e)=>{clearInterval(iv);au.onended=au.onerror=null;if(my===tok)stopCur=null;ok?res():rej(e)};
  stopCur=()=>{au.pause();end(false,{code:'stopped'})};au.onended=()=>end(true);au.onerror=()=>end(false,{code:'play',detail:'audio error'});
  au.play().then(()=>{if(my!==tok)return;sf({state:'speaking'});pf({ms:0});iv=setInterval(()=>{if(au.duration)pf({ci:au.currentTime/au.duration*text.length,cps:text.length/au.duration*rate})},90)},e=>end(false,{code:'play',detail:e.name}))})}
 finally{URL.revokeObjectURL(u)}
 return{playedMs:performance.now()-t0,voice:'Gemini'}}
const tts={
 async speak(text,o={}){
  tts.stop();const my=++tok;o={rate:1,...o};log=[];const parts=[];for(const m of text.matchAll(/[^.!?]+[.!?]*\s*/g))parts.push({t:m[0],at:m.index});if(!parts.length)parts.push({t:text,at:0});
  sf({state:'starting'});await wait(120);if(my!==tok)throw{code:'stopped'};
  const useNet=o.voice==='gemini',can=()=>!!net;let last=null;
  for(const how of useNet?['net','web']:dead?['net','web']:['web','net'])try{
    if(how==='net'&&!can()||how==='web'&&(!has||dead&&!useNet&&last?.code!=='limit'&&last?.code!=='setup'))continue;
    const r=how==='net'?await netSpeak(text,o,my):await browserSpeak(parts,o,my);if(my!==tok)throw{code:'stopped'};sf({state:'idle',reason:'completed'});return r}
   catch(e){if(e?.code==='stopped'||my!==tok)throw{code:'stopped'};last=e;log.push(how+': '+[e?.code,e?.model,e?.status,e?.detail].filter(Boolean).join(' '))}
  sf({state:'idle',reason:'upstream_error'});throw{code:last?.code==='silent'||!last?'silent':last.code,detail:log.join('; ').slice(0,400)}},
 async stop(){const was=stopCur;tok++;stopCur=null;was?.();if(syn&&(syn.speaking||syn.pending))syn.cancel();sf({state:'idle',reason:'stopped'})},
 online:f=>{net=f},retry:()=>{dead=!has;muted(false);good=null},log:()=>log.join('; '),
 onState:f=>sf=f,onPosition:f=>pf=f};

/* recorder: our own microphone capture, ends by itself after a pause */
const recd=navigator.mediaDevices?.getUserMedia&&{on:false,
 async start({auto=true,silence=1900,max=60000,noSpeech=12000,onLevel}={}){
  if(recd.on)return null;recd.on=true;let st,ac;recd.halt=false;recd.drop=false;
  try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
  catch(e){recd.on=false;throw{code:e.name==='NotAllowedError'?'nomicperm':e.name==='NotFoundError'?'nomic':'micbusy',detail:e.name}}
  try{ac=new AudioContext();await ac.resume();const src=ac.createMediaStreamSource(st),pr=ac.createScriptProcessor(4096,1,1),z=ac.createGain();z.gain.value=0;const ch=[];const hist=[];let spoke=0,last=0,peak=0,t=0;const fr=4096/ac.sampleRate*1000;
   const why=await new Promise(res=>{const guard=setInterval(()=>{if(recd.halt||st.getTracks()[0].readyState!=='live')res('end')},120);const big=setTimeout(()=>res('end'),max+3000);recd.off=()=>{clearInterval(guard);clearTimeout(big)};
    pr.onaudioprocess=e=>{const d=new Float32Array(e.inputBuffer.getChannelData(0));ch.push(d);let q=0;for(const x of d)q+=x*x;const r=Math.sqrt(q/d.length);t+=fr;peak=Math.max(peak,r);onLevel?.(Math.min(1,r*9));
     hist.push(r);if(hist.length>45)hist.shift();const floor=[...hist].sort((x,y)=>x-y)[Math.floor(hist.length*.2)],loud=r>Math.max(.0035,floor*2.2);if(loud){spoke+=fr;last=t}
     if(t>max)res('end');else if(auto&&spoke>250&&t-last>silence)res('end');else if(auto&&spoke<=250&&t>noSpeech)res('silent')};
    src.connect(pr);pr.connect(z);z.connect(ac.destination)});
   recd.off();pr.onaudioprocess=null;const label=st.getTracks()[0].label;
   const out={peak,label,spoke,silent:why==='silent'||spoke<=250,dropped:recd.drop};if(out.dropped||!ch.length)return out;
   const n=ch.reduce((a,c)=>a+c.length,0),all=new Float32Array(n);let o=0;for(const c of ch){all.set(c,o);o+=c.length}
   const off=new OfflineAudioContext(1,Math.ceil(n/ac.sampleRate*16000),16000),b=off.createBuffer(1,n,ac.sampleRate);b.copyToChannel(all,0);const s=off.createBufferSource();s.buffer=b;s.connect(off.destination);s.start();const w=(await off.startRendering()).getChannelData(0);
   const v=new DataView(new ArrayBuffer(44+w.length*2)),str=(p,x)=>[...x].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));str(0,'RIFF');v.setUint32(4,36+w.length*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,w.length*2,true);
   for(let i=0;i<w.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,w[i]))*32767,true);
   const u=new Uint8Array(v.buffer);let a='';for(let i=0;i<u.length;i+=32768)a+=String.fromCharCode(...u.subarray(i,i+32768));out.wav=btoa(a);return out}
  finally{st.getTracks().forEach(t=>t.stop());ac?.close();recd.on=false}},
 stop(drop){recd.drop=!!drop;recd.halt=true}};
export {tts,recd,voices};if(syn)syn.getVoices();
