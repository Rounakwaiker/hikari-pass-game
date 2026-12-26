const canvas=document.querySelector('#view'), gl=canvas.getContext('webgl',{antialias:true,alpha:true});
if(!gl){document.querySelector('#error').hidden=false;throw Error('WebGL unavailable')}
const $=id=>document.getElementById(id), PI=Math.PI, TAU=PI*2;
const sin=Math.sin,cos=Math.cos,abs=Math.abs,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,k)=>a.map(v=>v*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1)), dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
let seed=2371;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const prog=gl.createProgram();
gl.attachShader(prog,shader(gl.VERTEX_SHADER,`
attribute vec3 p,n,c; attribute float shiny;
uniform mat4 vp, model; varying vec3 world,normal,col; varying float gloss;
void main(){vec4 w=model*vec4(p,1.);world=w.xyz;normal=mat3(model)*n;col=c;gloss=shiny;gl_Position=vp*w;}`));
gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,`
precision highp float; varying vec3 world,normal,col; varying float gloss;
uniform vec3 eye;
void main(){vec3 N=normalize(normal);vec3 L=normalize(vec3(-.48,.58,-.65));vec3 V=normalize(eye-world);
float d=max(dot(N,L),0.);float spec=pow(max(dot(N,normalize(L+V)),0.),mix(12.,100.,gloss))*gloss;
float grain=fract(sin(dot(floor(world.xz*18.),vec2(12.9898,78.233)))*43758.5453);
vec3 surface=col*(1.+(grain-.5)*.10*gloss);
vec3 lit=surface*(vec3(.38,.43,.51)+vec3(.85,.66,.44)*d)+vec3(1.,.74,.48)*spec*.85;
float fog=1.-exp(-length(eye-world)*.0019);lit=mix(lit,vec3(.91,.70,.52),min(fog,.94));
gl_FragColor=vec4(lit,1.);}`));
gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
const attrs=['p','n','c','shiny'].map(x=>gl.getAttribLocation(prog,x)), U=Object.fromEntries(['vp','model','eye'].map(x=>[x,gl.getUniformLocation(prog,x)]));
const identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const rgb=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];
class Mesh{
 constructor(){this.v=[]}
 tri(a,b,c,color,g=0){let n=norm(cross(sub(b,a),sub(c,a))),co=Array.isArray(color)?color:rgb(color);for(let p of [a,b,c])this.v.push(...p,...n,...co,g)}
 quad(a,b,c,d,col,g=0){this.tri(a,b,c,col,g);this.tri(a,c,d,col,g)}
 box(x,y,z,w,h,d,col,g=0){let a=[x-w/2,y-h/2,z-d/2],b=[x+w/2,y+h/2,z+d/2];
 let p=[[a[0],a[1],a[2]],[b[0],a[1],a[2]],[b[0],b[1],a[2]],[a[0],b[1],a[2]],[a[0],a[1],b[2]],[b[0],a[1],b[2]],[b[0],b[1],b[2]],[a[0],b[1],b[2]]];
 for(let f of [[1,0,3,2],[4,5,6,7],[0,4,7,3],[5,1,2,6],[3,7,6,2],[0,1,5,4]])this.quad(...f.map(i=>p[i]),col,g)}
 upload(){let b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(this.v),gl.STATIC_DRAW);return {b,count:this.v.length/10}}
}
function draw(mesh,model=identity){gl.uniformMatrix4fv(U.model,false,model);gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b);let offsets=[0,3,6,9],sizes=[3,3,3,1];attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,sizes[i],gl.FLOAT,false,40,offsets[i]*4)});gl.drawArrays(gl.TRIANGLES,0,mesh.count)}
function track(t){return [200*sin(t)+38*sin(3*t),12+8*sin(2*t)+3*cos(3*t),150*cos(t)+22*sin(2*t)]}
function frame(t){let p=track(t),f=norm(sub(track(t+.001),track(t-.001)));f=norm([f[0],0,f[2]]);return {p,f,r:[f[2],0,-f[0]]}}
function at(t,side=0,height=0){let {p,r}=frame(t);return add(add(p,mul(r,side)),[0,height,0])}
function strip(m,t,u,l,r,h,col,g=0){m.quad(at(t,l,h),at(u,l,h),at(u,r,h),at(t,r,h),col,g)}
const world=new Mesh();
// Rolling valley floor
for(let x=-650;x<650;x+=20)for(let z=-650;z<650;z+=20){
 let H=(a,b)=>-12+2*sin(a*.026)*cos(b*.025);
 let p=(a,b)=>[a,H(a,b),b];
 world.quad(p(x,z),p(x,z+20),p(x+20,z+20),p(x+20,z),[.23+rand()*.025,.29+rand()*.03,.20]);
}
// Layered mountain silhouettes
function mountain(x,z,r,h,col){
 let rings=[];const N=11;
 for(let j=0;j<4;j++){let ring=[];for(let i=0;i<N;i++){let a=i*TAU/N,rad=r*[1,.76,.40,.03][j]*(.82+rand()*.32);
 ring.push([x+cos(a)*rad+j*r*.045,-16+[0,.36,.72,1][j]*h+(j===0?0:(rand()-.5)*h*.10),z+sin(a)*rad]);}rings.push(ring)}
 for(let j=0;j<3;j++)for(let i=0;i<N;i++){let k=(i+1)%N;world.quad(rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i],col)}
}
for(let i=0;i<34;i++){let a=i*TAU/34,r=450+rand()*220;mountain(sin(a)*r,cos(a)*r,95+rand()*95,65+rand()*130,0x676953)}
for(let i=0;i<17;i++){let a=i*TAU/17,r=320+rand()*55;mountain(sin(a)*r,cos(a)*r,48+rand()*42,32+rand()*65,0x526047)}
// Road and raised shoulders
const N=640;
for(let i=0;i<N;i++){
 let t=i*TAU/N,u=(i+1)*TAU/N;
 strip(world,t,u,-12,12,0,0x42444a,.62);
 strip(world,t,u,-12.8,-12,.015,0x77716a,.15);strip(world,t,u,12,12.8,.015,0x77716a,.15);
 strip(world,t,u,-11.7,-11.48,.035,0xe2d8be,.18);strip(world,t,u,11.48,11.7,.035,0xe2d8be,.18);
 if(i%8<4)for(let s of [-5.7,0,5.7])strip(world,t,u,s-.075,s+.075,.04,0xd9d0b8,.2);
 // Sloped stone embankments connect the elevated road to the valley.
 for(let s of [-1,1]){
  world.quad(at(t,s*12.8,-.04),at(u,s*12.8,-.04),at(u,s*21,-25),at(t,s*21,-25),0x68675a);
 }
 // guardrail beams
 for(let s of [-12.5,12.5]){
  for(let h of [.62,.96])world.quad(at(t,s,h),at(u,s,h),at(u,s,h+.16),at(t,s,h+.16),0x9b9c94,.55);
  if(i%3===0){let p=at(t,s,.47);world.box(...p,.14,1.18,.14,0x696d6c,.3)}
 }
 if(i%18===0){let p=at(t,13.2,3.5);world.box(...p,.19,7,.19,0x5d6062,.3);
 let q=at(t,12.3,7);world.box(...q,2.2,.18,.25,0x888781,.3);world.box(...at(t,11.5,6.92),.8,.14,.4,0xffd29a,.5)}
 if(i%64===0){let p=at(t,-13.5,1.4);world.box(...p,1.4,.8,.18,0xe29e49)}
}
// Trees placed away from road
function tree(x,z,pink){
 let y=-12+2*sin(x*.026)*cos(z*.025),h=5+rand()*8;
 world.box(x,y+h*.28,z,.45,h*.56,.45,0x655044);
 if(pink){
  for(let k=0;k<3;k++){let xx=x+(rand()-.5)*3,zz=z+(rand()-.5)*3,yy=y+h*(.65+k*.12),r=2+rand()*1.6;
   let top=[xx,yy+r*.65,zz],bot=[xx,yy-r*.5,zz];
   for(let j=0;j<6;j++){let a=j*TAU/6,b=(j+1)*TAU/6,A=[xx+cos(a)*r,yy,zz+sin(a)*r],B=[xx+cos(b)*r,yy,zz+sin(b)*r];world.tri(A,B,top,k===1?0xe9a4ae:0xd58b99);world.tri(B,A,bot,0xb97686)}
  }
 }else for(let k=0;k<3;k++){
 let yy=y+h*(.32+k*.19),r=h*(.29-k*.045),top=[x,yy+h*.43,z];
 for(let j=0;j<6;j++){let a=j*TAU/6,b=(j+1)*TAU/6;world.tri([x+cos(a)*r,yy,z+sin(a)*r],[x+cos(b)*r,yy,z+sin(b)*r],top, k===1?0x395c43:0x42694b)}
 }
}
for(let i=0;i<1100;i++){let x=(rand()-.5)*820,z=(rand()-.5)*690;
 let near=Infinity;for(let j=0;j<64;j++){let p=track(j*TAU/64);near=Math.min(near,Math.hypot(x-p[0],z-p[2]))}
 if(near>22)tree(x,z,rand()<.24&&near<110)
}
// Overhead start and sector markers follow the road orientation.
for(let gate=0;gate<8;gate++){
 let t=gate*TAU/8;
 for(let s of [-13,13])world.box(...at(t,s,4),.45,8,.45,0x42454a);
 function gateBeam(l,r,b,h,col){
  let a=at(t,l,b),B=at(t,r,b),C=at(t,r,b+h),D=at(t,l,b+h);
  world.quad(a,B,C,D,col,.35);
  let f=frame(t).f,off=mul(f,.5);
  world.quad(D,C,add(C,off),add(D,off),col,.35);
  world.quad(add(B,off),add(a,off),add(D,off),add(C,off),col,.35);
 }
 gateBeam(-13,13,7.6,.7,0x252d36);
 for(let s=-11;s<11;s+=2)gateBeam(s,s+.7,7.72,.28,gate===0?0xf4a55e:0xe3c58f);
 if(gate===0)for(let s=-11;s<11;s+=2)strip(world,0,.003,s,s+1,.06,0xe7dac1);
}
// Spatial batches allow distant and off-screen scenery to be skipped.
const chunks=new Map();
for(let i=0;i<world.v.length;i+=30){
 let v=world.v, x=(v[i]+v[i+10]+v[i+20])/3,z=(v[i+2]+v[i+12]+v[i+22])/3;
 let key=Math.floor(x/100)+','+Math.floor(z/100);
 if(!chunks.has(key))chunks.set(key,{mesh:new Mesh(),x:(Math.floor(x/100)+.5)*100,z:(Math.floor(z/100)+.5)*100});
 let a=chunks.get(key).mesh.v;for(let j=0;j<30;j++)a.push(v[i+j]);
}
const scenery=[...chunks.values()].map(q=>({mesh:q.mesh.upload(),center:[q.x,30,q.z]}));
chunks.clear();world.v=[];
function car(color){
 let m=new Mesh();
 // Sculpted low body, front at +Z
 let sections=[[-2.35,.84,.46,.74],[-1.7,1.02,.38,.95],[-.5,1.02,.36,.92],[.8,.98,.36,.83],[1.85,.90,.4,.69],[2.32,.72,.46,.61]];
 let rings=sections.map(([z,w,lo,hi])=>[[-w,lo,z],[-w,hi-.15,z],[-w*.78,hi,z],[w*.78,hi,z],[w,hi-.15,z],[w,lo,z]]);
 for(let i=0;i<rings.length-1;i++)for(let j=0;j<5;j++)m.quad(rings[i][j],rings[i+1][j],rings[i+1][j+1],rings[i][j+1],color,.82);
 for(let k of [0,rings.length-1])for(let j=1;j<5;j++)m.tri(rings[k][0],rings[k][j],rings[k][j+1],color,.6);
 let base=[[-.78,.89,-1.26],[.78,.89,-1.26],[.72,.86,.9],[-.72,.86,.9]];
 let roof=[[-.60,1.45,-.85],[.60,1.45,-.85],[.53,1.42,.18],[-.53,1.42,.18]];
 m.quad(...roof,color,.9);
 for(let j=0;j<4;j++){let k=(j+1)%4;m.quad(base[j],base[k],roof[k],roof[j],0x263c4a,.92)}
 for(let s of [-1,1]){
  m.box(s*.94,.86,.25,.23,.13,.32,color,.7);
  m.box(s*.76,.63,2.28,.32,.12,.10,0xffe8c2,.6);
  m.box(s*.59,.70,-2.36,.46,.13,.08,0xff4436,.5);
  m.box(s*.94,.40,0,.12,.10,2.7,0x24262a,.4);
  for(let z of [-1.48,1.43]){
   let x=s*.94,y=.43,r=.43;
   for(let j=0;j<12;j++){let a=j*TAU/12,b=(j+1)*TAU/12;
    let P=(xx,ang,rad)=>[xx,y+cos(ang)*rad,z+sin(ang)*rad];
    m.quad(P(x-s*.15,a,r),P(x+s*.13,a,r),P(x+s*.13,b,r),P(x-s*.15,b,r),0x202226,.15);
    m.tri([x+s*.135,y,z],P(x+s*.135,a,r*.65),P(x+s*.135,b,r*.65),j%2?0x666c70:0xaeb3b3,.65);
   }
  }
 }
 m.box(0,1.00,-2.02,1.95,.07,.32,0x25292e,.55);
 for(let s of [-.62,.62])m.box(s,.86,-2.02,.07,.26,.10,0x25292e);
 m.box(0,.46,-2.37,1.25,.12,.08,0x24282b);
 return m.upload()
}
const carMeshes=[0xe46b39,0x469dc3,0xd6b44f,0x8f75bc,0xc5c9c8,0x64ad86].map(car);
function transform(pos,forward,roll=0,pitch=0){
 let f=norm(forward),r=norm([f[2],0,-f[0]]),up=norm(cross(f,r));
 let R=add(mul(r,cos(roll)),mul(up,sin(roll))),Y=add(mul(up,cos(roll)),mul(r,-sin(roll)));
 let F=add(mul(f,cos(pitch)),mul(Y,sin(pitch)));Y=norm(cross(F,R));
 return new Float32Array([...R,0,...Y,0,...F,0,...pos,1])
}
const damageMesh=(()=>{let m=new Mesh();for(let i=0;i<24;i++){
 let x=(rand()-.5)*1.3,z=-2.39+rand()*.1,y=.5+rand()*.28;
 m.tri([x,y,z],[x+.10+rand()*.2,y+.02,z],[x+.04,y+.035,z],0x9b9188)
}return m.upload()})();
function matmul(a,b){let o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o}
function view(eye,target){
 let z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
 return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])
}
function projection(fov,aspect){let f=1/Math.tan(fov/2),n=.12,far=1500;return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0])}
// Arc-length lookup keeps speed consistent through bends.
let lengths=[0],total=0,prev=track(0);
for(let i=1;i<=2048;i++){let p=track(i*TAU/2048);total+=Math.hypot(...sub(p,prev));lengths.push(total);prev=p}
function angle(distance){let d=((distance%total)+total)%total,lo=0,hi=2048;while(hi-lo>1){let mid=(lo+hi)>>1;if(lengths[mid]>d)hi=mid;else lo=mid}return (lo+(d-lengths[lo])/(lengths[hi]-lengths[lo]))*TAU/2048}
const keys=new Set(), cameras=['CHASE','HOOD','CINEMATIC'];
let mode='menu',cam=0,cars=[],elapsed=0,countdown=0,nitro=1,drift=0,charge=0,damage=0,shake=0,slow=0,particles=[],marks=[],lastMark=0,clock=0,prevTime=0,finishPos=0;
function reset(){
 cars=Array.from({length:6},(_,i)=>({d: -Math.floor((i+1)/2)*5,side:i===0?0:(i%2?1:-1)*3.1,v:0,lat:0,steer:0,damage:0,skill:20+i*2.6,done:false,time:0,checkpoint:0}));
 elapsed=0;countdown=3.6;nitro=1;drift=0;charge=0;damage=0;shake=0;slow=0;particles=[];marks=[];finishPos=0;keys.clear();mode='count';$('panel').hidden=true;$('result').textContent='';
}
function panel(kind){
 $('panel').hidden=false;
 let title=$('panel').querySelector('h1'),desc=$('panel').querySelector('p'),tag=$('panel').querySelector('.eyebrow'),tags=$('panel').querySelector('.tags');
 if(kind==='pause'){title.innerHTML='RACE<br><span>PAUSED</span>';desc.textContent='Your race is on hold.';tag.innerHTML='<i></i> SESSION PAUSED';$('primary').textContent='Resume race →';$('restart').hidden=false;tags.hidden=true}
 if(kind==='finish'){title.innerHTML='RACE<br><span>FINISHED</span>';desc.textContent='Position '+finishPos+' of 6';tag.innerHTML='<i></i> HAKONE CIRCUIT';$('primary').textContent='Race again →';$('restart').hidden=false;tags.hidden=true;$('result').textContent='Race time  '+format(elapsed)}
}
function pause(){if(mode==='race'||mode==='count'){mode='pause';keys.clear();panel('pause')}else if(mode==='pause'){mode=countdown>0?'count':'race';$('panel').hidden=true}}
$('primary').onclick=()=>{if(mode==='pause')pause();else reset()};
$('restart').onclick=reset;$('pause').onclick=pause;
function camera(){cam=(cam+1)%3;$('camera').textContent='CAM 0'+(cam+1)+' · '+cameras[cam]}
$('camera').onclick=camera;
addEventListener('keydown',e=>{
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'].includes(e.code))e.preventDefault();
 if(e.repeat){keys.add(e.code);return}
 if(e.code==='KeyR'){reset();return}
 if(e.code==='Escape'){pause();return}
 if(e.code==='KeyC'){camera();return}
 if(e.code==='Enter'&&mode==='menu'){reset();return}
 keys.add(e.code)
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();if(mode==='race'||mode==='count')pause()});
const held=(...k)=>k.some(x=>keys.has(x));
function emit(pos,col,count,force=1){
 for(let i=0;i<count;i++)particles.push({p:[...pos],v:[(rand()-.5)*7*force,rand()*5*force,(rand()-.5)*7*force],life:.35+rand()*.55,col});
 if(particles.length>450)particles.splice(0,particles.length-450)
}
function update(dt){
 if(mode==='count'){countdown-=dt;if(countdown<=0){mode='race';countdown=0}return}
 if(mode!=='race')return;
 let step=dt*(slow>0?.35:1);slow=Math.max(0,slow-dt);elapsed+=step;
 let p=cars[0],acc=held('KeyW','ArrowUp'),brake=held('KeyS','ArrowDown'),steer=(held('KeyD','ArrowRight')?1:0)-(held('KeyA','ArrowLeft')?1:0);
 let hand=held('Space'),boost=held('ShiftLeft','ShiftRight')&&nitro>0&&p.v>5;
 p.steer+=(steer-p.steer)*Math.min(1,dt*6);
 let target=acc?69:0;
 if(brake){if(p.v>1)p.v=Math.max(0,p.v-38*step);else p.v=Math.max(-12,p.v-10*step)}
 else if(acc)p.v+=Math.max(0,1-p.v/Math.max(70,target))*23*step;
 else p.v*=Math.exp(-.34*step);
 if(boost){p.v+=30*step;nitro=Math.max(0,nitro-.23*step);shake=Math.max(shake,.14)}
 else nitro=Math.min(1,nitro+.035*step);
 if(hand)p.v*=Math.exp(-.20*step);
 p.v=clamp(p.v,-12,boost?96:Math.max(70,p.v-18*step));
 let slide=hand&&abs(p.v)>12&&abs(p.steer)>.12;
 let desired=p.steer*abs(p.v)*(slide?.43:.22)*(p.v<0?-1:1);
 p.lat+=(desired-p.lat)*Math.min(1,step*(slide?2.5:8));
 if(abs(p.side)>9.5){p.v*=Math.exp(-step*1.3);shake=Math.max(shake,.18)}
 p.side+=p.lat*step;p.d+=p.v*step/(1-clamp(p.side,-12,12)*.001);
 if(slide){charge+=abs(p.steer)*step;drift+=abs(p.v*p.steer)*step*2;
  if(rand()<.8)emit(at(angle(p.d),p.side,.22),0xb9b7ad,2,.35);
  if(clock-lastMark>.055){lastMark=clock;marks.push({t:angle(p.d),s:p.side});if(marks.length>230)marks.shift()}
 }else if(charge>0){nitro=Math.min(1,nitro+Math.min(.28,charge*.035));charge=0}
 if(abs(p.side)>11){let force=abs(p.lat)+abs(p.v)*.2;p.side=Math.sign(p.side)*11;p.lat*=-.45;p.v*=.77;
  damage=clamp(damage+force*.006,0,1);shake=Math.max(shake,force*.035);if(force>10)slow=.42;emit(at(angle(p.d),p.side,.6),0xffb34f,18)}
 for(let i=1;i<6;i++){
  let q=cars[i];if(q.done)continue;
  let speed=q.skill+sin(q.d*.012+i)*3;q.v+=(speed-q.v)*Math.min(1,step*1.5);q.d+=q.v*step;
  let lane=(i%2?1:-1)*(3.5+sin(q.d*.012+i)*2.8);q.side+=(lane-q.side)*step*.8;
  if(abs(q.d-p.d)<4.3&&abs(q.side-p.side)<1.7){
   let force=abs(p.v-q.v)+abs(p.lat)+4,sign=p.side>=q.side?1:-1;
   p.side+=sign*.8;p.lat+=sign*3;p.v*=.88;q.side-=sign*.3;
   damage=clamp(damage+force*.002,0,1);shake=Math.max(shake,force*.03);if(force>15)slow=.35;emit(at(angle(p.d),p.side,.7),0xffb34f,12)
  }
 }
 for(let q of cars){
  // Eight ordered sectors per lap. A missed sector cannot advance the lap.
  let next=(q.checkpoint+1)*total/8;
  if(q.d>=next && !q.done){q.checkpoint++;if(q.checkpoint===24){q.done=true;q.time=elapsed}}
 }
 if(p.done){finishPos=1+cars.filter(q=>q!==p&&(q.done?q.time<p.time:q.d>p.d)).length;mode='finish';panel('finish')}
}
function format(t){let m=Math.floor(t/60),s=Math.floor(t%60),cs=Math.floor((t%1)*100);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')+'.'+String(cs).padStart(2,'0')}
function mapDraw(){
 let ctx=$('map').getContext('2d'),w=180,h=120;ctx.clearRect(0,0,w,h);
 const pt=t=>{let p=track(t);return [90+p[0]*.32,60+p[2]*.32]};
 ctx.beginPath();for(let i=0;i<=160;i++){let [x,y]=pt(i*TAU/160);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
 ctx.strokeStyle='#b9b6ad';ctx.lineWidth=3;ctx.stroke();
 for(let i=5;i>=0;i--){let [x,y]=pt(angle(cars[i]?.d||0));ctx.beginPath();ctx.arc(x,y,i?2.6:4,0,TAU);ctx.fillStyle=i?'#e6c6a1':'#ffad60';ctx.fill()}
}
let camEye=null,camTarget=null;
function render(dt){
 let ratio=Math.min(devicePixelRatio||1,1.6),w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
 let p=cars[0],t=angle(p.d),f=frame(t),pos=at(t,p.side,.03);
 let velocity=p.v,roll=clamp(-p.lat*.009,-.14,.14),pitch=clamp(velocity*.0005,0,.04);
 let facing=norm(add(f.f,mul(f.r,clamp(p.lat/Math.max(abs(p.v),12)*.65,-.4,.4))));
 let eye,target;
 if(mode==='menu'){eye=add(add(pos,mul(f.f,-11)),mul(f.r,5));eye[1]+=4.2;target=add(pos,mul(f.f,9))}
 else if(cam===1){eye=add(pos,mul(facing,.65));eye[1]+=1.15;target=add(eye,mul(facing,18));target[1]+=.3}
 else if(cam===2){eye=add(add(pos,mul(f.r,7*Math.cos(clock*.55))),mul(f.f,-7));eye[1]+=3.1;target=add(pos,mul(f.f,4))}
 else {eye=add(pos,mul(f.f,-8.1-abs(velocity)*.025));eye[1]+=3.05;target=add(pos,mul(f.f,7));target[1]+=.75}
 if(!camEye){camEye=eye;camTarget=target}
 let smooth=1-Math.exp(-dt*7);camEye=add(camEye,mul(sub(eye,camEye),smooth));camTarget=add(camTarget,mul(sub(target,camTarget),smooth));
 shake=Math.max(0,shake-dt*1.8);
 let vibration=shake+((mode==='race'&&abs(velocity)>35)?abs(velocity)*.00045:0);
 let actual=add(camEye,[sin(clock*83)*vibration,cos(clock*67)*vibration,0]);
 let boosting=mode==='race'&&held('ShiftLeft','ShiftRight')&&nitro>0&&velocity>5;
 $('streaks').style.opacity=mode==='race'?String(clamp((abs(velocity)-42)/100+(boosting?.18:0),0,.65)):'0';
 let fov=(66+Math.min(15,abs(velocity)*.15)+(boosting?3:0))*PI/180;
 let vp=matmul(projection(fov,w/h),view(actual,camTarget));
 gl.uniformMatrix4fv(U.vp,false,vp);gl.uniform3fv(U.eye,actual);
 // Cull chunks outside the view using clip-space bounding sphere.
 for(let q of scenery){
  let [x,y,z]=q.center;
  let cx=vp[0]*x+vp[4]*y+vp[8]*z+vp[12],cy=vp[1]*x+vp[5]*y+vp[9]*z+vp[13],cw=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
  if(cw < -100 || abs(cx)>cw+160 || abs(cy)>cw+160)continue;
  draw(q.mesh)
 }
 let shadows=new Mesh();
 for(let i=0;i<cars.length;i++){
  let q=cars[i],tt=angle(q.d),ff=frame(tt),pp=at(tt,q.side,.025);
  let dir=i===0?facing:ff.f;
  draw(carMeshes[i],transform(pp,dir,i===0?roll:sin(clock*3+i)*.018,i===0?pitch:0));
  if(i===0&&damage>.05)draw(damageMesh,transform(pp,dir,roll,pitch));
  // Flat contact shadow
  let R=ff.r,F=ff.f,P=(a,b)=>add(add(add(pp,mul(R,a)),mul(F,b)),[0,.015,0]);
  shadows.quad(P(-1,-2.2),P(-1,2.2),P(1,2.2),P(1,-2.2),0x292a2c);
 }
 for(let m of marks){
  let a=at(m.t,m.s-.8,.045),b=at(m.t+.002,m.s-.8,.045),c=at(m.t+.002,m.s+.8,.045),d=at(m.t,m.s+.8,.045);
  shadows.quad(a,b,c,d,0x303136)
 }
 for(let q of particles){
  q.life-=dt;q.p=add(q.p,mul(q.v,dt));q.v[1]-=dt*7;
  let s=Math.max(.025,q.life*.18);shadows.box(...q.p,s,s,s,q.col,.2)
 }
 particles=particles.filter(q=>q.life>0);
 if(shadows.v.length){let mesh=shadows.upload();draw(mesh);gl.deleteBuffer(mesh.b)}
 $('speed').textContent=String(Math.round(abs(velocity)*3.6)).padStart(3,'0');
 $('gear').textContent=velocity<-.5?'R':velocity<2?'N':String(clamp(Math.ceil(velocity/12),1,8));
 $('rev').style.width=clamp(abs(velocity)/96*100,0,100)+'%';
 $('nitro').style.width=nitro*100+'%';$('nitroText').textContent=Math.round(nitro*100)+'%';
 let posn=1+cars.slice(1).filter(q=>q.d>p.d).length;
 $('position').innerHTML=String(mode==='finish'?finishPos:posn).padStart(2,'0')+' <em>/ 06</em>';
 $('lap').innerHTML=String(clamp(Math.floor(p.checkpoint/8)+1,1,3)).padStart(2,'0')+' <em>/ 03</em>';
 $('time').textContent=format(elapsed);$('drift').textContent=drift>0?'DRIFT  '+Math.floor(drift).toLocaleString():'';
 $('count').textContent=mode==='count'?String(Math.min(3,Math.ceil(countdown))):mode==='race'&&elapsed<.8?'GO!':'';
 mapDraw()
}
reset();mode='menu';$('panel').hidden=false;
function tick(now){let dt=prevTime?Math.min(.05,(now-prevTime)/1000):.016;prevTime=now;clock+=dt;update(dt);render(dt);requestAnimationFrame(tick)}
requestAnimationFrame(tick);
