import * as T from 'three';
import { artwork, buildBag, buildCard, makePrint, tiers, themeFor } from './objects.js';
import { effects, wake, foilNoise, chime } from './effects.js';

const reduced=matchMedia('(prefers-reduced-motion: reduce)');

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=T.MathUtils.lerp;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const pi=Math.PI;
// 在组件内挂载；恢复图鉴时只重播原作品，关闭时释放动画与 WebGL 资源。
export async function mountFoil(root, work, phase, signal) {
  const $=selector=>root.querySelector(selector);
  const stage=$('.foil-stage'),tear=$('.foil-open'),hint=$('.foil-hint'),title=$('.foil-title');
  const photo=new Image();
  photo.src=work.image;
  const [images]=await Promise.all([artwork(),photo.decode()]);
  if(signal.aborted) {images.forEach(t=>t.dispose());return}
  const theme=themeFor(work.mode,work.card,work.day);
  // 本机装饰款式取作品随机编号首位；所有档位同价，重看、翻面均不触发生成。
  const variant=parseInt(work.id[0],16);
  const tier=variant===0?2:variant<6?1:0;
  let state='pack',grip=null,progress=0,muted=false,zoom=false,flip=false;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,60);
  stage.append(renderer.domElement);
  const u={tm:{value:0},level:{value:2},progress:{value:0},burst:{value:0}};
  const bagCtrl=buildBag(scene,images,u),bag=bagCtrl.group,card=buildCard(scene,images,u);
  const fx=effects(scene,card.group);
  const model=card.group;
  const white=new T.DirectionalLight(0xfff7e5,4.8);white.position.set(4,5,6);
  const cool=new T.DirectionalLight(0xb3ecff,3);cool.position.set(-3,2,2);
  scene.add(white,cool,new T.HemisphereLight(0xfff8ee,0xffbacb,2.1));
  u.level.value=tier;
  bagCtrl.setTheme(theme);
  card.update(theme,tier,makePrint(photo));
  let x=0,y=0,ax=0,ay=0,turn=0,opening=0,begin=0,last=0,elapsed=0,scale=1;
  let height,width,cy,baseSize,zoomSize,pose,oldPose,tearNoise=0,hit=false;
  const canvas=renderer.domElement;
  let animation=0;
  // 退出作品后不保留照片纹理和事件监听器。
  signal.addEventListener("abort",()=>{
    cancelAnimationFrame(animation);
    scene.traverse(obj=>{
      obj.geometry?.dispose();
      const material=obj.material;
      material?.map?.dispose();
      material?.uniforms?.artwork?.value?.dispose();
      material?.dispose();
    });
    images.forEach(t=>t.dispose());
    renderer.dispose();
    canvas.remove();
  },{once:true});
  function layout(){
    height=stage.clientHeight;width=stage.clientWidth;
    if(!height||!width)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,Math.sqrt(2200000/(height*width))));
    renderer.setSize(width,height,false);
    camera.aspect=width/height;camera.position.z=12;
    camera.updateProjectionMatrix();
    cy=height/2;
    baseSize=Math.min(height*.83,width*1.12);
    zoomSize=Math.min(height*.97,width*1.34);
    pose={k:24*Math.tan(35*pi/360)/height,y:0};
  }
  function reveal(){
    state="card";phase(state);progress=1;
    title.textContent=theme.names[tier]+" · "+tiers[tier];
    hint.textContent="拖动看反光，轻点翻面";
    $('.foil-flash').style.opacity=0;
    layout();
  }
  function open(){
    if(state!=="pack")return;
    if(!muted)wake();
    if(reduced.matches){reveal();return}
    oldPose={y:pose.y,size:baseSize};
    state="opening";phase(state);
    opening=performance.now();begin=progress;hit=false;grip=null;
  }
  function toggleFlip(){
    if(state!=='card')return;
    flip=!flip;x=y=0;
    if(!muted){wake();foilNoise(.35)}
    hint.textContent=flip?'卡背 · 轻点回到正面':'拖动看反光，轻点翻面';
  }
  function magnify(){
    if(state!=='card')return;
    zoom=!zoom;
    $('.foil-zoom').textContent=zoom?'缩小':'放大';
    layout();
  }
  // 卡包和下方滑杆共用同一个撕口进度。半途松开会回弹，拖过末段只结算一次演出。
  function down(e){
    if(grip||state==='opening'||e.button!==0)return;
    const rail=e.currentTarget===tear;
    if(!rail&&(Math.abs(e.clientX-width/2)>baseSize*(zoom?.75:.5)||Math.abs(e.clientY-stage.getBoundingClientRect().top-cy)>baseSize*.65))return;
    if(!muted)wake();
    const extent=rail?tear.clientWidth-60:baseSize*.67;
    grip={id:e.pointerId,x:e.clientX,y:e.clientY,rail,extent,moved:0,ox:ax,oy:ay};
    e.currentTarget.setPointerCapture(e.pointerId);
    tearNoise=0;
  }
  function move(e){
    const r=stage.getBoundingClientRect(),px=e.clientX-r.left-width/2,py=e.clientY-r.top-cy;
    if(!grip){
      if(e.pointerType==='mouse'&&!reduced.matches){
        x=clamp(px/baseSize,-.6,.6)*(state==='card'?.78:.28);
        y=clamp(py/baseSize,-.6,.6)*(state==='card'?.61:.2);
      }
      return;
    }
    if(e.pointerId!==grip.id)return;
    const dx=e.clientX-grip.x,dy=e.clientY-grip.y;
    grip.moved=Math.max(grip.moved,Math.hypot(dx,dy));
    if(state==='card'){
      x=clamp(grip.ox+dx/baseSize*3.9,-1.44,1.44);
      y=clamp(grip.oy+dy/baseSize*2.7,-1.03,1.03);
    }else if(state==='pack'){
      progress=clamp(dx/grip.extent);
      if(progress-tearNoise>.045){if(!muted)foilNoise(.42);tearNoise=progress}
      if(progress>=.93)open();
    }
  }
  function up(e){
    if(!grip||e.pointerId!==grip.id)return;
    const g=grip;grip=null;
    if(state==='pack'&&e.type==='pointerup'&&(progress>=.68||(g.rail&&g.moved<7)))open();
    if(state==='card'&&e.type==='pointerup'&&g.moved<7)toggleFlip();
    x=y=0;
  }
  for(const target of [stage,tear]){
    target.addEventListener('pointerdown',down);
    target.addEventListener('pointermove',move);
    for(const end of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(end,up);
    target.addEventListener('pointerleave',()=>{if(!grip)x=y=0});
  }
  tear.onclick=e=>{if(e.detail===0)open()};
  $('.foil-skip').onclick=()=>{if(state==='opening')reveal()};
  $('.foil-flip').onclick=toggleFlip;$('.foil-zoom').onclick=magnify;
  $('.foil-sound').onclick=()=>{
    muted=!muted;
    $('.foil-sound').textContent=muted?'开启音效':'关闭音效';
  };
  function frame(now){
    const dt=last?Math.min((now-last)/1000,.12):.016;
    last=now;
    const ease=1-Math.exp(-dt*14);
    const still=reduced.matches;
    if(!still)elapsed+=dt;
    u.tm.value=elapsed;
    ax=mix(ax,x,still?1:ease);ay=mix(ay,y,still?1:ease);
    let t=-1;
    const idle=still?0:Math.sin(elapsed*1.47);
    if(state==='opening'){
      const dur=(1-begin)*.41+.09;
      const age=(now-opening)/1000;
      progress=mix(begin,1,smooth(age/dur));
      t=age-dur;
      if(progress-tearNoise>.075){tearNoise=progress;if(!muted)foilNoise(.65)}
      if(t>=0&&!hit){
        hit=true;
        if(!muted)chime(tier);
        if(navigator.vibrate)navigator.vibrate(tier===2?[24,34,36]:17);
      }
      if(t>1.36||still){scale=baseSize*pose.k/4.56;reveal();t=-1}
    }else if(state==='pack'&&!grip)progress=mix(progress,0,ease);
    const ratio=state==='card'?1:0;
    const size=zoom?zoomSize:baseSize;
    const bagScale=pose.k*(state==='opening'?oldPose.size:baseSize)/5;
    const sCard=pose.k*size/4.56;
    u.progress.value=progress;u.burst.value=t<0?0:smooth(t/.44);
    bag.visible=!ratio&&t<.74;
    const fall=smooth(t/.74);
    bag.scale.setScalar(bagScale);
    bag.position.set(0,(state==='opening'?oldPose.y:pose.y)+(.049*idle-6*fall)*bagScale,fall*1.65);
    bag.rotation.set(ay+.035*idle-.48*fall,ax+.06*idle,-.069+.032*idle-.33*fall+.016*progress);
    if(state==='pack'){
      const bar=tear.clientWidth;
      tear.style.setProperty('--travel',progress*(bar-$('.foil-open b').offsetWidth-10)+'px');
      $('.foil-open span').style.opacity=String(1-smooth(progress*2));
    }
    model.visible=state==='card'||t>=0;
    if(t>=0){
      // 卡片从开口升起并翻正，短暂停在峰值后回落；不以假进度冒充模型等待。
      const jump=1-Math.pow(1-clamp(t/.66),3);
      const settle=smooth((t-.84)/.48);
      const yFlight=mix(-1.4,.49,jump)-.49*settle;
      model.position.set(0,pose.y+yFlight*sCard,mix(-1.7,1.3,jump)-1.3*settle);
      model.scale.setScalar(sCard*(.73+.27*jump));
      model.rotation.set(-.49*(1-jump),pi*(1-smooth(t/.63))+.22*(1-settle)+Math.cos(elapsed*1.1)*.115*settle,
        -.32*(1-jump)+.076*(1-settle)-.038*settle);
      $('.foil-flash').style.opacity=String((.32+.18*tier)*Math.exp(-(((t-.49)/.118)**2)));
    }else if(state==='card'){
      turn=mix(turn,flip?pi:0,still?1:1-Math.exp(-dt*8));
      scale=scale===1?sCard:mix(scale,sCard,ease);
      model.scale.setScalar(scale);
      model.position.set(0,pose.y+idle*.03*scale,0);
      model.rotation.set(ay+.036*idle,turn+ax+(still?0:Math.cos(elapsed*1.1)*.115),-.038+.021*idle);
    }else scale=sCard;
    fx(elapsed,tier,t,progress,state==="card"||still,bag);
    $('.foil-shade').style.opacity=String(1-.5*fall);
    renderer.render(scene,camera);
    if(!signal.aborted)animation=requestAnimationFrame(frame);
  }
  canvas.addEventListener("webglcontextlost",()=>phase("failed"),{signal});
  window.addEventListener("resize",layout,{signal});
  title.textContent=theme.play;
  hint.textContent="向右撕开卡包";
  layout();
  phase("pack");
  animation=requestAnimationFrame(frame);
}
