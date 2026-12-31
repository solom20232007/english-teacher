// Talks to Google Gemini straight from this browser. The key stays in this browser's storage.
const ROOT='https://generativelanguage.googleapis.com/v1beta/',KEY='aiteacher.key',MODEL='aiteacher.model';
const ls={get:k=>{try{return localStorage.getItem(k)||''}catch{return ''}},set:(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch{}}};
let key=ls.get(KEY),model=ls.get(MODEL),active='',list=null;const think={};
const SKIP=/embed|tts|image|audio|live|veo|imagen|lyria|aqa|banana|robotics|computer|research|gemma|learnlm/i;
const err=(code,o={})=>({code,...o});
const readErr=async r=>{let j={};try{j=await r.json()}catch{}if(Array.isArray(j))j=j[0]||{};const m=String(j.error?.message||''),bad=/API.?key/i.test(m)&&r.status<404;
 return err(bad||r.status===401||r.status===403?'key':r.status===429?'limit':r.status===404?'model':r.status>=500?'busy':'bad',{status:r.status,detail:m.slice(0,300)})};
const send=async(path,body,signal,k=key)=>{try{return await fetch(ROOT+path,{method:body?'POST':'GET',signal,headers:{'x-goog-api-key':k,...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body),referrerPolicy:'strict-origin-when-cross-origin'})}catch(e){if(signal?.aborted)throw e;throw err('offline')}};
async function models(k=key){const r=await send('models?pageSize=1000',null,null,k);if(!r.ok)throw await readErr(r);const j=await r.json();
 return(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/','')).filter(m=>/^gemini/.test(m)&&!SKIP.test(m)).sort().reverse()}
const ORDER=[/^gemini-3\.8-flash$/,/^gemini-[\d.]+-flash-lite$/,/^gemini-[\d.]+-flash$/,/^gemini-flash-latest$/,/^gemini-flash-lite-latest$/,/flash/];
const choose=(l,not=[])=>{for(const w of ORDER){const m=l.find(x=>w.test(x)&&!not.includes(x));if(m)return m}return null};

const nap=ms=>new Promise(r=>setTimeout(r,ms));
// Some networks cut answers that arrive piece by piece. Then ask for the whole answer at once, and remember that.
let plain=false,trace=[];
async function once(m,req,o){
 if(plain)return attempt(m,req,o,true);
 try{return await attempt(m,req,o,false)}
 catch(e){if(e.code!=='offline'&&e.code!=='cut')throw e;await nap(700);if(o.signal?.aborted)throw err('cancelled');
  const t=await attempt(m,req,o,true);plain=true;return t}}
// one try with one model
async function attempt(m,req,o,whole){
 const ctl=new AbortController(),stop=()=>ctl.abort();o.signal?.addEventListener('abort',stop);let slow=false,tm,full='';const arm=ms=>{clearTimeout(tm);tm=setTimeout(()=>{slow=true;ctl.abort()},ms)};
 try{arm(60000);
  const tries=/^gemini-2/.test(m)?[{thinkingBudget:0},null]:[{thinkingLevel:'minimal'},{thinkingLevel:'low'},null];let i=think[m]??0,r;
  for(;;){const g={...req.generationConfig,...(tries[i]?{thinkingConfig:tries[i]}:{})};r=await send(`models/${m}:${whole?'generateContent':'streamGenerateContent?alt=sse'}`,{...req,generationConfig:g},ctl.signal);
   if(r.ok){think[m]=i;break}const e=await readErr(r);if(e.code==='bad'&&i<tries.length-1){i++;continue}throw e}
  if(whole){const j=await r.json(),c=j.candidates?.[0];for(const p of c?.content?.parts||[])if(p.text&&!p.thought)full+=p.text;if(!full.trim())throw err('empty',{detail:c?.finishReason||j.promptFeedback?.blockReason||''});o.onText?.(full);return full}
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='',why='';
  for(;;){const{done,value}=await rd.read();if(value)arm(60000);buf+=done?dec.decode():dec.decode(value,{stream:true});const L=buf.split(/\r?\n/);buf=done?'':L.pop();const was=full;
   for(const l of L){if(!l.startsWith('data:'))continue;let j;try{j=JSON.parse(l.slice(5))}catch{continue}if(j.error)throw err('busy',{status:j.error.code,detail:String(j.error.message||'').slice(0,300)});
    const c=j.candidates?.[0];why=c?.finishReason||j.promptFeedback?.blockReason||why;for(const p of c?.content?.parts||[])if(p.text&&!p.thought)full+=p.text}
   if(full!==was&&full.trim())o.onText?.(full);if(done)break}
  if(!full.trim())throw err('empty',{detail:why});return full}
 catch(e){if(o.signal?.aborted)throw err('cancelled');if(slow){if(full.length>30)return full;throw err('slow',{model:m})}throw e?.code&&typeof e.code==='string'?{model:m,...e}:err('cut',{model:m,detail:String(e?.message||e)})}
 finally{clearTimeout(tm);o.signal?.removeEventListener('abort',stop)}}

// ask(system, turns, {audio, onText, signal}): turns are {me:true|false, t}
// English only: drop any Arabic letters the model writes by mistake
const AR=/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]+(?:[ \t]+[\u0600-\u06FF]+)*[ \t]*/g,english=s=>s.replace(AR,'');
async function ask(system,turns,o={}){
 if(!key)throw err('setup');
 const c=turns.map(x=>({role:x.me?'user':'model',parts:[{text:x.t}]}));if(c[0]?.role==='model')c.unshift({role:'user',parts:[{text:'Hello!'}]});
 if(o.audio)c.at(-1).parts.push({inlineData:{mimeType:'audio/wav',data:o.audio}});
 const req={contents:c,generationConfig:{maxOutputTokens:4096}};if(system)req.systemInstruction={parts:[{text:system}]};
 if(!model){list??=await models();model=choose(list)||'gemini-flash-latest';ls.set(MODEL,model)}
 // Start with the model that worked last. If it is slow to begin, or fails, start another one beside it. The first to answer wins.
 return new Promise((done,fail)=>{
  const t0=performance.now(),sec=()=>((performance.now()-t0)/1000).toFixed(1)+'s',tried=[],live=new Map();let won=null,over=false,first=null,tm,starting=false;trace=[];
  const finish=(f,x)=>{if(over)return;over=true;clearTimeout(tm);o.signal?.removeEventListener('abort',stop);for(const c of live.values())c.abort();f(x)};
  const stop=()=>finish(fail,err('cancelled'));if(o.signal?.aborted)return stop();o.signal?.addEventListener('abort',stop);
  const next=async()=>{clearTimeout(tm);if(over||won||starting||tried.length>=4)return check();starting=true;
   let m=tried.length?null:active||model;if(!m){try{list??=await models()}catch{}m=choose(list||[],tried)}starting=false;if(over||won)return;if(!m)return check();
   tried.push(m);const c=new AbortController();live.set(m,c);tm=setTimeout(next,o.audio?8000:6000);
   once(m,req,{signal:c.signal,onText:t=>{if(over||won&&won!==m)return;if(!won){won=m;clearTimeout(tm);trace.push(m+' started '+sec());for(const[k,x]of live)if(k!==m){x.abort();trace.push(k+' too slow')}}o.onText?.(english(t))}})
   .then(t=>{if(over||won&&won!==m)return;if(m!==(active||model)){active=m;ai.onSwitch?.(m)}if(tried[0]!==m||active){model=m;active='';ls.set(MODEL,m)}finish(done,english(t))},
    e=>{live.delete(m);if(over||won&&won!==m)return;trace.push(m+' '+e.code+' '+sec());first??=e;if(['key','setup','bad'].includes(e.code)&&!live.size)return finish(fail,e);if(won===m)won=null;next()})};
  const check=async()=>{if(over||won||starting||live.size)return;const e=first||err('model');
   if(e.code!=='offline'&&e.code!=='cut')return finish(fail,e);
   try{list=await models();finish(fail,{...e,code:'cut',detail:'Google is reachable, but this request was cut. '+(e.detail||'')})}catch(x){finish(fail,{...e,code:navigator.onLine===false?'offline':'network',detail:'models list: '+(x.code||'failed')})}};
  next()})}
const askJson=async(...a)=>{const t=await ask(...a);try{return JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1))}catch{throw err('empty',{detail:'unreadable answer'})}};
// Gemini's own voice: text in, WAV out. Newer models use "interactions", older ones "generateContent".
const TTS=['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts','gemini-3.1-flash-tts-preview'];let ttsAt=0;
const b64=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
const wav=u=>{if(u[0]===82&&u[1]===73&&u[2]===70)return new Blob([u],{type:'audio/wav'});const h=new DataView(new ArrayBuffer(44)),t=(p,x)=>[...x].forEach((c,i)=>h.setUint8(p+i,c.charCodeAt(0)));t(0,'RIFF');h.setUint32(4,36+u.length,true);t(8,'WAVEfmt ');h.setUint32(16,16,true);h.setUint16(20,1,true);h.setUint16(22,1,true);h.setUint32(24,24000,true);h.setUint32(28,48000,true);h.setUint16(32,2,true);h.setUint16(34,16,true);t(36,'data');h.setUint32(40,u.length,true);return new Blob([h,u],{type:'audio/wav'})};
const sound=x=>{if(!x||typeof x!=='object')return null;if(typeof x.data==='string'&&x.data.length>200&&(x.type==='audio'||/^audio/.test(x.mimeType||x.mime_type||'')))return x.data;for(const v of Object.values(x)){const d=sound(v);if(d)return d}return null};
const STYLE=r=>r<=.72?'speaking very slowly and clearly, warm and patient':r<.95?'speaking a little slowly and clearly, warm and friendly':r>1.05?'friendly and lively, a little fast':'warm and friendly, natural conversational pace';
const join=a=>{const o=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){o.set(x,p);p+=x.length}return o};
// reads the streamed answer and hands over sound as it arrives
async function voiceStream(m,body,ctl,onPcm,arm){
 const res=await send('interactions',{...body,stream:true},ctl.signal);if(!res.ok)throw await readErr(res);
 const rd=res.body.getReader(),dec=new TextDecoder(),all=[];let buf='',whole=null,odd=null;
 for(;;){const{done,value}=await rd.read();if(value)arm();buf+=done?dec.decode():dec.decode(value,{stream:true});const L=buf.split(/\r?\n/);buf=done?'':L.pop();
  for(const l of L){const t=l.startsWith('data:')?l.slice(5).trim():l.trim();if(t[0]!=='{')continue;let x;try{x=JSON.parse(t)}catch{continue}if(x.error)throw err('busy',{detail:String(x.error.message||'').slice(0,200)});
   const d=x.delta;if(d&&typeof d.data==='string'&&(d.type==='audio'||/^audio/.test(d.mime_type||''))){let u=b64(d.data);if(!all.length&&u[0]===82&&u[1]===73&&u[2]===70)u=u.slice(44);if(odd!==null){u=join([Uint8Array.of(odd),u]);odd=null}if(u.length%2){odd=u[u.length-1];u=u.slice(0,-1)}if(u.length){all.push(u);onPcm?.(u)}}
   else whole??=sound(x)}
  if(done)break}
 if(all.length)return wav(join(all));if(whole)return wav(b64(whole));throw err('empty',{detail:'no audio'})}
