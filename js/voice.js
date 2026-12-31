// The browser's own voices, and our own microphone recorder.
const syn=window.speechSynthesis;let sf=()=>{},pf=()=>{},tok=0,stopCur=null;
const voices=()=>(syn?.getVoices()||[]).filter(v=>/^en/i.test(v.lang));
const WOMAN=/Ava|Aria|Jenny|Emma|Michelle|Ana|Sonia|Libby|Maisie|Zira|Susan|Hazel|Female|Samantha|Google US English/i,MAN=/Andrew|Brian|Guy|Christopher|Eric|Roger|Steffan|Ryan|Thomas|David|Mark|George|Male/i;
const man=v=>MAN.test(v.name)&&!/Female/i.test(v.name);
function best(t){const v=voices(),k=t==='adam'?man:x=>WOMAN.test(x.name)&&!man(x);const rank=x=>(/Natural/i.test(x.name)?4:0)+(/Google/i.test(x.name)?2:0)+(x.lang.replace('_','-')==='en-US'?1:0);
 const c=v.filter(k).sort((a,b)=>rank(b)-rank(a));return c[0]||v[0]||null}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tts=syn&&window.SpeechSynthesisUtterance&&{
 async speak(text,{voice,rate=1,teacher}={}){
  tts.stop();const my=++tok;let v=voices().find(x=>x.name===voice)||best(teacher);
  const parts=[];for(const m of text.matchAll(/[^.!?]+[.!?]*\s*/g))parts.push({t:m[0],at:m.index});if(!parts.length)parts.push({t:text,at:0});
  sf({state:'starting'});let t0=0,ok=false;
  // browsers drop speech queued right after cancel()
  await wait(120);
  const one=p=>new Promise(res=>{if(my!==tok)return res('stopped');
   const u=window.__u=new SpeechSynthesisUtterance(p.t);if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';u.rate=rate;let on=0,quiet=0,over=false;const born=performance.now(),max=p.t.length/8/rate*1000+6000;
   const end=x=>{if(over)return;over=true;clearInterval(iv);if(my===tok)stopCur=null;res(x)};stopCur=()=>end('stopped');
   u.onstart=()=>{if(over)return;on=performance.now();if(!t0){t0=on;sf({state:'speaking'});pf({ms:0})}pf({ci:p.at})};
   u.onboundary=e=>{if(!over)pf({ci:p.at+e.charIndex})};
   u.onend=()=>end(on?'ok':'silent');u.onerror=()=>end(on?'ok':'silent');
   // some voices never report the end, so watch the engine as well
   const iv=setInterval(()=>{const n=performance.now();if(!on&&n-born>5000)return end('silent');if(on&&n-on>max)return end('ok');if(on&&!syn.speaking&&!syn.pending){if(++quiet>4)end('ok')}else quiet=0},200);
   syn.resume();syn.speak(u)});
  for(const p of parts){let r=await one(p);
   if(r==='silent'&&my===tok){syn.cancel();const alt=voices().find(x=>x.localService&&x!==v);if(alt)v=alt;await wait(200);r=await one(p)}
   if(r==='stopped'||my!==tok)throw{code:'stopped'};
   if(r==='silent'){syn.cancel();sf({state:'idle',reason:'upstream_error'});throw{code:'upstream_error'}}ok=true}
  sf({state:'idle',reason:'completed'});return{playedMs:performance.now()-t0,voice:v?.name}},
 stop:async()=>{const was=stopCur;tok++;stopCur=null;was?.();if(syn.speaking||syn.pending)syn.cancel();sf({state:'idle',reason:'stopped'})},
 onState:f=>sf=f,onPosition:f=>pf=f};
/* recorder: our own microphone capture, ends by itself after a pause */
const recd=navigator.mediaDevices?.getUserMedia&&{on:false,
 async start({auto=true,silence=1900,max=60000,noSpeech=12000,onLevel}={}){
  if(recd.on)return null;recd.on=true;let st,ac;recd.halt=false;recd.drop=false;
  try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}
  catch(e){recd.on=false;throw{code:e.name==='NotAllowedError'?'nomicperm':e.name==='NotFoundError'?'nomic':'micbusy',detail:e.name}}
  try{ac=new AudioContext();await ac.resume();const src=ac.createMediaStreamSource(st),pr=ac.createScriptProcessor(4096,1,1),z=ac.createGain();z.gain.value=0;const ch=[];let floor=.004,spoke=0,last=0,peak=0,t=0;const fr=4096/ac.sampleRate*1000;
   const why=await new Promise(res=>{const guard=setInterval(()=>{if(recd.halt||st.getTracks()[0].readyState!=='live')res('end')},120);const big=setTimeout(()=>res('end'),max+3000);recd.off=()=>{clearInterval(guard);clearTimeout(big)};
    pr.onaudioprocess=e=>{const d=new Float32Array(e.inputBuffer.getChannelData(0));ch.push(d);let q=0;for(const x of d)q+=x*x;const r=Math.sqrt(q/d.length);t+=fr;peak=Math.max(peak,r);onLevel?.(Math.min(1,r*9));
     const loud=r>Math.max(.009,floor*3);if(!loud)floor=floor*.93+r*.07;else{spoke+=fr;last=t}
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
