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
// How far along the text is the voice? Letters count 1, pauses at commas and full stops count more.
const SPEED='aiteacher.speed';let speeds={};try{speeds=JSON.parse(localStorage.getItem(SPEED)||'{}')}catch{}
const track=t=>{const c=[0];for(const x of t)c.push(c.at(-1)+(/[.!?]/.test(x)?7:/[,;:]/.test(x)?4:/\d/.test(x)?3:1));const total=c.at(-1);return{total,at:u=>{let a=0,b=c.length-1;while(b-a>1){const m=a+b>>1;c[m]<=u?a=m:b=m}return Math.min(t.length,a+Math.max(0,Math.min(1,(u-c[a])/(c[a+1]-c[a]||1))))},of:i=>c[Math.max(0,Math.min(c.length-1,Math.floor(i)))]}};
// real speed of each voice, measured every time it finishes
const speedOf=(n,d)=>speeds[n]||d,learn=(n,units,sec)=>{const v=units/sec;if(units<22||!(v>5&&v<40))return;speeds[n]=speeds[n]?speeds[n]*.4+v*.6:v;try{localStorage.setItem(SPEED,JSON.stringify(speeds))}catch{}};
// speak one sentence with one browser voice (null = whatever the browser picks)
const one=(p,v,rate,my,st)=>new Promise(res=>{if(my!==tok)return res('stopped');
 const u=window.__u=new SpeechSynthesisUtterance(p.t);if(v){u.voice=v;u.lang=v.lang}else u.lang='en-US';u.rate=rate;let on=0,quiet=0,over=false,a0=0,u0=0;const tr=track(p.t),id=(v?.name||'default')+'@'+rate,sp=speedOf(id,(v&&!v.localService?13:15)*rate),lag=v&&!v.localService?140:0,tick=()=>{const c=tr.at(Math.min(tr.total,u0+Math.max(0,performance.now()-a0-lag)/1000*sp));pf({ci:p.at+c,cps:sp})};let ck;const born=performance.now(),max=p.t.length/8/rate*1000+6000;
 const end=(x,why)=>{if(over)return;over=true;clearInterval(iv);clearInterval(ck);if(my===tok)stopCur=null;if(x==='silent')log.push((v?.name||'default')+': '+why);res(x)};stopCur=()=>end('stopped');
 u.onstart=()=>{if(over)return;on=performance.now();if(!st.t0){st.t0=on;sf({state:'speaking'})}a0=on;u0=0;tick();ck=setInterval(tick,50)};
 u.onboundary=e=>{if(!over&&on&&e.charIndex>0){a0=performance.now()-lag;u0=tr.of(e.charIndex)}};
 u.onend=()=>{if(on&&!over)learn(id,tr.total,(performance.now()-on)/1000);end(on?'ok':'silent','ended early')};u.onerror=e=>end(on?'ok':'silent',e.error||'error');
 // some voices never report the end, so watch the engine as well
 const iv=setInterval(()=>{const n=performance.now();if(!on&&n-born>4500)return end('silent','no start');if(on&&n-on>max)return end('ok');if(on&&!syn.speaking&&!syn.pending){if(++quiet>4)end('ok')}else quiet=0},200);
 syn.resume();syn.speak(u)});
