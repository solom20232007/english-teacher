// Animates one still picture per teacher: mouth, eyelids, gaze, brows, head.
// Every landmark is in picture pixels (864 x 1152).
import {LipsyncEn} from './lipsync-en.js';
const W=864,H=1152;
const FACES={
 maya:{mouth:[431,441,59,.00517],chin:508,open:1,teeth:9,
  eyes:[[334,327,397,339,23,13],[464,341,531,327,25,11]],iris:[370,329,492,328,18.5],lid:[22,7],brow:[[360,274],[500,272]],
  head:[431,300,235,255],pivot:[431,560],focus:[431,330],lip:[.30,.07,.08]},
 adam:{mouth:[433.5,407,54,.00356],chin:488,open:.86,teeth:8,
  eyes:[[355,302,405,304,15,8],[458,304,508,301,15,8.5]],iris:[382,299.5,482,299,12],lid:[15,3],brow:[[375,264],[485,262]],
  head:[433,300,185,235],pivot:[433,540],focus:[433,320],lip:[.27,.07,.07]}};
const VS='attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const FS=`precision highp float;varying vec2 v;uniform sampler2D t;uniform vec4 crop,mouth,mv,e1,e2,iris,head,look;uniform vec2 h1,h2,lid,pivot,b1,b2;uniform vec3 turn,lipc;uniform float chin,blink,brow,teeth,ir,breath;
float bell(float x){return exp(-x*x);}
float ease(float a,float b,float x){return smoothstep(a,b,x);}
vec2 arcs(vec4 e,vec2 h,float x){float u=clamp((x-(e.x+e.z)*.5)/((e.z-e.x)*.5),-1.,1.);float p=pow(max(0.,1.-u*u),.6),b=mix(e.y,e.w,(u+1.)*.5);return vec2(b-h.x*p,b+h.y*p);}
vec2 eye(vec2 p,vec4 e,vec2 h,vec2 ic){
 if(p.x<=e.x||p.x>=e.z)return p;
 vec2 a=arcs(e,h,p.x);float U=a.x,B=a.y,N=U+blink*(B-U+3.5),Y=U-lid.x,K=lid.y;
 if(p.y>Y&&p.y<N&&blink>.001){return vec2(p.x,p.y>N-K?p.y-(N-U):Y+(p.y-Y)*(U-K-Y)/max(1.,N-K-Y));}
 if(p.y>=N&&p.y<B){float d=distance(p,ic+look.xy);float w=1.-ease(ir,ir+9.,d);float edge=ease(0.,3.,min(p.y-U,B-p.y));return p-look.xy*w*edge;}
 return p;}
