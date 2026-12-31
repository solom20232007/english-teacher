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
const ORDER=[/^gemini-3\.8-flash$/,/^gemini-flash-latest$/,/^gemini-[\d.]+-flash$/,/^gemini-[\d.]+-flash-lite$/,/^gemini-flash-lite-latest$/,/flash/];
const choose=(l,not=[])=>{for(const w of ORDER){const m=l.find(x=>w.test(x)&&!not.includes(x));if(m)return m}return null};

// one try with one model; the answer streams in
async function once(m,req,o){
 const ctl=new AbortController(),stop=()=>ctl.abort();o.signal?.addEventListener('abort',stop);let slow=false,tm,full='';const arm=ms=>{clearTimeout(tm);tm=setTimeout(()=>{slow=true;ctl.abort()},ms)};
 try{arm(30000);
  const tries=/^gemini-2/.test(m)?[{thinkingBudget:0},null]:[{thinkingLevel:'minimal'},{thinkingLevel:'low'},null];let i=think[m]??0,r;
  for(;;){const g={...req.generationConfig,...(tries[i]?{thinkingConfig:tries[i]}:{})};r=await send(`models/${m}:streamGenerateContent?alt=sse`,{...req,generationConfig:g},ctl.signal);
   if(r.ok){think[m]=i;break}const e=await readErr(r);if(e.code==='bad'&&i<tries.length-1){i++;continue}throw e}
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='',why='';
  for(;;){const{done,value}=await rd.read();if(value)arm(30000);buf+=done?dec.decode():dec.decode(value,{stream:true});const L=buf.split(/\r?\n/);buf=done?'':L.pop();const was=full;
   for(const l of L){if(!l.startsWith('data:'))continue;let j;try{j=JSON.parse(l.slice(5))}catch{continue}if(j.error)throw err('busy',{status:j.error.code,detail:String(j.error.message||'').slice(0,300)});
    const c=j.candidates?.[0];why=c?.finishReason||j.promptFeedback?.blockReason||why;for(const p of c?.content?.parts||[])if(p.text&&!p.thought)full+=p.text}
   if(full!==was&&full.trim())o.onText?.(full);if(done)break}
  if(!full.trim())throw err('empty',{detail:why});return full}
 catch(e){if(o.signal?.aborted)throw err('cancelled');if(slow){if(full.length>30)return full;throw err('slow',{model:m})}throw e?.code&&typeof e.code==='string'?{model:m,...e}:err('busy',{model:m,detail:String(e?.message||e)})}
 finally{clearTimeout(tm);o.signal?.removeEventListener('abort',stop)}}

// ask(system, turns, {audio, onText, signal}): turns are {me:true|false, t}
async function ask(system,turns,o={}){
 if(!key)throw err('setup');
 const c=turns.map(x=>({role:x.me?'user':'model',parts:[{text:x.t}]}));if(c[0]?.role==='model')c.unshift({role:'user',parts:[{text:'Hello!'}]});
 if(o.audio)c.at(-1).parts.push({inlineData:{mimeType:'audio/wav',data:o.audio}});
 const req={contents:c,generationConfig:{maxOutputTokens:4096}};if(system)req.systemInstruction={parts:[{text:system}]};
 if(!model){list??=await models();model=choose(list)||'gemini-flash-latest';ls.set(MODEL,model)}
 let m=active||model,first=null;const tried=[];
 for(let n=0;n<4;n++){tried.push(m);
  try{const t=await once(m,req,o);if(m!==(active||model)){active=m;ai.onSwitch?.(m)}return t}
  catch(e){first??=e;if(!['limit','busy','slow','model','empty'].includes(e.code))throw e;try{list??=await models()}catch{throw first}const nx=choose(list,tried);if(!nx)throw first;m=nx}}
 throw first}
const askJson=async(...a)=>{const t=await ask(...a);try{return JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1))}catch{throw err('empty',{detail:'unreadable answer'})}};
export const ai={ask,askJson,models:async()=>list??=await models(),has:()=>!!key,model:()=>active||model,
 async connect(k){k=k.trim();if(!k)throw err('setup');const l=await models(k),m=choose(l);if(!m)throw err('model');const old=[key,model,active,list];key=k;list=l;model=m;active='';
  try{await ask('',[{me:true,t:'Reply with one short friendly greeting.'}])}catch(e){if(e.code!=='limit'&&e.code!=='busy'&&e.code!=='slow'){[key,model,active,list]=old;throw e}}
  if(active)model=active;active='';ls.set(KEY,key);ls.set(MODEL,model);return model},
 use(m){model=m;active='';ls.set(MODEL,m)},forget(){key='';model='';active='';list=null;ls.set(KEY,'');ls.set(MODEL,'')}};
