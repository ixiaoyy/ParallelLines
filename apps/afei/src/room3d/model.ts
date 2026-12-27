import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type Paint = string | T.Material;
type Point = [number, number, number];

/** 建一个局部坐标系；所有家具都以地板为零高、窗户朝向正 Z。 */
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

/** 纯色零件用漫反射材质；屏幕、织物等保留自己的贴图。 */
export function piece(parent: T.Object3D, shape: T.BufferGeometry, paint: Paint, x = 0, y = 0, z = 0) {
  const mat = typeof paint === "string" ? new T.MeshLambertMaterial({ color: paint }) : paint;
  const mesh = new T.Mesh(shape, mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** 以中心和三轴全长摆放家具板件，小零件不细分倒角。 */
export function box(parent: T.Object3D, paint: Paint, x: number, y: number, z: number,
  w: number, h: number, d: number, radius = 0) {
  const shape = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new T.BoxGeometry(w, h, d);
  return piece(parent, shape, paint, x, y, z);
}

/** 三个尺寸为椭球半径；用于柔软织物、手脚和植物。 */
export function oval(parent: T.Object3D, paint: Paint, x: number, y: number, z: number,
  w: number, h: number, d: number) {
  const obj = piece(parent, new T.SphereGeometry(1, 16, 12), paint, x, y, z);
  obj.scale.set(w, h, d);
  return obj;
}

/** 竖直圆柱，上下半径不同时用于花盆和灯罩。 */
export function cylinder(parent: T.Object3D, paint: Paint, x: number, y: number, z: number,
  radius: number, height: number, base = radius) {
  return piece(parent, new T.CylinderGeometry(radius, base, height, 20), paint, x, y, z);
}

/** 按局部坐标控制点弯曲灯线、把手和呆毛。 */
export function cord(parent: T.Object3D, paint: Paint, radius: number, ...points: Point[]) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  return piece(parent, new T.TubeGeometry(path, (points.length - 1) * 5, radius, 7), paint);
}

/** 合并同一部件下不再单独运动的纯色零件；活动件和拾取边界分开打包。 */
export function pack(node: T.Group) {
  node.updateWorldMatrix(true, true);
  const inverse = node.matrixWorld.clone().invert();
  const parts: T.BufferGeometry[] = [];
  const baked: { mesh: T.Mesh; mat: T.MeshLambertMaterial }[] = [];
  node.traverse(child => {
    if (!(child instanceof T.Mesh) || !(child.material instanceof T.MeshLambertMaterial)) return;
    const mat = child.material;
    if (mat.map || mat.vertexColors) return;
    const geo: T.BufferGeometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry;
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, child.matrixWorld));
    const colors = new Float32Array(geo.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) mat.color.toArray(colors, i);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(geo);
    baked.push({ mesh: child, mat });
  });
  if (!parts.length) return;
  const result = mergeGeometries(parts);
  if (!result) throw new Error("阿废的房间零件合并失败");
  piece(node, result, new T.MeshLambertMaterial({ vertexColors: true }));
  baked.forEach(({ mesh, mat }) => {
    mesh.removeFromParent();
    if (mesh.geometry.index) mesh.geometry.dispose();
    mat.dispose();
  });
  parts.forEach(g => g.dispose());
}

/** 生成小尺寸像素画布；按原像素取样，拉近时保留织纹和色块。 */
export function texture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const board = document.createElement("canvas");
  board.width = w;
  board.height = h;
  const c = board.getContext("2d");
  if (!c) throw new Error("无法绘制房间纹理");
  draw(c);
  const map = new T.CanvasTexture(board);
  map.magFilter = T.NearestFilter;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** 平面贴花面朝镜头，铺在地面或桌面时再绕 X 转向。 */
export function plane(parent: T.Object3D, mat: T.Material, x: number, y: number, z: number, w: number, h: number) {
  return piece(parent, new T.PlaneGeometry(w, h), mat, x, y, z);
}

const fade = texture(96, 96, c => {
  const falloff = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  falloff.addColorStop(0, "#fff");
  falloff.addColorStop(.45, "#ffffff8a");
  falloff.addColorStop(1, "#ffffff00");
  c.fillStyle = falloff;
  c.fillRect(0, 0, 96, 96);
});
fade.magFilter = T.LinearFilter;

/** 家具脚下的接触阴影，不为每盏小灯单独渲染阴影贴图。 */
export function shade(parent: T.Object3D, x: number, y: number, z: number, w: number, d: number, opacity = .68) {
  const mat = new T.MeshBasicMaterial({ map: fade, color: "#210d29", transparent: true, opacity, depthWrite: false });
  const shadow = plane(parent, mat, x, y, z, w, d);
  shadow.rotation.x = -Math.PI / 2;
  return shadow;
}

/** 灯泡附近的柔光，随灯的开关控制亮度。 */
export function glow(parent: T.Object3D, color: string, x: number, y: number, z: number, size: number) {
  const halo = new T.Sprite(new T.SpriteMaterial({
    map: fade, color, blending: T.AdditiveBlending, depthWrite: false, opacity: .4,
  }));
  halo.position.set(x, y, z);
  halo.scale.setScalar(size);
  parent.add(halo);
  return halo;
}

/** 释放这次进房拥有的几何体和材质；共享纹理仅释放一次。 */
export function release(scene: T.Scene) {
  const maps = new Set<T.Texture>();
  const mats = new Set<T.Material>();
  scene.traverse(obj => {
    if (obj instanceof T.Mesh || obj instanceof T.LineSegments || obj instanceof T.Points) obj.geometry.dispose();
    if (obj instanceof T.Mesh || obj instanceof T.Sprite || obj instanceof T.LineSegments || obj instanceof T.Points) {
      mats.add(obj.material);
      if (obj.material.map) maps.add(obj.material.map);
    }
  });
  maps.forEach(map => map.dispose());
  mats.forEach(mat => mat.dispose());
}