void main(){
 vec2 p=crop.xy+vec2(v.x,1.-v.y)*crop.zw;
 // shoulders breathe
 p.y+=breath*ease(520.,700.,p.y);
 // head: small tilt and shift, strongest on the face, gone at the shoulders
 vec2 hd=(p-head.xy)/head.zw;float hw=(1.-ease(.72,1.45,length(hd)))*(1.-ease(chin-6.,chin+95.,p.y));
 float an=turn.z*hw;vec2 r=p-pivot;r=vec2(cos(an)*r.x+sin(an)*r.y,-sin(an)*r.x+cos(an)*r.y);p=pivot+r;
 float fw=max(0.,1.-dot(hd,hd)*1.5);p-=turn.xy*(hw*.45+fw*.55);
 // brows
 p.y+=brow*(bell(distance(p*vec2(.62,1.),b1*vec2(.62,1.))/20.)+bell(distance(p*vec2(.62,1.),b2*vec2(.62,1.))/20.));
 p=eye(p,e1,h1,iris.xy);p=eye(p,e2,h2,iris.zw);
 // mouth
 float xc=mouth.x,yc=mouth.y,O=mv.x,S=mv.y,F=mv.z;
 float w=bell((p.x-xc)/70.)*bell((p.y-yc)/34.);
 float x=xc+(p.x-xc)*(1.+(1./S-1.)*w),dx=x-xc;float y=p.y-F*mouth.w*min(dx*dx,mouth.z*mouth.z*1.2)*bell((p.y-yc)/30.)*(1.-ease(1.,1.7,abs(dx)/mouth.z));
 float L=yc-mouth.w*min(dx*dx,mouth.z*mouth.z*1.5);
 float u=dx/(mouth.z*.93),e=pow(max(0.,1.-u*u),.62);
 float up=O*.2*e,lo=O*.8*e,ya=L-up,yb=L+lo,J=O*.6*bell(dx/115.);
 vec2 q=vec2(x,y);vec4 c;
 if(y<=ya){q.y=y+up*(1.-ease(0.,26.,ya-y));}
 else if(y>=yb){float k=ease(0.,1.,(y-yb)/max(1.,chin+J-yb));float D=mix(lo,J,k)*(1.-ease(chin+J,chin+J+70.,y));q.y=y-D;}
 c=texture2D(t,q/vec2(${W}.,${H}.));
 float gap=yb-ya;
 if(gap>.8&&y>ya-1.&&y<yb+1.){
  float a=ease(-.8,.9,y-ya)*ease(-.8,.9,yb-y);
  vec3 m=mix(vec3(.23,.055,.06),vec3(.10,.02,.03),ease(0.,1.,(y-ya)/gap));
  // tongue
  float ty=(y-(yc+O*.8-1.))/(O*.42+1.),tx=dx/(mouth.z*.58);float tg=1.-ease(.75,1.05,length(vec2(tx,ty)));
  m=mix(m,vec3(.74,.33,.33)*(.72+.28*ease(-1.,0.,ty)),tg*ease(7.,15.,O));
  // upper teeth, one soft row
  float th=teeth*(1.-.35*u*u),td=y-ya;float tt=(1.-ease(th-1.2,th+.6,td))*(1.-ease(.80,.95,abs(u)));
  vec3 tc=vec3(.90,.87,.82)*(1.-.35*u*u)*(.72+.28*ease(0.,3.5,td));m=mix(m,tc,tt*ease(2.,6.,O)*mv.w);
  // shadow just inside the lips
  m*=.72+.28*ease(0.,3.,yb-y);
  c.rgb=mix(c.rgb,m,a);
 }
 gl_FragColor=vec4(c.rgb,1.);}`;

let box,cv,gl,U={},cur=null,want='',cache={},lost=false,lastT=0;
function init(el){
 box=el;cv=document.createElement('canvas');gl=cv.getContext('webgl',{antialias:false,alpha:false,preserveDrawingBuffer:false});if(!gl)throw Error('no webgl');
 const sh=(k,s)=>{const o=gl.createShader(k);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o};
 const build=()=>{cache={};const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'a');gl.vertexAttribPointer(gl.getAttribLocation(pr,'a'),2,gl.FLOAT,false,0,0);
  U=new Proxy({},{get:(o,k)=>o[k]??=gl.getUniformLocation(pr,k)})};
 build();cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});cv.addEventListener('webglcontextrestored',()=>{build();lost=false;if(want)load(want)});
 el.append(cv);new ResizeObserver(size).observe(el);size();
}
function size(){const d=Math.min(devicePixelRatio||1,1.5);cv.width=Math.max(1,box.clientWidth*d);cv.height=Math.max(1,box.clientHeight*d)}
async function load(name){
 want=name;const f=FACES[name];
 if(!cache[name]){const im=new Image();im.src='img/'+name+'.jpg';await im.decode();const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,im);
  for(const[k,v]of[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v);cache[name]=tx}
 if(want!==name)return;cur={f,tx:cache[name]};gl.bindTexture(gl.TEXTURE_2D,cur.tx);
}
// cover the stage, keeping the face in view
function crop(){const a=cv.width/cv.height,f=cur.f;let w=W-24,h=w/a;if(h>H-24){h=H-24;w=h*a}const wide=a>1.1;
 const cx=f.focus[0],cy=wide?f.focus[1]-10:Math.min(f.focus[1]+h*.12,H-12-h/2);
 return[Math.min(W-12-w,Math.max(12,cx-w/2)),Math.min(H-12-h,Math.max(12,cy-h/2)),w,h]}

const lip=new LipsyncEn();
//            open width flatten teeth
const SHAPE={aa:[25,.97,.35,.9],E:[16,1.03,.2,1],I:[10,1.07,.05,1],O:[21,.84,.6,.5],U:[11,.77,.7,.25],PP:[0,.97,.25,1],FF:[5,.99,.2,1],SS:[7,1.03,.12,1],TH:[9,1,.2,1],DD:[9,1,.2,1],kk:[12,1,.2,.9],nn:[8,1,.2,1],RR:[11,.86,.4,.7],CH:[11,.82,.4,.9]};
let plan={text:null,w:[]};
function planFor(text){if(plan.text===text)return plan.w;const w=[];for(const m of text.matchAll(/[A-Za-z0-9'’]+/g)){let v;const s=m[0].replace(/’/g,"'");try{v=lip.wordsToVisemes(/\d/.test(s)?lip.preProcessText(s):s)}catch{v={visemes:[],times:[],durations:[]}}
  const n=v.visemes.length,tot=n?v.times[n-1]+v.durations[n-1]:1;w.push({a:m.index,b:m.index+m[0].length,v:v.visemes.map((x,i)=>[x,v.times[i]/tot,(v.times[i]+v.durations[i])/tot])})}
 plan={text,w};return w}
const M={o:0,s:1,f:0,t:1,br:0,lx:0,ly:0,hx:0,hy:0,hz:0};let G={...M},blinkAt=1500,bl=0,look=0,headAt=0,nod=0;
function update(t,{mode,mood,say,cps=14,still}){
 if(!cur||lost||!cv.width)return;const dt=Math.min(.08,(t-lastT)/1000||.016);lastT=t;const k=r=>1-Math.exp(-dt*r),on=!!say;
 Object.assign(G,{o:0,s:1,f:mode==='think'?.25:0,t:1,br:mode==='listen'?2.5:mode==='think'?1.5:mood==='care'?2:0});
 if(say){const pos=(say.ms+performance.now()-say.at)/1000*cps,w=planFor(say.text).find(x=>pos>=x.a&&pos<x.b+.5);
  if(w){const f=(pos-w.a)/(w.b-w.a+.5),v=w.v.find(x=>f>=x[1]&&f<x[2]);if(v&&SHAPE[v[0]])[G.o,G.s,G.f,G.t]=SHAPE[v[0]]}
  // with a real sound level, the mouth closes when the voice is silent and opens more when it is loud
  if(say.amp!==undefined)G.o=say.amp<.07?0:(G.o||6)*Math.min(1.1,.45+say.amp);
  G.br+=1.2+Math.sin(t/470)*1.4}
 if(t>blinkAt){bl=1;blinkAt=t+(Math.random()<.12?320:2300+Math.random()*3400)}bl=Math.max(0,bl-dt*5.2);
 if(t>look){look=t+900+Math.random()*2200;const r=mode==='listen'?.5:1.6;G.lx=(Math.random()-.5)*2*r;G.ly=(Math.random()-.5)*r;if(mode==='think'){G.lx=3.6;G.ly=-3}}
 if(t>headAt){headAt=t+(on?600+Math.random()*900:1900+Math.random()*2500);const a=on?1:.55;G.hx=(Math.random()-.5)*9*a;G.hy=(Math.random()-.5)*6*a;G.hz=(Math.random()-.5)*.045*a;if(mode==='listen'){G.hz=.022;if(Math.random()<.5)nod=1}if(mode==='think'){G.hx=5;G.hy=-3}}
 nod=Math.max(0,nod-dt*1.4);
 M.o+=(G.o*cur.f.open-M.o)*k(24);M.s+=(G.s-M.s)*k(18);M.f+=(G.f-M.f)*k(14);M.t+=(G.t-M.t)*k(14);M.br+=(G.br-M.br)*k(7);M.lx+=(G.lx-M.lx)*k(26);M.ly+=(G.ly-M.ly)*k(26);for(const n of['hx','hy','hz'])M[n]+=(G[n]-M[n])*k(3);
 const mv=still?0:1;draw({open:M.o,wide:M.s,flat:M.f,teeth:M.t,blink:Math.sin(Math.min(1,bl)*Math.PI),brow:M.br,look:[M.lx,M.ly],head:[(M.hx+Math.sin(t/2300)*1.2)*mv,(M.hy+Math.sin(nod*Math.PI*2)*5*Math.min(1,nod*2))*mv,(M.hz+Math.sin(t/2900)*.004)*mv],breath:Math.sin(t/1500)*1.6*mv});
}
function draw(s){
 const f=cur.f,[a,b]=f.eyes,sc=f.iris[4]/18.5;gl.viewport(0,0,cv.width,cv.height);
 gl.uniform4f(U.crop,...crop());gl.uniform4f(U.mouth,...f.mouth);gl.uniform4f(U.mv,s.open,s.wide,s.flat,s.teeth);
 gl.uniform4f(U.e1,...a.slice(0,4));gl.uniform2f(U.h1,a[4],a[5]);gl.uniform4f(U.e2,...b.slice(0,4));gl.uniform2f(U.h2,b[4],b[5]);
 gl.uniform4f(U.iris,...f.iris.slice(0,4));gl.uniform1f(U.ir,f.iris[4]);gl.uniform4f(U.look,s.look[0]*sc,s.look[1]*sc,0,0);gl.uniform2f(U.lid,...f.lid);gl.uniform1f(U.blink,s.blink);
 gl.uniform4f(U.head,...f.head);gl.uniform2f(U.pivot,...f.pivot);gl.uniform3f(U.turn,...s.head);gl.uniform1f(U.chin,f.chin);gl.uniform1f(U.brow,s.brow);gl.uniform2f(U.b1,...f.brow[0]);gl.uniform2f(U.b2,...f.brow[1]);gl.uniform1f(U.teeth,f.teeth);gl.uniform1f(U.breath,s.breath);
 gl.drawArrays(gl.TRIANGLES,0,3);
}
export const face={init,load,update,draw,shape:SHAPE,ready:()=>!!cur};
