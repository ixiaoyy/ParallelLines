import * as T from 'three';
import bagURL from './bag.webp';
import rimURL from './frame.webp';
import { TIERS, createPackTexture, createFrameTexture, createBackTexture, drawText } from './themes.js';

export const tiers=TIERS;
export { themeFor } from './themes.js';
const pi=Math.PI;
const gold=0xf5af54;
const ctx2d=()=>{const c=document.createElement('canvas');c.width=1024;c.height=1536;return c.getContext('2d')};
function tex(canvas){
 const t=new T.CanvasTexture(canvas);
 t.anisotropy=4;
 return t;
}
export async function artwork(){
 const loader=new T.TextureLoader();
 return Promise.all([bagURL,rimURL].map(url=>loader.loadAsync(url)));
}
// 只使用本人已生成的成片作画芯。
export function makePrint(image){
 const c=ctx2d();c.canvas.height=1024;
 const w=image.width,h=image.height,k=Math.min(1024/w,1024/h);
 c.fillStyle='#ffefe7'; c.fillRect(0,0,1024,1024);
 c.imageSmoothingQuality='high';

 c.drawImage(image,(1024-w*k)/2,(1024-h*k)/2,w*k,h*k);
 c.filter='none';
 return tex(c.canvas);
}
const text=(c,str,y,size,color,maxW=800)=>drawText(c,str,512,y,size,color,'bold',maxW);
// 名牌独立排版，卡背也是真实的可旋转表面。
function printFrame(img,theme,tier,back){
 const c=ctx2d();
 if(back){
   c.fillStyle=['#f1a875','#62bcb7','#f47d9a'][tier];c.fillRect(0,0,1024,1536);
   c.fillStyle='#ffffff26';
   for(let j=0;j<1536;j+=80){c.fillRect(0,j,1024,40);c.fillRect(j,0,40,1536)}
   c.lineWidth=12;c.strokeStyle='#fff4cf';c.beginPath();c.roundRect(33,33,958,1470,64);c.stroke();
   c.fillStyle='#fff9e9';c.beginPath();c.roundRect(79,110,866,1316,90);c.fill();
   c.save();c.beginPath();c.arc(512,422,210,0,pi*2);c.clip();c.drawImage(img,151,382,713,713,302,212,420,420);c.restore();
   text(c,'平行人生',740,85,'#962d4b');
    text(c,theme.group+'   /   '+theme.play,865,47,'#b45266',760);
    text(c,theme.quote[0],1020,53,'#7a5153',760);
    text(c,theme.quote[1],1102,53,'#7a5153',760);
    text(c,'✦    '+tiers[tier]+' · '+theme.codes[tier]+'    ✦',1290,51,'#d16b48',700);
 }else{
   // 仅处理边框，画芯颜色保持原样。
   c.filter=['sepia(.54) saturate(1.35)','hue-rotate(-55deg) saturate(.86)','none'][tier];
   c.drawImage(img,0,0);c.filter='none';
    const label=theme.names[tier];
    const code=theme.codes[tier];
   c.shadowColor='rgba(255,255,255,.95)';c.shadowBlur=12;
    text(c,label,1236,90,'#84253e',640);
   text(c,'✦   '+tiers[tier]+' · '+code+'   ✦',1338,48,'#b92248');
 }
 return tex(c.canvas);
}
const vertex=`
varying vec2 vUv;
varying vec3 vP;
varying vec3 vN;
void main(){
  vUv=uv;
  vN=normalMatrix*normal;
  vec4 p=modelViewMatrix*vec4(position,1.);
  vP=p.xyz;
  gl_Position=projectionMatrix*p;
}`;
const shared=`
varying vec2 vUv;
varying vec3 vP;
varying vec3 vN;
uniform float tm,level;
uniform sampler2D artwork;
float rand(vec2 q){return fract(sin(dot(q,vec2(13.27,79.41)))*4975.71);}
float band(float d,float w){return exp(-d*d/(w*w));}
vec3 spectrum(float angle){
 return .55+.45*cos(6.283185*(angle+vec3(0.,.67,.33)));
}
float light(vec3 r){
 float k=r.x+.43*r.y;
 return .26*band(k+.64,.23)+.43*band(k+.49,.038)+.63*band(k-.58,.105)
        +.28*band(r.y-.68,.08)+.35*band(k-1.,.06);
}
float lum(vec3 rgb){return dot(rgb,vec3(.299,.587,.114));}
float rounded(vec2 uv,vec2 halfSize,float rad){
 vec2 d=abs(uv)-halfSize+rad;
 return length(max(d,0.))+min(max(d.x,d.y),0.)-rad;
}`;
// 依据视线与刻线方向求光谱带；固定边框从纹饰采样微法线，照片仅用明暗控制闪粉。
const cardShader=shared+`
uniform float part;
void main(){
 vec2 uv=vUv;
 vec2 pos=(uv-.5)*vec2(3.,4.5);
 float edge=rounded(pos,vec2(1.49,2.24),.154);
 float inner=rounded(pos-vec2(0.,.45),vec2(1.275),.035);
 bool photo=part==1.;
 bool front=part==0.;
 bool back=part==2.;
 if(!photo && edge>0.)discard;
 if(front && inner<0.)discard;
 vec3 base=texture2D(artwork,uv).rgb;
 float y=lum(base);
 vec3 N=normalize(vN);
 vec3 V=normalize(-vP);
 float emboss=0.;
 if(!photo){
   vec2 t=vec2(.002,.00133);
   vec2 dh=vec2(lum(texture2D(artwork,uv+vec2(t.x,0)).rgb)-lum(texture2D(artwork,uv-vec2(t.x,0)).rgb),
                lum(texture2D(artwork,uv+vec2(0,t.y)).rgb)-lum(texture2D(artwork,uv-vec2(0,t.y)).rgb));
   emboss=clamp(length(dh)*5.2,0.,1.);
   N=normalize(N-vec3(dh*(back?.88:.56),0.));
 }
 vec3 r=reflect(-V,N);
 vec2 q=(uv-.5)*vec2(1.,photo?1.:1.5);
 float grating=dot(q,vec2(.86,.66))+.1*sin(q.y*8.+q.x*3.);
 float angle=grating+.67*r.x+.4*r.y+.06*sin(tm*.85);
 float stripe=band(sin(angle*3.7),.49);
 float fine=.5+.5*cos(450.0*grating+sin(uv.x*48.)*2.);
 vec3 hue=spectrum(angle*2.65+.11*fine);
 float strength=level*.43;
 float vignette=smoothstep(.16,.62,length(q));
 float tilt=smoothstep(.04,.38,1.-abs(dot(V,N)));
 float metal=photo?0.:smoothstep(.018,.22,abs(base.r-base.b));
 // 卡背区分哑光丝绒与烫金压纹：深底克制泛白，高光金线与浮雕强扫光。
 float foilZone=back?clamp(smoothstep(.26,.78,y)*.72+emboss*.65+metal*.35,0.,1.):1.;
 // 画芯正视时保护主体通透，倾斜晃动时全息斜扫过卡面；外框维持饱满金属光泽。
 float coat=photo?(.04+.58*vignette+.32*tilt*(.45+.55*vignette)):(back?(.12+.76*foilZone):(.38+.46*metal));
 if(front && uv.y<.24 && abs(q.x)<.34)coat*=.2;
 float a=coat*strength*stripe;
 if(photo&&level<1.5) a*=max(vignette,tilt*.45);
 vec3 color=base*(.96+.04*N.z);
 color=mix(color,hue*.94+base*.25,a*(photo?.68:.78));
 color+=a*(.12+.14*fine);
 if(back){
   // 倾角显影全息星盘暗纹：正视隐匿，倾斜晃动时折射浮现。
   vec2 bp=(uv-vec2(.5,.696))*vec2(1.,1.5);
   float br=length(bp);
   float ba=atan(bp.y,bp.x);
   float rings=.5+.5*cos(br*125.-tm*.9);
   float rays=.5+.5*cos(ba*24.+br*9.);
   float wm=smoothstep(.2,.68,br)*(1.-smoothstep(.65,.92,br))*pow(rings,5.)*(.45+.55*rays);
   float wmVis=tilt*(.22+.36*max(level,.65))*stripe;
   color+=hue*wm*wmVis*(.55+level*.35);
 }
 float glint=light(r)*(photo?(.042+.065*tilt):(back?(.09+foilZone*.48):(.25+metal*.32)));
 color+=glint*vec3(1.,.94,.87);
 vec2 cell=uv*vec2(94.,photo?94.:141.);
 float seed=rand(floor(cell));
 float spark=pow(max(0.,sin(seed*64.+tm*2.6+r.x*18.+r.y*10.)),22.);
 float sparkMask=photo?(.28+.72*max(vignette,tilt)):(back?(.35+.65*foilZone):1.);
 float sparkThresh=level>1.5?.68:.76;
 color+=vec3(.96,.95,1.)*strength*spark*sparkMask*step(sparkThresh,seed)*smoothstep(back?.22:.43,.9,y)
     *(1.-smoothstep(.035,.26,length(fract(cell)-.5)));
 if(!photo){
   float line=1.-smoothstep(.008,.022,abs(edge+.021));
   color=mix(color,vec3(1.,.84,.57)+light(r)*.52,line);
   if(front){
     // 画芯内窗烫金倒角描边，消除照片直切硬贴感。
     float rimGold=1.-smoothstep(.005,.024,abs(inner-.014));
     float rimSoft=1.-smoothstep(.022,.052,inner);
     vec3 bezel=mix(vec3(.96,.78,.52),vec3(1.,.94,.82),clamp(.45+light(r)*.75,0.,1.));
     color=mix(color,color*.92,rimSoft*.35);
     color=mix(color,bezel,rimGold*.92);
   }
 }else{
   float d=.5-max(abs(q.x),abs(q.y));
   float bevelShadow=.82+.18*smoothstep(.0,.038,d);
   float innerRim=1.-smoothstep(.002,.011,abs(d-.009));
   color=color*bevelShadow+innerRim*vec3(1.,.93,.82)*(.16+light(r)*.25);
 }
 gl_FragColor=vec4(color,1.);
}`;
const coatShader=shared+`
void main(){
 vec2 pos=(vUv-.5)*vec2(3.,4.5);
 float edge=rounded(pos,vec2(1.49,2.24),.154);
 if(edge>0.)discard;
 vec3 V=normalize(-vP);
 float fres=pow(1.-max(0.,dot(V,normalize(vN))),3.);
 vec3 r=reflect(-V,normalize(vN));
 float gloss=band(r.x+.53*r.y-.22,.105);
 float m=smoothstep(-.085,0.,edge);
 gl_FragColor=vec4(1.,.99,.94,.012+.092*gloss+fres*.38+m*.25);
}`;
function mesh(group,geo,material,z=0){
 const obj=new T.Mesh(geo,material);obj.position.z=z;group.add(obj);return obj;
}
function outline(w,h,r,cy=0){
 const s=new T.Shape(),x=w/2,y=h/2;
 s.moveTo(-x+r,cy-y);s.lineTo(x-r,cy-y);s.quadraticCurveTo(x,cy-y,x,cy-y+r);
 s.lineTo(x,cy+y-r);s.quadraticCurveTo(x,cy+y,x-r,cy+y);
 s.lineTo(-x+r,cy+y);s.quadraticCurveTo(-x,cy+y,-x,cy+y-r);
 s.lineTo(-x,cy-y+r);s.quadraticCurveTo(-x,cy-y,-x+r,cy-y);
 return s;
}
// 约 63 × 94.5 × 3.15 mm，画芯比金属框低 1.5 mm。四边倒角和内壁参与光照。
export function buildCard(scene,images,uniforms){
 const group=new T.Group();scene.add(group);
 const mat=new T.MeshStandardMaterial({color:gold,metalness:.82,roughness:.24});
 const outer=outline(2.966,4.466,.15);
 outer.holes.push(outline(2.556,2.556,.036,.45));
 mesh(group,new T.ExtrudeGeometry(outer,{depth:.118,bevelSize:.017,bevelThickness:.016,bevelSegments:4}),mat,-.059);
 const plane=new T.PlaneGeometry(3,4.5);
 const front=mesh(group,plane,foil(0),.076);
 const back=mesh(group,plane,foil(2),-.076);
 back.rotation.y=pi;
 const photo=mesh(group,new T.PlaneGeometry(2.58,2.58),foil(1),.003);
 photo.position.y=.45;
 mesh(group,plane,new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:coatShader,transparent:true,depthWrite:false}),.082);
 function foil(part){return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:cardShader,uniforms:{
   ...uniforms,part:{value:part},artwork:{value:null}
 }})}
 function update(theme,tier,art,photoImage){
   const replace=(obj,map)=>{
     const old=obj.material.uniforms.artwork;
     if(old.value!==map){old.value?.dispose();old.value=map}
   };
   const frontTex=theme.useArtwork?printFrame(images[1].image,theme,tier,false):createFrameTexture(theme,tier);
   const backTex=theme.useArtwork?printFrame(images[0].image,theme,tier,true):createBackTexture(theme,tier,photoImage);
   replace(front,frontTex);
   replace(back,backTex);
   replace(photo,art);
   mat.color.set(theme.edges[tier]);
 }
 return {group,update};
}
// 软袋的上下封边为独立网格。撕口前沿跟随拖动，已撕部分逐渐向上卷回。
const bagVertex=`
uniform float progress,burst,topPart,side,charge;
varying vec2 vUv;
varying vec3 vP;
varying vec3 vN;
void main(){
 float u=uv.x;
 float rip=.874+.0025*sin(103.*u)+.0018*sin(u*242.);
 float v=topPart>.5?mix(rip,1.,uv.y):rip*uv.y;
 vUv=vec2(u,v);vN=vec3(0.,0.,1.);
 float rim=min(v,1.-v);
 float seal=1.-smoothstep(.044,.079,rim);
 float dx=sin(3.141593*u);
 float press=sin(3.141593*v);
 float bulge=pow(max(0.,dx*press),.43);
 float crease=.59*sin(u*55.+v*3.)+.31*sin(u*102.-v*5.)+.17*sin(u*191.+v*6.);
 float bend=(.045+.215*bulge+crease*(.005+.021*pow(1.-press,3.)))*(1.-seal)+.009*seal;
 float x=(u-.5)*(3.28-.13*press)+.008*crease;
 float y=(v-.5)*4.92+.016*sin(5.*u+v*8.)+.012*seal*cos(u*219.)*sign(v-.5);
 // 袋内鼓起时只推开中段锡箔，封口仍然对齐。
 float z=side*(bend+.15*charge*dx*press);
 float dist=max(0.,progress-u);
 float torn=smoothstep(0.,.038,dist);
 if(topPart>.5){
   float theta=dist*3.5;
   x+=dist*3.28-.91*sin(theta);
   y+=.66*(1.-cos(theta))+.045*torn;
   z+=.32*(1.-cos(theta))+.02*torn;
   x+=burst*4.;y+=burst*2.;
 }else{
   y-=torn*(.08+.21*dist)*pow(uv.y,5.);
   z+=side*torn*.09*pow(uv.y,5.);
 }
 vec4 p=modelViewMatrix*vec4(x,y,z,1.);
 vP=p.xyz;
 gl_Position=projectionMatrix*p;
}`;
const bagFragment=shared+`
uniform float progress,topPart,charge;
void main(){
 vec2 uv=vUv;
 vec3 N=normalize(cross(dFdx(vP),dFdy(vP)));
 vec3 R=reflect(normalize(vP),N);
 float rim=min(uv.y,1.-uv.y);
 float seal=1.-smoothstep(.048,.052,rim);
 float wrinkle=sin(uv.x*219.)*.23;
 float fold=pow(1.-sin(uv.y*3.14159),3.);
 float rib=sin(uv.x*134.+sin(uv.y*22.)*.6);
 R.x+=wrinkle*seal+rib*.05*fold;
 vec3 ink=texture2D(artwork,vec2(uv.x,(uv.y-.05)/.87)).rgb;
 vec3 silver=vec3(.62,.79,.95)+.08*sin(uv.x*219.)+.055*sin(uv.y*700.);
 vec3 c=mix(ink,silver,seal);
 if(!gl_FrontFacing)c=silver;
 float highlight=light(R);
 float creaseShape=sin(uv.x*40.+sin(uv.y*13.)*.84)+.55*sin(67.*uv.x-uv.y*4.);
 float border=pow(abs(uv.x-.5)*2.,2.)+.7*fold;
 float streak=band(creaseShape+R.x*.51,.26);
 c+=border*((.17*streak-.067*creaseShape)+.05*spectrum(creaseShape*.33));
 c+=seal*(.22*cos(uv.x*31.+R.x*3.)+.19*sin(uv.x*9.+tm*.8));
 float face=clamp(N.z,.0,1.);
 float edge=1.-smoothstep(0.,.069,min(uv.x,1.-uv.x));
 c*=.72+.25*face+.03*rib*fold;
 c+=highlight*(.19+seal*.59+edge*.54+fold*.38);
 c+=.07*spectrum(R.x+uv.y*1.6)*(fold+edge);
 c+=.28*band(rim-.052,.0015);
 float seam=abs(uv.y-.874);
 if(seam<.0035 && fract(uv.x*22.)<.6)c=vec3(1.,.98,.86);
 if(uv.x<.055 && seam<(.056-uv.x)*.32)c=vec3(.8,.08,.22);
 float glow=smoothstep(.0,.08,progress-uv.x)*band(seam,.026);
 vec3 goldLight=mix(vec3(1.,.86,.62),spectrum(uv.x*1.75+tm*.8)+.42,level*.5);
 float leak=band(seam,.014)*(.22+.78*band(uv.x-.5-.26*sin(tm*5.),.18));
 c+=charge*leak*goldLight;
 c=mix(c,goldLight,glow*.85);
 c+=glow*goldLight*.44;
 gl_FragColor=vec4(c,1.);
}`;
export function buildBag(scene,images,uniforms){
 const group=new T.Group();scene.add(group);
 const mats=[];
 let current=null;
 for(const side of [1,-1]){
  for(const top of [0,1]){
   const geometry=new T.PlaneGeometry(1,1,168,top?12:42);

   const material=new T.ShaderMaterial({uniforms:{...uniforms,artwork:{value:images[0]},topPart:{value:top},side:{value:side}},
    vertexShader:bagVertex,fragmentShader:bagFragment,side:side===1?T.DoubleSide:T.BackSide});
   mats.push(material);
   const panel=mesh(group,geometry,material);panel.frustumCulled=false;
  }
 }
 function setTheme(theme){
   // 每个玩法单独绘制封面，只保留当前一张，39 个玩法来回切也不累积显存。
   const map=createPackTexture(theme,images[0].image);
   for(const m of mats)m.uniforms.artwork.value=map;
   current?.dispose();current=map;
 }
 return {group,setTheme};
}
