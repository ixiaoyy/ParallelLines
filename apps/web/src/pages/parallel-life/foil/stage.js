import * as T from 'three';
import { artwork, buildBag, buildCard, makePrint, tiers, themeFor } from './objects.js';
import { effects, wake, foilNoise, chime } from './effects.js';

const reduced=matchMedia('(prefers-reduced-motion: reduce)');

const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=T.MathUtils.lerp;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const pi=Math.PI;

// 以秒为单位的独立动作节拍。只随机间隔和朝向，不重新抽款，也不随帧率改变强度。
function packMotion(tier){
  const rare=tier===2;
  const resting={twist:0,jump:0,squash:0,charge:0};
  if(tier===0)return ()=>resting;
  let time=0, delay=rare ? .38 : .65, direction=1, weight=0;
  // 每次发力都从静止开始并衰减回零，留出真正的停顿。
  function shake(start,duration,cycles){
    const t=clamp((time-start)/duration);
    return Math.sin(t*cycles*2*pi)*smooth(t*7)*(1-smooth((t-.32)/.68));
  }
  function pulse(start,duration){
    return Math.sin(pi*clamp((time-start)/duration))**2;
  }
  return (dt,active,still)=>{
    // 抓住时冻结节拍并在约一百毫秒内收势；撕到一半松手也不会立刻弹跳。
    weight=still?0:clamp(weight+(active?dt*5:-dt*10));
    if(!active && !weight){time=0;delay=.65}
    if(active&&!still){
      if(delay>0)delay-=dt;
      else time+=dt;
      if(time>2.05){
        time=0;
        direction*=-1;
        delay=(rare ? .45 : 1.2)+Math.random()*1.8;
      }
    }
    const power=smooth(weight);
    const sway=rare
      ? .52*shake(0,.44,1.5)+shake(.74,.71,3)-.54*shake(1.56,.47,1.5)
      : .62*shake(0,.78,2)+.4*shake(.94,.48,1);
    // 隐藏款起跳前先压扁，腾空遵循抛物线，落地后二次小跳。
    const t=clamp((time-.75)/.49);
    const jump=rare?4*t*(1-t)+.32*pulse(1.34,.34):0;
    const press=rare?pulse(.5,.32)+.79*pulse(1.17,.23)+.3*pulse(1.61,.21):0;
    return {
      twist:direction*sway*power,
      jump:jump*power,
      squash:press*power,
      charge:power*(rare ? pulse(.35,1.14)+.44*pulse(1.52,.49) : .42*pulse(0,.87)),
    };
  };
}

// 在组件内挂载；恢复图鉴时只重播原作品，关闭时释放动画与 WebGL 资源。
export async function mountFoil(root, work, phase, signal) {
  const $=selector=>root.querySelector(selector);
  const stage=$('.foil-stage'),tear=$('.foil-open'),hint=$('.foil-hint'),title=$('.foil-title');
  const photo=new Image();
  photo.src=work.image;
  const [images]=await Promise.all([artwork(),photo.decode()]);
  if(signal.aborted) {images.forEach(t=>t.dispose());return}
  const theme=themeFor(work.mode,work.card,work.day);
  // 旧图鉴按原编号恢复；新普通款的 0 也是已定档的结果。
  const variant=parseInt(work.id[0],16);
  const tier=work.foilTier??(variant===0?2:variant<6?1:0);
  let state='pack',grip=null,progress=0,muted=false,zoom=false,flip=false;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,60);
  stage.append(renderer.domElement);
  const motion=packMotion(tier);
  const u={tm:{value:0},level:{value:tier},progress:{value:0},burst:{value:0},charge:{value:0}};
  const bagCtrl=buildBag(scene,images,u),bag=bagCtrl.group,card=buildCard(scene,images,u);
  const fx=effects(scene,card.group,bag,tier===2&&work.mode==='cat');
  const model=card.group;
  const white=new T.DirectionalLight(0xfff7e5,4.8);white.position.set(4,5,6);
  const cool=new T.DirectionalLight(0xb3ecff,3);cool.position.set(-3,2,2);
  scene.add(white,cool,new T.HemisphereLight(0xfff8ee,0xffbacb,2.1));
  bagCtrl.setTheme(theme);
  card.update(theme,tier,makePrint(photo),photo);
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
    if(reduced.matches){grip=null;reveal();return}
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
    const rect=stage.getBoundingClientRect();
    if(!rail&&(Math.abs(e.clientX-rect.left-width/2)>baseSize*(zoom?.75:.5)||Math.abs(e.clientY-rect.top-cy)>baseSize*.65))return;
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
    const size=zoom?zoomSize:baseSize;
    const bagScale=pose.k*(state==='opening'?oldPose.size:baseSize)/5;
    const sCard=pose.k*size/4.56;
    u.progress.value=progress;u.burst.value=t<0?0:smooth(t/.44);
    bag.visible=state!=='card'&&t<.74;
    const fall=smooth(t/.74);
    const {twist,jump,squash,charge}=motion(dt,state==='pack'&&!grip&&progress<.01,still);
    const breath=(grip||state!=='pack')?0:idle;
    u.charge.value=charge;
    bag.scale.set(1+.047*squash-.021*jump,1-.067*squash+.022*jump,1+.32*charge).multiplyScalar(bagScale);
    bag.position.set(.105*twist*bagScale,
      (state==='opening'?oldPose.y:pose.y)+(.045*breath+.295*jump-.125*squash-6*fall)*bagScale,
      fall*1.65+.085*charge);
    bag.rotation.set(ay+.035*breath+.11*jump-.48*fall,ax+.06*breath+.225*twist,
      -.045+.024*breath+.142*twist-.33*fall+.016*progress);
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
    fx(elapsed,tier,t,progress,state==="card"||still,charge);
    $('.foil-shade').style.opacity=String(1-.5*fall-.56*jump);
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
