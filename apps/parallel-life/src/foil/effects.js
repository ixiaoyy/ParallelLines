import * as T from 'three';

let audio;
export function wake(){
 const Audio=window.AudioContext || window.webkitAudioContext;
 if(!Audio)return;
 audio??=new Audio();
 if(audio.state==='suspended')audio.resume();
}

// 音频完全本机合成，手势拖动时按距离分段发出锡箔的摩擦声。
export function foilNoise(power){
 if(!audio||audio.state!=='running')return;
 const hz=audio.sampleRate,b=audio.createBuffer(1,hz*.105,hz);
 const data=b.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=(Math.random()-.5)*Math.pow(1-i/data.length,1.4)*(.4+.6*Math.cos(i*.014)**6);
 const src=audio.createBufferSource(),f=audio.createBiquadFilter(),a=audio.createGain();
 src.buffer=b;f.type='bandpass';f.frequency.value=2500+Math.random()*1700;f.Q.value=.9;
 a.gain.value=.26+power*.12;src.connect(f).connect(a).connect(audio.destination);src.start();
}
export function chime(tier){
 if(!audio||audio.state!=='running')return;
 const notes=[[659,880],[659,988,1319],[523,784,1047,1319,1568,2093]][tier];
 notes.forEach((hz,i)=>{
  const tone=audio.createOscillator(),gain=audio.createGain();
  tone.type='sine';tone.frequency.value=hz;
  const start=audio.currentTime+i*.056;
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.043,start+.01);
  gain.gain.exponentialRampToValueAtTime(.0001,start+.76);
  tone.connect(gain).connect(audio.destination);tone.start(start);tone.stop(start+.8);
 });
}
// 猫化隐藏款的爪垫与前臂共用一张程序纹理，放在不透明卡包后，让袋边自然遮住手腕。
function peekingPaw(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
 const c=canvas.getContext('2d');
 const fur=c.createLinearGradient(0,32,0,176);
 fur.addColorStop(0,'#fffdf5');fur.addColorStop(1,'#ffd3a9');
 function oval(x,y,w,h,angle,color){
   c.beginPath();c.ellipse(x,y,w,h,angle,0,2*Math.PI);c.fillStyle=color;c.fill();
 }
 oval(98,135,35,58,0,fur);oval(96,89,57,50,0,fur);
 const toes=[[51,68,-.54],[79,46,-.18],[112,46,.18],[141,68,.54]];
 for(const [x,y,a] of toes)oval(x,y,20,25,a,fur);
 for(const [x,y,a] of toes)oval(x,y,11,14,a,'#ff899c');
 oval(96,94,29,21,0,'#ff8097');
 oval(96,83,18,16,0,'#ff8097');
 oval(87,82,6,3,-.5,'#ffd7d7');
 const paw=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),depthWrite:false}));
 paw.material.rotation=-.96;
 return paw;
}

