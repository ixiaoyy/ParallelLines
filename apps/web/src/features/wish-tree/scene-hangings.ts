import * as Three from "three";

import type { WishKind, WishOrnament } from "./shared-api";
import { TREE_CONFIG } from "./upstream-geometry";

export type BranchPoint = [number, number, number];

export interface SceneHanging {
  id: string;
  kind: WishKind;
  place: BranchPoint;
  ornament?: WishOrnament;
  photo?: string;
  /** 仅未封缄卡片/已拆信件的简短摘要；封存信件严禁传入正文。 */
  preview?: string;
  /** 只带封着时可公开的日期；正文不进入 3D 渲染。 */
  sealedDate?: string;
  blessed?: boolean;
}

const DETAIL_FULL_DISTANCE = 11.5;
const DETAIL_FADE_DISTANCE = 22;
const LIGHT_SECONDS = 0.64;
const LIGHT_DIAMETER = 0.115;
const HIT_ALPHA = 0.48;
const PHOTO_WIDTH = 0.50;
const PHOTO_HEIGHT = 0.60;

/** 按镜头到挂点的场景距离切换层级；原版拍立得高约 0.7 场景单位。 */
export function hangingDetail(distance: number): number {
  return 1 - Three.MathUtils.smoothstep(distance, DETAIL_FULL_DISTANCE, DETAIL_FADE_DISTANCE);
}

/** 收进枝叶表面，不改共享数据里的坐标；兼容旧版落在树外的默认位置。 */
export function hangingAnchor([x, y, z]: BranchPoint): Three.Vector3 {
  const half = TREE_CONFIG.treeHeight / 2;
  const height = Three.MathUtils.clamp(y, -half + 0.24, half - 0.24);
  const radius = Math.hypot(x, z);
  const edge = ((half - height) / TREE_CONFIG.treeHeight) * TREE_CONFIG.treeRadius * 0.99;
  const scale = radius > edge ? edge / radius : 1;
  return new Three.Vector3(x * scale, height, z * scale);
}

/** 只对目标光点做一次短促增强，不影响原树的粒子着色器。 */
export function hangingPulse(ageSeconds: number): number {
  if (ageSeconds < 0 || ageSeconds >= LIGHT_SECONDS) return 0;
  return (1 - ageSeconds / LIGHT_SECONDS) ** 2;
}

const pointVertex = `
  uniform float uFocal;
  attribute vec2 aLight;
  varying float vAlpha;
  varying float vSpark;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vAlpha = aLight.x;
    vSpark = aLight.y;
    gl_PointSize = clamp(${LIGHT_DIAMETER.toFixed(3)} * (1.0 + vSpark * 0.72) * uFocal
      / max(0.5, -mv.z), 1.0, 28.0);
  }
`;

const pointFragment = `
  varying float vAlpha;
  varying float vSpark;
  void main() {
    float radius = length(gl_PointCoord.xy - 0.5) * 2.0;
    if (radius > 1.0 || vAlpha < 0.01) discard;
    float glow = pow(1.0 - radius, 1.5);
    vec3 light = mix(vec3(0.85, 0.67, 0.34), vec3(1.0, 0.91, 0.61), vSpark);
    gl_FragColor = vec4(light, vAlpha * glow);
  }
`;

interface Model {
  node: Three.Group;
  materials: Three.Material[];
  releaseImages: Array<() => void>;
}

interface HangingRecord {
  item: SceneHanging;
  anchor: Three.Vector3;
  model?: Model;
  detail: number;
  litAt: number | null;
}

type ViewportBox = Pick<DOMRect, "left" | "top" | "width" | "height">;
type PointerSample = Pick<PointerEvent, "clientX" | "clientY" | "pointerType">;

function starGeometry() {
  const outline = new Three.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5;
    const radius = i % 2 === 0 ? 0.17 : 0.078;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) outline.moveTo(x, y);
    else outline.lineTo(x, y);
  }
  outline.closePath();
  return new Three.ExtrudeGeometry(outline, { depth: 0.029, bevelEnabled: false });
}