async function voice(text,name,{rate=1,onPcm,signal}={}){
 if(!key)throw err('setup');let first=null;
 for(;ttsAt<TTS.length;ttsAt++){const m=TTS[ttsAt],base={model:m,input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style:STYLE(rate)}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:name}]}},plainText={...base,input:[{type:'user_input',content:[{type:'text',text}]}]};
  for(const how of['stream','plain','old']){const ctl=new AbortController();let tm,got=false;const arm=()=>{clearTimeout(tm);tm=setTimeout(()=>ctl.abort(),12000)},stop=()=>ctl.abort();signal?.addEventListener('abort',stop);arm();
   try{if(how==='stream')return await voiceStream(m,base,ctl,u=>{got=true;onPcm?.(u)},arm);
    const res=await send(how==='old'?`models/${m}:generateContent`:'interactions',how==='old'?{contents:[{parts:[{text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:name}}}}}:plainText,ctl.signal);
    if(!res.ok)throw await readErr(res);const d=sound(await res.json());if(!d)throw err('empty',{detail:'no audio'});return wav(b64(d))}
   catch(e){if(signal?.aborted)throw err('cancelled');const x=e?.code&&typeof e.code==='string'?{model:m,...e}:err(ctl.signal.aborted?'slow':'cut',{model:m});first??=x;if(got||x.code==='key')throw{...x,got};if(x.code==='slow'){ttsAt=(ttsAt+1)%TTS.length;throw x}if(!['bad','model','empty','cut','offline'].includes(x.code))break}
   finally{clearTimeout(tm);signal?.removeEventListener('abort',stop)}}}
 ttsAt=0;throw first}
export const ai={voice,ask,askJson,models:async()=>list??=await models(),has:()=>!!key,model:()=>active||model,trace:()=>trace.join(', '),
 async connect(k){k=k.trim();if(!k)throw err('setup');const l=await models(k),m=choose(l);if(!m)throw err('model');const old=[key,model,active,list];key=k;list=l;model=m;active='';
  try{await ask('',[{me:true,t:'Reply with one short friendly greeting.'}])}catch(e){if(e.code!=='limit'&&e.code!=='busy'&&e.code!=='slow'){[key,model,active,list]=old;throw e}}
  if(active)model=active;active='';ls.set(KEY,key);ls.set(MODEL,model);return model},
 use(m){model=m;active='';ls.set(MODEL,m)},forget(){key='';model='';active='';list=null;ls.set(KEY,'');ls.set(MODEL,'')}};