const nice=v=>!!v&&/Natural|Google/i.test(v.name);
// online voices stop after about 15 seconds, so they get short pieces; the others read the whole text without gaps
const pieces=(text,v)=>{if(!v||v.localService)return[{t:text,at:0}];const out=[];for(const m of text.matchAll(/[^.!?]+[.!?]*\s*/g)){const l=out.at(-1);if(l&&l.t.length+m[0].length<170)l.t+=m[0];else out.push({t:m[0],at:m.index})}return out.length?out:[{t:text,at:0}]};
async function browserSpeak(text,{voice,rate,teacher},my){
 const all=voices(),pick=all.find(x=>x.name===voice)||best(teacher),same=v=>teacher==='adam'?man(v):!man(v);
 const rest=all.filter(v=>v!==pick).sort((a,b)=>(same(b)-same(a))*2+(nice(b)-nice(a)));
 const order=[...new Set([voice?pick:null,good,pick,...rest.slice(0,4)].filter(Boolean)),null];
 const st={t0:0};let late=0;
 for(const v of order){const parts=pieces(text,v),r=await one(parts[0],v,rate,my,st);if(r==='stopped'||my!==tok)throw{code:'stopped'};
  if(r==='ok'){good=v;for(const p of parts.slice(1)){const x=await one(p,v,rate,my,st);if(x==='stopped'||my!==tok)throw{code:'stopped'};if(x==='silent')syn.cancel()}return{playedMs:performance.now()-st.t0,voice:v?.name||'browser default'}}
  syn.cancel();if(/no start$/.test(log.at(-1))&&++late>2)break;await wait(250)}
 dead=true;muted(true);throw{code:'silent'}}
const store=new Map();
const cacheUrl=k=>'https://voice.local/'+encodeURIComponent(k).slice(0,1800);
async function saved(k){if(store.has(k))return store.get(k);try{const h=await(await caches.open('aiteacher-voice')).match(cacheUrl(k));if(h){const b=await h.blob();store.set(k,b);return b}}catch{}return null}
function keep(k,b){store.set(k,b);if(store.size>60)store.delete(store.keys().next().value);if(encodeURIComponent(k).length<1800)caches.open('aiteacher-voice').then(c=>c.put(cacheUrl(k),new Response(b))).catch(()=>{})}
let ac=null,limited=0;
async function netSpeak(text,{rate,teacher},my){
 const name=teacher==='adam'?'Charon':'Leda',k=name+rate+'|'+text;
 ac??=new AudioContext({sampleRate:24000});if(ac.state!=='running')await Promise.race([ac.resume(),wait(1500)]);if(ac.state!=='running')throw{code:'play',detail:'sound is blocked until you click the page'};
 const tr=track(text),id='Gemini '+name+'@'+rate,sp=speedOf(id,rate<.8?11:rate<.95?13:15.5),an=ac.createAnalyser(),dl=ac.createDelay(1),late=Math.min(.8,ac.outputLatency||ac.baseLatency||0),wv=new Float32Array(1024);let top=.02;an.fftSize=1024;dl.delayTime.value=late;dl.connect(an);
 const ctl=new AbortController(),src=new Set();let next=0,begun=0,total=0,ended=false,iv,stopIt;const stopped=new Promise((_,no)=>stopIt=()=>no({code:'stopped'}));stopped.catch(()=>{});
 stopCur=()=>{ctl.abort();for(const x of src)try{x.stop()}catch{}stopIt()};
 const play=u=>{if(my!==tok)return;const n=u.length>>1,b=ac.createBuffer(1,n,24000),c=b.getChannelData(0),v=new DataView(u.buffer,u.byteOffset,n*2);for(let i=0;i<n;i++)c[i]=v.getInt16(i*2,true)/32768;
  const x=ac.createBufferSource();x.buffer=b;x.connect(ac.destination);x.connect(dl);src.add(x);x.onended=()=>src.delete(x);const now=ac.currentTime;
  if(!begun){next=now+.22;begun=next;sf({state:'speaking'});iv=setInterval(()=>{const at=Math.max(0,ac.currentTime-begun-late),k=ended?tr.total/total:sp;an.getFloatTimeDomainData(wv);let q=0;for(const x of wv)q+=x*x;q=Math.sqrt(q/wv.length);top=Math.max(top*.997,q);pf({ci:tr.at(Math.min(tr.total,at*k)),cps:k,amp:q/top})},40)}
  else if(next<now+.02){begun+=now+.15-next;next=now+.15}
  x.start(next);next+=b.duration;total+=b.duration};
 try{
  const old=await saved(k);if(my!==tok)throw{code:'stopped'};
  if(old)play(new Uint8Array(await old.arrayBuffer()).slice(44));
  else{let any=false;const b=await Promise.race([net(text,name,{rate,signal:ctl.signal,onPcm:u=>{any=true;play(u)}}),stopped]);if(!any)play(new Uint8Array(await b.arrayBuffer()).slice(44));keep(k,b)}
  ended=true;learn(id,tr.total,total);await Promise.race([wait(Math.max(0,(next+late-ac.currentTime)*1000)+60),stopped]);return{playedMs:total*1000,voice:'Gemini'}}
 catch(e){if(e?.got&&begun&&my===tok){ended=true;await Promise.race([wait(Math.max(0,(next-ac.currentTime)*1000)),stopped]);return{playedMs:total*1000,voice:'Gemini'}}if(e?.code==='limit')limited=Date.now();throw e?.code==='cancelled'?{code:'stopped'}:e}
 finally{clearInterval(iv);if(my===tok)stopCur=null}}
