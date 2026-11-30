// Equal masses and lengths. Angles are from vertical down; y increases down.
export const DT = 1 / 240;
export const SIZE = Object.freeze({width: 640, height: 500, x: 320, y: 250, length: 112});
export const INITIAL = Object.freeze([1.83, 2.26, 0, 0]);
export function positions([a,b]) {
  const {x,y,length}=SIZE;
  const first={x:x+length*Math.sin(a),y:y+length*Math.cos(a)};
  return {first,second:{x:first.x+length*Math.sin(b),y:first.y+length*Math.cos(b)}};
}
function slope([a,b,wa,wb]) {
  const d=a-b,s=Math.sin(d),c=Math.cos(d),g=9.81/1.1;
  const f1=-2*g*Math.sin(a)-wb*wb*s,f2=-g*Math.sin(b)+wa*wa*s,denom=2-c*c;
  return [wa,wb,(f1-c*f2)/denom,(2*f2-c*f1)/denom];
}
export function step(s,dt=DT) {
  const add=(k,t)=>s.map((v,i)=>v+k[i]*t);
  const k1=slope(s),k2=slope(add(k1,dt/2)),k3=slope(add(k2,dt/2)),k4=slope(add(k3,dt));
  return s.map((v,i)=>v+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6);
}
export function aim([a,b],target,x,y) {
  const anchor=target===0?SIZE:positions([a,b]).first;
  const dx=x-anchor.x,dy=y-anchor.y;
  if(Math.hypot(dx,dy)<1)return [a,b,0,0];
  const angle=Math.atan2(dx,dy);
  return target===0?[angle,b,0,0]:[a,angle,0,0];
}
export function energy([a,b,wa,wb]) {
  return wa*wa+wb*wb/2+wa*wb*Math.cos(a-b)-(9.81/1.1)*(2*Math.cos(a)+Math.cos(b));
}