/** 可见内容才建低面数模型，照片预览生成小纹理而不是把整张大图送到显卡。 */
function makeHangingModels() {
  const photoFrame = new Three.BoxGeometry(PHOTO_WIDTH, PHOTO_HEIGHT, 0.025);
  const photoFace = new Three.PlaneGeometry(0.422, 0.437);
  const card = new Three.BoxGeometry(0.43, 0.54, 0.02);
  const cardFace = new Three.PlaneGeometry(0.382, 0.478);
  const envelope = new Three.BoxGeometry(0.48, 0.34, 0.029);
  const dateFace = new Three.PlaneGeometry(0.375, 0.090);
  const wax = new Three.CircleGeometry(0.039, 12);
  const fold = new Three.Shape().moveTo(-0.231, 0.163).lineTo(0.231, 0.163)
    .lineTo(0, -0.018).lineTo(-0.231, 0.163);
  const flap = new Three.ShapeGeometry(fold);
  const loop = new Three.TorusGeometry(0.028, 0.007, 5, 11);
  const star = starGeometry();
  const ball = new Three.SphereGeometry(0.143, 14, 10);
  const bell = new Three.LatheGeometry([
    [0, -0.115], [0.137, -0.115], [0.140, -0.087], [0.105, -0.060],
    [0.076, 0.032], [0.051, 0.098], [0, 0.119],
  ].map(([x, y]) => new Three.Vector2(x, y)), 14);
  const bead = new Three.SphereGeometry(0.032, 8, 6);
  const geometries = [photoFrame, photoFace, card, cardFace, envelope, dateFace, wax, flap, loop, star, ball, bell, bead];

  function make(item: SceneHanging, anchor: Three.Vector3): Model {
    const node = new Three.Group();
    node.userData.hangingId = item.id;
    const materials: Three.Material[] = [];
    const releaseImages: Array<() => void> = [];
    node.position.copy(anchor);
    // 照片/信沿枝条朝外，绕到背面能看见纸背，而不是一直正对屏幕。
    node.rotation.set(-0.07, Math.atan2(anchor.x, anchor.z), item.kind === "photo" ? -0.11 : 0.04, "YXZ");
    node.visible = false;

    function add(geometry: Three.BufferGeometry, material: Three.Material, y = 0, z = 0) {
      const part = new Three.Mesh(geometry, material);
      part.position.set(0, y, z);
      materials.push(material);
      node.add(part);
    }
    function paper(color: string) {
      return new Three.MeshBasicMaterial({ color, transparent: true });
    }
    function metal(color: string) {
      return new Three.MeshPhongMaterial({
        color, specular: "#ffe5ae", shininess: 65, transparent: true,
      });
    }

    if (item.kind === "photo") {
      add(photoFrame, paper("#e8ddbd"), -0.29);
      const material = paper("#766858");
      if (item.photo) {
        const installed = usePhotoTexture(item.photo, material);
        if (installed) releaseImages.push(installed);
      }
      add(photoFace, material, -0.254, 0.014);
    } else if (item.kind === "letter") {
      add(envelope, paper("#e7d9b7"), -0.18);
      add(flap, paper("#cdbd94"), -0.18, 0.017);
      add(wax, paper(item.sealedDate ? "#985045" : "#c49b61"), -0.19, 0.019);
      if (item.sealedDate) {
        const texture = makeDateTexture(item.sealedDate);
        if (texture) {
          add(dateFace, new Three.MeshBasicMaterial({
            map: texture, color: "#fff6df", transparent: true,
          }), -0.269, 0.020);
          releaseImages.push(() => texture.dispose());
        }
      }
    } else if (item.kind === "card") {
      add(card, paper("#f3e7cc"), -0.25);
      const texture = makeWishNoteTexture(item.preview);
      if (texture) {
        add(cardFace, new Three.MeshBasicMaterial({
          map: texture, color: "#fffbf0", transparent: true,
        }), -0.25, 0.012);
        releaseImages.push(() => texture.dispose());
      } else {
        add(wax, paper("#9b4334"), -0.12, 0.012);
      }
    } else if (item.ornament === "bell") {
      add(bell, metal("#d4a143"), -0.13);
      add(bead, metal("#bd8436"), -0.246);
    } else if (item.ornament === "ball") {
      add(ball, metal("#b24445"), -0.17);
    } else {
      add(star, metal("#dcb467"), -0.16);
    }
    add(loop, metal("#c19b50"), 0.015);
    return { node, materials, releaseImages };
  }
  return { make, dispose: () => geometries.forEach((geometry) => geometry.dispose()) };
}