const tts={
 // Automatic: Gemini's natural voice, then a good browser voice, and the old robot voices only when nothing else works
 async speak(text,o={}){
  tts.stop();const my=++tok;o={rate:1,...o};log=[];sf({state:'starting'});if(syn?.speaking)await wait(120);if(my!==tok)throw{code:'stopped'};
  const mine=o.voice&&o.voice!=='gemini';let last=null;
  for(const how of mine?['web','net']:['net','web'])try{
    if(how==='net'&&(!net||Date.now()-limited<6e5)){last??={code:limited?'limit':'setup'};continue}if(how==='web'&&(!has||dead&&!mine))continue;
    const r=how==='net'?await netSpeak(text,o,my):await browserSpeak(text,o,my);if(my!==tok)throw{code:'stopped'};sf({state:'idle',reason:'completed'});return r}
   catch(e){if(e?.code==='stopped'||my!==tok)throw{code:'stopped'};last=e;log.push(how+': '+[e?.code,e?.model,e?.status,e?.detail].filter(Boolean).join(' '))}
  sf({state:'idle',reason:'upstream_error'});throw{code:last?.code||'silent',detail:log.join('; ').slice(0,400)}},
 async stop(){const was=stopCur;tok++;stopCur=null;was?.();if(syn&&(syn.speaking||syn.pending))syn.cancel();sf({state:'idle',reason:'stopped'})},
 online:f=>{net=f},retry:()=>{dead=!has;muted(false);good=null;limited=0},limited:()=>Date.now()-limited<6e5,log:()=>log.join('; '),
 onState:f=>sf=f,onPosition:f=>pf=f};