// 主角之外的粒子只做光学点缀，随真实卡片转动产生前后视差。
export function effects(scene,card,bag,catSecret){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
 const c=canvas.getContext('2d');
 const halo=c.createRadialGradient(48,48,0,48,48,48);
 halo.addColorStop(0,'#fff');halo.addColorStop(.32,'#fffbb5a0');halo.addColorStop(1,'#ffdf7700');
 c.fillStyle=halo;c.fillRect(0,0,96,96);
 c.translate(48,48);c.beginPath();c.moveTo(0,-46);
 for(let i=0;i<4;i++){c.quadraticCurveTo(4,-4,46,0);c.rotate(Math.PI/2)}
 c.fillStyle='#fff';c.fill();
 const map=new T.CanvasTexture(canvas);
 const group=new T.Group();scene.add(group);
 const spr=new T.SpriteMaterial({map,transparent:true,depthWrite:false});
 const stars=Array.from({length:28},(_,i)=>{
   const p=new T.Sprite(spr);card.add(p);
   const s=i%4,x=(s%2===0?(s===0?1:-1)*1.37:Math.sin(i*7.1)*1.3),y=(s%2===1?(s===1?1:-1)*2.07:Math.cos(i*2.8)*2.04);
   p.position.set(x,y,.12+(i%3)*.045);
   return p;
 });
 const pieces=[],geo=new T.BoxGeometry(.066,.16,.013);
 const colors=[0xff3d79,0xffbc39,0x8cdfff,0xfff6db,0xee8cf7,0x44e1c3];
 const block=new T.InstancedMesh(geo,new T.MeshBasicMaterial(),120);
 block.frustumCulled=false;
 group.add(block);
 for(let i=0;i<120;i++){
   const angle=Math.random()*Math.PI*2,speed=1.9+Math.random()*5;
   pieces.push({x:Math.cos(angle)*speed,y:Math.sin(angle)*speed+4,z:Math.random()*3,spin:Math.random()*24-12});
   block.setColorAt(i,new T.Color(colors[i%colors.length]));
 }
 const dummy=new T.Object3D();
 const flare=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,transparent:true,blending:T.AdditiveBlending}));

 // 透光星芒与撕口保持同一坐标系；预兆只跟随袋子，不影响出卡的粒子。
 flare.renderOrder=4;
 bag.add(flare);
 const paw=catSecret?peekingPaw():null;
 if(paw)bag.add(paw);
 const glints=Array.from({length:5},(_,i)=>{
   const p=new T.Sprite(spr);
   p.position.set((i-2)*.62,1.84,.37);
   bag.add(p);
   return p;
 });
 // 放射光束只在出卡时短暂出现，置于卡后，避免洗掉照片。
 const light=new T.Mesh(new T.PlaneGeometry(22,22),new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{phase:{value:0},strength:{value:0}},
   vertexShader:"varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
   fragmentShader: `varying vec2 v; uniform float phase,strength;
    void main(){
      float r=length(v), a=atan(v.y,v.x)+phase*.22;
      float rays=pow(.5+.5*cos(31.*a+2.2*sin(9.*a)),4.)+.3*pow(.5+.5*cos(47.*a),10.);
      vec3 rainbow=.82+.17*cos(6.*a+vec3(0.,2.1,4.2)+11.*r);
      float pulse=sin(3.14159*phase);
      float band=exp(-pow(abs((r-.05-phase*.39)*54.),2.));
      float alpha=(1.-smoothstep(.05,.44,r))*(.37+rays*.6)+band*.7;
      gl_FragColor=vec4(mix(vec3(1.,.95,.77),rainbow,strength),pulse*alpha);
    }`
 }));
 light.position.z=-2;scene.add(light);
 return (time,tier,burst,progress,resting,charge)=>{
   if(paw){
     const peek=T.MathUtils.smoothstep(charge,.28,.86);
     paw.visible=peek>0;
     paw.position.set(1.08+.68*peek,1.26+.18*peek,-.16);
     paw.scale.setScalar(.79);
   }
   glints.forEach((p,i)=>{
     p.visible=charge>.02;
     if(p.visible)p.scale.setScalar(charge*(.12+.32*Math.max(0,Math.sin(time*11-i*1.7))));
   });
   light.visible=burst>.05&&burst<1.34;
   if(light.visible){
     light.position.y=card.position.y*.4;
     light.material.uniforms.phase.value=(burst-.05)/1.29;
     light.material.uniforms.strength.value=tier*.5;
   }
   const visible=burst>0&&burst<=1.36;
   group.visible=visible;
   if(visible){
     block.count=[30,66,120][tier];
     for(let i=0;i<block.count;i++){
       const a=pieces[i],t=Math.max(0,burst-.003*(i%45));
       dummy.position.set(a.x*t,.76+a.y*t-5.65*t*t,a.z*t*.48);
       dummy.rotation.set(t*8,a.spin*t,t*a.spin*.6);
       dummy.scale.setScalar(Math.max(0,1-t*.36)*Math.min(1,(1.36-burst)*3.6));dummy.updateMatrix();block.setMatrixAt(i,dummy.matrix);
     }
     block.instanceMatrix.needsUpdate=true;
   }
   flare.visible=progress>.01&&!resting&&burst<.32;
   if(flare.visible){
    flare.position.set((progress-.5)*3.24,1.76,.51);
    const boost=.48+progress*.36+tier*.14;
    flare.scale.setScalar(boost+Math.sin(time*36)*.1);
   }
   for(let i=0;i<stars.length;i++){
     const p=stars[i];
     p.visible=tier>0&&i<(tier===2?28:10)&&card.visible&&Math.cos(card.rotation.y)>.3;
     if(p.visible)p.scale.setScalar(.018+Math.pow(Math.max(0,Math.sin(time*2.7+i*7.7)),10)*(.15+.06*tier));
   }
 };
}