function usePhotoTexture(url: string, material: Three.MeshBasicMaterial) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const context = canvas.getContext("2d");
  if (!context) return;
  const image = new Image();
  let texture: Three.CanvasTexture | undefined;
  image.onload = () => {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) return;
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, 192, 192);
    texture = new Three.CanvasTexture(canvas);
    texture.colorSpace = Three.SRGBColorSpace;
    material.map = texture;
    material.color.set("#f8f1e5");
    material.needsUpdate = true;
  };
  image.src = url;
  return () => {
    image.onload = null;
    texture?.dispose();
  };
}

function makeDateTexture(date: string) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#53402c";
  context.font = "42px system-ui";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(date, 128, 31);
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  return texture;
}

function makeWishNoteTexture(preview?: string) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 224;
  canvas.height = 280;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.fillStyle = "#fbf4e3";
  context.fillRect(0, 0, 224, 280);
  context.strokeStyle = "rgba(168, 138, 92, 0.34)";
  context.lineWidth = 2;
  context.strokeRect(8, 8, 208, 264);
  // 折痕与信纸横线
  context.strokeStyle = "rgba(160, 130, 84, 0.22)";
  context.lineWidth = 1.5;
  for (let y = 66; y <= 222; y += 39) {
    context.beginPath();
    context.moveTo(20, y);
    context.lineTo(204, y);
    context.stroke();
  }
  context.fillStyle = "rgba(154, 60, 46, 0.82)";
  context.fillRect(178, 232, 22, 22);
  const clean = (preview ?? "").replace(/\s+/g, " ").trim();
  if (clean) {
    context.fillStyle = "#352617";
    context.font = '24px "LXGW WenKai Screen", "Kaiti SC", "STKaiti", "KaiTi", serif';
    context.textBaseline = "bottom";
    const chars = [...clean];
    for (let row = 0; row < 4 && row * 7 < chars.length; row++) {
      const slice = chars.slice(row * 7, (row + 1) * 7).join("");
      const suffix = row === 3 && chars.length > 28 ? "…" : "";
      context.fillText(slice + suffix, 22, 62 + row * 39);
    }
  }
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  return texture;
}

