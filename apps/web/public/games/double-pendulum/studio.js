import {aim, DT, INITIAL, positions, SIZE, step} from './physics.js';
const get=(id)=>document.getElementById(id);
const stage=get('stage'),rig=get('rig'),arms=get('arms'),bobs=[get('bob-one'),get('bob-two')];
const canvas=get('ink'),ctx=canvas.getContext('2d'),run=get('run'),status=get('status');
const presets=[[1.83,2.26],[-1.52,2.4],[2.67,-1.3],[-2.6,-2.13]];
const limit=1750;
const targets=bobs.map((_,index)=>{
  const hit=document.createElementNS('http://www.w3.org/2000/svg','circle');
  hit.classList.add('hit'); hit.setAttribute('r',index===0?29:34); rig.append(hit); return hit;
});
let state=[...INITIAL],segments=[],hue=171,preset=0,frame=0,lastTime=0,accumulator=0;
let running=false,visible=false,hasStarted=false,drag=null;
function renderRig(){
  const {first,second}=positions(state);
  arms.setAttribute('d',`M ${SIZE.x} ${SIZE.y} L ${first.x} ${first.y} ${second.x} ${second.y}`);
  [first,second].forEach((p,i)=>[bobs[i],targets[i]].forEach(el=>{el.setAttribute('cx',p.x);el.setAttribute('cy',p.y)}));
}
function redraw(){
  const scale=Math.min(canvas.width/SIZE.width,canvas.height/SIZE.height);
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(scale,0,0,scale,(canvas.width-SIZE.width*scale)/2,(canvas.height-SIZE.height*scale)/2);
  ctx.lineWidth=2.3;ctx.lineCap='round';
  const age=Math.max(segments.length-1,1);
  for(let i=0;i<segments.length;){
    const weight=(n)=>Math.floor((.25+.7*n/age)*7)/7;
    const alpha=weight(i),bucket=Math.floor(segments[i].hue/18);
    ctx.strokeStyle=`hsla(${bucket*18+9},83%,69%,${alpha})`;ctx.beginPath();
    for(;i<segments.length;i++){
      const {from,to,hue:color}=segments[i];
      if(Math.floor(color/18)!==bucket||weight(i)!==alpha)break;
      ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);
    }
    ctx.stroke();
  }
}
function resize(){
  const {width,height}=stage.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));redraw();
}
function canRun(){return running&&visible&&!document.hidden&&!drag}
function tick(now){
  frame=0;if(!canRun())return;
  accumulator+=lastTime?Math.min((now-lastTime)/1000,.05):0; lastTime=now;
  while(accumulator>=DT){
    const from=positions(state).second; state=step(state); const to=positions(state).second;
    hue=(hue+.16)%360; segments.push({from,to,hue}); accumulator-=DT;
  }
  if(segments.length>limit)segments.splice(0,segments.length-limit);
  redraw();renderRig();frame=requestAnimationFrame(tick);
}
function sync(){
  if(canRun()){if(!frame)frame=requestAnimationFrame(tick)}
  else{if(frame)cancelAnimationFrame(frame);frame=0;lastTime=0;accumulator=0}
}
function update(message){
  run.textContent=running?'暂停':hasStarted?'继续摆动':'开始摆动';
  status.textContent=message;
}
function setRunning(next){
  running=next;hasStarted||=next;
  update(next?'摆动中 · 光迹随摆锤移动':'已暂停 · 光迹已保留');sync();
}
function release(){
  const held=drag;drag=null;
  if(held?.el.hasPointerCapture(held.id))held.el.releasePointerCapture(held.id);
}
targets.forEach((el,index)=>{
  el.addEventListener('pointerdown',e=>{
    if(drag||e.button!==0)return;
    drag={id:e.pointerId,el};el.setPointerCapture(e.pointerId);sync();
    update('拖动中 · 松手开始留下光迹');
  });
  el.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    const matrix=rig.getScreenCTM();
    if(!matrix)return;
    const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    state=aim(state,index,x,y);renderRig();
  });
  el.addEventListener('pointerup',e=>{if(e.pointerId===drag?.id){release();setRunning(true)}});
  for(const event of ['pointercancel','lostpointercapture']){
    el.addEventListener(event,e=>{if(e.pointerId===drag?.id){release();setRunning(false)}});
  }
});
run.addEventListener('click',()=>{release();setRunning(!running)});
get('nudge').addEventListener('click',()=>{
  release();preset=(preset+1)%presets.length;state=[...presets[preset],0,0];running=false;
  update('换好了起点 · 开始摆动观察新轨迹');renderRig();sync();
});
get('reset').addEventListener('click',()=>{
  release();state=[...INITIAL];preset=0;hue=171;segments=[];running=false;hasStarted=false;
  sync();renderRig();redraw();update('已重置 · 可直接拖动摆锤');
});
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(stage);
new ResizeObserver(resize).observe(stage);
document.addEventListener('visibilitychange',sync);
renderRig();resize();
