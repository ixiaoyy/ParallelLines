import * as THREE from "three";
import { TREE_CONFIG } from "../constants";
import type { HangingCard } from "../types";

// 每层在圆周上错开半个枝距；编号在投递、聚散和阅读期间不变。
const levels = [0.48, 0.33, 0.65, 0.23, 0.59, 0.76, 0.12, 0.89];
const branchesPerLevel = 16;
const branches = levels.flatMap((level, row) =>
  Array.from({ length: branchesPerLevel }, (_, i) => {
    const angle = (i + (row % 2) / 2) * Math.PI * 2 / branchesPerLevel;
    const x = Math.sin(angle), z = Math.cos(angle);
    const r = (1 - level) * TREE_CONFIG.treeRadius;
    return {
      angle,
      resting: new THREE.Vector3(x * r, (level - 0.5) * TREE_CONFIG.treeHeight, z * r),
      scattered: new THREE.Vector3(x * 3.4, (level - 0.44) * 5.8 + 0.36, z * 1.55),
    };
  }),
);

/** 把枝头在当前聚散进度下的树内坐标写入 out；飞行终点和折纸共用。 */
export function wishBranchPosition(branch: number, progress: number, out: THREE.Vector3) {
  const t = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  return out.lerpVectors(branches[branch].scattered, branches[branch].resting, t);
}

/** 服务端保存树形坐标；所有浏览器按相同挂件顺序匹配最近空枝，最多 120 件、128 个枝位。 */
export function sharedBranches(items: {id:string;place:readonly number[]}[]) {
  const assigned=new Map<string,number>(), used=new Set<number>();
  for(const item of items){
    let best=0,min=Infinity;
    branches.forEach(({resting:p},i)=>{
      if(used.has(i))return;
      const d=(p.x-item.place[0])**2+(p.y-item.place[1])**2+(p.z-item.place[2])**2;
      if(d<min){min=d;best=i;}
    });
    assigned.set(item.id,best);used.add(best);
  }
  return assigned;
}

/** 新挂件优先树正面，再依次取其余空枝；返回标准 API 的三维坐标，不发送本地数据。 */
export function sharedPlace(items:{id:string;place:readonly number[]}[],preferred?:number):[number,number,number]{
  const taken=new Set(sharedBranches(items).values());
  const i=preferred!==undefined&&!taken.has(preferred)?preferred:branches.findIndex((_,n)=>!taken.has(n));
  return branches[Math.max(0,i)].resting.toArray();
}

/** 按发送时的视角选一个空枝头，优先眼前中段，并和已有折纸留出点按间距。 */
export function chooseWishBranch(tree: THREE.Group, camera: THREE.Camera, progress: number,
  cards: HangingCard[], size: { width: number; height: number }) {
  tree.updateWorldMatrix(true, false);
  const eye = tree.worldToLocal(camera.getWorldPosition(new THREE.Vector3()));
  const bearing = Math.atan2(eye.x, eye.z);
  const occupied = new Set(cards.map(card => card.branch));
  const point = new THREE.Vector3();
  const project = (branch: number) => wishBranchPosition(branch, progress, point)
    .applyMatrix4(tree.matrixWorld).project(camera);
  const placed = cards.map(card => project(card.branch).clone());
  let best = 0, bestScore = Infinity;
  for (let i = 0; i < branches.length; i++) {
    if (occupied.has(i)) continue;
    const p = project(i);
    const x = p.x * size.width / 2, y = p.y * size.height / 2;
    // 近似距离按屏幕像素衡量，横屏与竖屏都避开背面和挤在一起的纸。
    const facing = Math.cos(branches[i].angle - bearing);
    let score = Math.hypot(x, y - size.height * 0.035) + (1 - facing) * 24;
    if (facing < 0.3 || Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.82) score += size.height * 2;
    for (const other of placed) {
      const gap = Math.hypot(x - other.x * size.width / 2, y - other.y * size.height / 2);
      score += Math.max(0, 48 - gap) * 3;
    }
    if (score < bestScore) { best = i; bestScore = score; }
  }
  return best;
}