/** 独立挂件层：远处批量渲染光点，近处原位呈现缩小的实体。 */
export function createWishHangings(scene: Three.Scene) {
  const root = new Three.Group();
  const pointGeometry = new Three.BufferGeometry();
  const pointMaterial = new Three.ShaderMaterial({
    uniforms: { uFocal: { value: 1 } },
    vertexShader: pointVertex,
    fragmentShader: pointFragment,
    transparent: true,
    depthWrite: false,
    blending: Three.AdditiveBlending,
  });
  const points = new Three.Points(pointGeometry, pointMaterial);
  points.frustumCulled = false;
  const ambient = new Three.AmbientLight("#fff1dd", 1.65);
  const key = new Three.DirectionalLight("#fff2d1", 2.25);
  key.position.set(-3, 7, 9);
  // 上游树、飘雪和金带都是不受灯光影响的材质；灯光只改变近处挂件。
  root.add(points, ambient, key);
  scene.add(root);
  const models = makeHangingModels();
  const records = new Map<string, HangingRecord>();
  const screen = new Three.Vector3();
  const cursor = new Three.Vector2();
  const ray = new Three.Raycaster();
  let pointPositions = new Float32Array(0);
  let pointWeights = new Float32Array(0);
  let weights = new Three.BufferAttribute(pointWeights, 2).setUsage(Three.DynamicDrawUsage);
  pointGeometry.setAttribute("position", new Three.BufferAttribute(pointPositions, 3));
  pointGeometry.setAttribute("aLight", weights);

  function release(record: HangingRecord) {
    const model = record.model;
    if (!model) return;
    root.remove(model.node);
    model.releaseImages.forEach((dispose) => dispose());
    model.materials.forEach((material) => material.dispose());
    record.model = undefined;
  }

  function sync(items: readonly SceneHanging[]) {
    const kept = new Set(items.map((item) => item.id));
    for (const [id, record] of records) {
      if (kept.has(id)) continue;
      release(record);
      records.delete(id);
    }
    for (const item of items) {
      const record = records.get(item.id);
      if (!record) {
        records.set(item.id, { item, anchor: hangingAnchor(item.place), detail: 0, litAt: -Infinity });
      } else {
        const old = record.item;
        const moved = item.place.some((value, index) => value !== old.place[index]);
        if (moved || item.kind !== old.kind || item.ornament !== old.ornament ||
          item.photo !== old.photo || item.preview !== old.preview ||
          item.sealedDate !== old.sealedDate) release(record);
        if (moved) record.anchor.copy(hangingAnchor(item.place));
        record.item = item;
      }
    }
    if (pointPositions.length !== records.size * 3) {
      pointGeometry.dispose();
      pointPositions = new Float32Array(records.size * 3);
      pointWeights = new Float32Array(records.size * 2);
      weights = new Three.BufferAttribute(pointWeights, 2).setUsage(Three.DynamicDrawUsage);
      pointGeometry.setAttribute("position", new Three.BufferAttribute(pointPositions, 3));
      pointGeometry.setAttribute("aLight", weights);
    }
    let index = 0;
    for (const record of records.values()) record.anchor.toArray(pointPositions, index++ * 3);
    pointGeometry.getAttribute("position").needsUpdate = true;
  }

  function draw(camera: Three.Camera, now: number, morph: number, still: boolean) {
    let index = 0;
    const treeVisible = Three.MathUtils.smoothstep(morph, 0.70, 1);
    for (const record of records.values()) {
      const detail = hangingDetail(camera.position.distanceTo(record.anchor)) * treeVisible;
      // 聚树动画中提前挂上的光点，等树可见再闪一次。
      if (record.litAt === null && treeVisible >= 0.5) record.litAt = now;
      const pulse = still || record.litAt === null ? 0 : hangingPulse((now - record.litAt) / 1000);
      record.detail = detail;
      pointWeights[index++] = Math.max((1 - detail) * (record.item.blessed ? 0.94 : 0.74), pulse) * treeVisible;
      pointWeights[index++] = pulse;
      if (detail > 0.025 && !record.model) {
        record.model = models.make(record.item, record.anchor);
        root.add(record.model.node);
      }
      if (record.model) {
        record.model.node.visible = detail > 0.025;
        for (const material of record.model.materials) material.opacity = detail;
      }
    }
    weights.needsUpdate = true;
  }

  return {
    sync,
    draw,
    resize(camera: Three.PerspectiveCamera, viewportHeight: number, pixelRatio: number) {
      pointMaterial.uniforms.uFocal.value = viewportHeight * pixelRatio
        / (2 * Math.tan(Three.MathUtils.degToRad(camera.fov) / 2));
    },
    pulse(id: string) {
      const record = records.get(id);
      if (record) record.litAt = null;
    },
    /** 近景挂件允许稍大的触碰命中区，但不绘制任何屏幕固定大小的标记。 */
    pick(camera: Three.Camera, rect: ViewportBox, event: PointerSample) {
      const closeNodes = [...records.values()].flatMap((record) =>
        record.detail >= HIT_ALPHA && record.model ? [record.model.node] : [],
      );
      if (!closeNodes.length || !rect.width || !rect.height) return undefined;
      cursor.set(
        (event.clientX - rect.left) / rect.width * 2 - 1,
        1 - (event.clientY - rect.top) / rect.height * 2,
      );
      ray.setFromCamera(cursor, camera);
      // 先命中实际模型，放得很近时也能点照片边缘；小模型才用额外容差。
      const hit = ray.intersectObjects(closeNodes, true)[0]?.object.parent?.userData.hangingId;
      if (typeof hit === "string") return hit;
      let nearest: string | undefined;
      let best = (event.pointerType === "touch" ? 22 : 16) ** 2;
      for (const [id, record] of records) {
        if (record.detail < HIT_ALPHA) continue;
        const centerOffset = record.item.kind === "photo" ? 0.29 : record.item.kind === "card" ? 0.25 : 0.17;
        screen.copy(record.anchor);
        screen.y -= centerOffset;
        screen.project(camera);
        if (screen.z < -1 || screen.z > 1) continue;
        const x = rect.left + (screen.x + 1) * 0.5 * rect.width - event.clientX;
        const y = rect.top + (1 - screen.y) * 0.5 * rect.height - event.clientY;
        const score = x ** 2 + y ** 2;
        if (score < best) { nearest = id; best = score; }
      }
      return nearest;
    },
    dispose() {
      for (const record of records.values()) release(record);
      scene.remove(root);
      pointGeometry.dispose();
      pointMaterial.dispose();
      models.dispose();
    },
  };
}