/* recorder: our own microphone capture, ends by itself after a pause */
const way=v=>{try{if(v===undefined)return localStorage.getItem('aiteacher.micway')!=='raw';localStorage.setItem('aiteacher.micway',v?'processed':'raw')}catch{return true}};
const recd=navigator.mediaDevices?.getUserMedia&&{on:false,soft:way(),
 // The same microphone can be opened with or without the computer's own sound processing, and on some computers one of the two is silent.
 // Try the way that worked last time; if nothing is heard, switch to the other one by itself and remember what worked.
 async start(o={}){
  if(recd.on)return null;recd.on=true;recd.halt=recd.drop=false;const total=o.noSpeech||16000,tries=[];
  try{for(const[i,[soft,device]]of[[recd.soft,o.device],[!recd.soft,o.device],[recd.soft,''],[!recd.soft,'']].entries()){
    if(i>1&&!o.device)break;let r;try{r=await recd.take({...o,soft,device,noSpeech:i?Math.max(8000,total-7000):7000})}catch(e){if(i===0||tries.length===0)throw e;break}
    r.soft=soft;tries.push(r);if(!r.silent){recd.soft=soft;way(soft);break}
    if(r.dropped||recd.halt||i===3)break;if(i===1&&!o.device)break;o.onSwitch?.(r)}
   const best=tries.at(-1);return best.silent?{...tries.reduce((a,b)=>b.snr>a.snr?b:a),dropped:best.dropped,tried:tries.length}:{...best,tried:tries.length}}
  finally{recd.on=false}},
 async take({auto=true,silence=1900,max=60000,noSpeech=12000,onLevel,device='',soft=false}={}){
  let st,ac;
  try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:soft,noiseSuppression:soft,autoGainControl:false,...(device?{deviceId:{ideal:device}}:{})}})}
  catch(e){throw{code:e.name==='NotAllowedError'?'nomicperm':e.name==='NotFoundError'?'nomic':'micbusy',detail:e.name}}
  try{ac=new AudioContext();await ac.resume();const src=ac.createMediaStreamSource(st),hp=ac.createBiquadFilter(),h2=ac.createBiquadFilter(),pr=ac.createScriptProcessor(4096,1,1),z=ac.createGain();z.gain.value=0;hp.type='highpass';hp.frequency.value=h2.frequency.value=105;h2.type='highpass';const ch=[];const hist=[];let low=1,top0=0,spoke=0,last=0,peak=0,t=0;const fr=4096/ac.sampleRate*1000;
   const why=await new Promise(res=>{const guard=setInterval(()=>{if(recd.halt||st.getTracks()[0].readyState!=='live')res('end')},120);const big=setTimeout(()=>res('end'),max+3000);recd.off=()=>{clearInterval(guard);clearTimeout(big)};
    pr.onaudioprocess=e=>{const d=new Float32Array(e.inputBuffer.getChannelData(0));ch.push(d);let q=0;for(const x of d)q+=x*x;const r=Math.sqrt(q/d.length);t+=fr;peak=Math.max(peak,r);onLevel?.(Math.min(1,Math.sqrt(r)*2.6));
     hist.push(r);if(hist.length>45)hist.shift();const floor=[...hist].sort((x,y)=>x-y)[Math.floor(hist.length*.2)],loud=r>Math.max(.0002,floor*1.9,top0*.09);low=floor;if(loud){top0=Math.max(top0*.995,r);spoke+=fr;last=t}
     if(t>max)res('end');else if(auto&&spoke>250&&t-last>silence)res('end');else if(spoke<=250&&(t>2200&&peak<.00004||auto&&t>noSpeech))res('silent')};
    src.connect(hp);hp.connect(h2);h2.connect(pr);pr.connect(z);z.connect(ac.destination)});
   recd.off();pr.onaudioprocess=null;const label=st.getTracks()[0].label;
   const out={peak,label,snr:peak/(low||1e-6),spoke,silent:why==='silent'||spoke<=250&&!(recd.halt&&t>600&&peak>.0001),dropped:recd.drop};if(out.dropped||!ch.length)return out;
   const n=ch.reduce((a,c)=>a+c.length,0),all=new Float32Array(n);let o=0;for(const c of ch){all.set(c,o);o+=c.length}
   const off=new OfflineAudioContext(1,Math.ceil(n/ac.sampleRate*16000),16000),b=off.createBuffer(1,n,ac.sampleRate);b.copyToChannel(all,0);const s=off.createBufferSource();s.buffer=b;s.connect(off.destination);s.start();const w=(await off.startRendering()).getChannelData(0);
   // make a quiet recording loud enough
   let top=0;for(const x of w)top=Math.max(top,Math.abs(x));const gain=top?Math.min(400,.8/top):1;for(let i=0;i<w.length;i++)w[i]*=gain;
   const v=new DataView(new ArrayBuffer(44+w.length*2)),str=(p,x)=>[...x].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));str(0,'RIFF');v.setUint32(4,36+w.length*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,w.length*2,true);
   for(let i=0;i<w.length;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,w[i]))*32767,true);
   const u=new Uint8Array(v.buffer);let a='';for(let i=0;i<u.length;i+=32768)a+=String.fromCharCode(...u.subarray(i,i+32768));out.wav=btoa(a);return out}
  finally{st.getTracks().forEach(t=>t.stop());ac?.close()}},
 stop(drop){recd.drop=!!drop;recd.halt=true}};
export {tts,recd,voices};if(syn)syn.getVoices();
