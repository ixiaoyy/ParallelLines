import * as Three from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createWishHangings, type BranchPoint } from "./scene-hangings";
import { generateSpiralPath, generateTreeAttributes, TREE_CONFIG } from "./upstream-geometry";
import {
  FoliageMaterialFragment,
  FoliageMaterialVertex,
  RibbonParticleMaterialFragment,
  RibbonParticleMaterialVertex,
} from "./upstream-shaders";

export type { BranchPoint } from "./scene-hangings";

// 粒子分布、雪花漂移与光带采样移植自 SUertee；在这里接到原生 Three.js 的渲染循环。
export function mountWishScene(
  host: HTMLElement,
  onTourChange: (active: boolean) => void,
) {
  const renderer = new Three.WebGLRenderer({ alpha: true, antialias: true });
  const scene = new Three.Scene();
  const camera = new Three.PerspectiveCamera(38, 1, 0.1, 140);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  host.prepend(renderer.domElement);
  const startPosition = new Three.Vector3(0, 3, 39);
  camera.position.copy(startPosition);
  const controls = new OrbitControls(camera, renderer.domElement);
  const minPolar = 0.45;
  const maxPolar = 1.95;
  controls.enablePan = false;
  // 沿鼠标/双指中心靠近选中的枝叶，不把控制权交给摄像头。
  controls.zoomToCursor = true;
  controls.minDistance = 7;
  controls.maxDistance = 56;
  controls.minPolarAngle = minPolar;
  controls.maxPolarAngle = maxPolar;
  controls.update();

  // 近景上下拖改为沿树身平移，保留左右绕看与滚轮/双指缩放；拉远时平滑归中全景。
  const activePointers = new Map<number, { x: number; y: number }>();
  let lockedPolar = false;
  function verticalLimit(distance: number) {
    const halfFov = Three.MathUtils.degToRad(camera.fov * 0.5);
    const fullDist = (TREE_CONFIG.treeHeight * 0.52) / Math.tan(halfFov);
    return 8.8 * (1 - Three.MathUtils.smoothstep(distance, 11, fullDist));
  }
  function clampTargetToTree() {
    if (rideStarted !== null) return;
    const distance = camera.position.distanceTo(controls.target);
    const limitY = verticalLimit(distance);
    const nextY = Three.MathUtils.clamp(controls.target.y, -limitY, limitY);
    const coneRadiusAtY = ((TREE_CONFIG.treeHeight * 0.55 - Math.abs(nextY)) / TREE_CONFIG.treeHeight)
      * TREE_CONFIG.treeRadius;
    const radialBlend = 1 - Three.MathUtils.smoothstep(distance, 18, 36);
    const maxRadial = Math.max(0, coneRadiusAtY * 1.1) * radialBlend;
    const radial = Math.hypot(controls.target.x, controls.target.z);
    const radialScale = radial > maxRadial && radial > 1e-5 ? maxRadial / radial : 1;
    const nextX = controls.target.x * radialScale;
    const nextZ = controls.target.z * radialScale;
    const dx = nextX - controls.target.x;
    const dy = nextY - controls.target.y;
    const dz = nextZ - controls.target.z;
    if (Math.abs(dx) > 1e-5 || Math.abs(dy) > 1e-5 || Math.abs(dz) > 1e-5) {
      controls.target.set(nextX, nextY, nextZ);
      camera.position.x += dx;
      camera.position.y += dy;
      camera.position.z += dz;
    }
  }
  function releasePolarLock() {
    if (!lockedPolar) return;
    lockedPolar = false;
    controls.minPolarAngle = minPolar;
    controls.maxPolarAngle = maxPolar;
  }
  function onPointerDown(event: PointerEvent) {
    if (rideStarted !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size === 1 && verticalLimit(camera.position.distanceTo(controls.target)) > 0.2) {
      const polar = Three.MathUtils.clamp(controls.getPolarAngle(), minPolar, maxPolar);
      controls.minPolarAngle = polar;
      controls.maxPolarAngle = polar;
      lockedPolar = true;
    } else {
      releasePolarLock();
    }
  }
  function onPointerMove(event: PointerEvent) {
    const previousPoint = activePointers.get(event.pointerId);
    if (!previousPoint) return;
    const dy = event.clientY - previousPoint.y;
    previousPoint.x = event.clientX;
    previousPoint.y = event.clientY;
    if (rideStarted !== null || activePointers.size !== 1 || !lockedPolar) return;
    const distance = camera.position.distanceTo(controls.target);
    const limitY = verticalLimit(distance);
    if (limitY <= 0.05 || !host.clientHeight) return;
    const visibleHeight = 2 * distance * Math.tan(Three.MathUtils.degToRad(camera.fov * 0.5));
    const shiftY = (dy / host.clientHeight) * visibleHeight;
    controls.target.y += shiftY;
    camera.position.y += shiftY;
    clampTargetToTree();
  }
  function onPointerEnd(event: PointerEvent) {
    activePointers.delete(event.pointerId);
    if (activePointers.size !== 1) releasePolarLock();
  }
  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", onPointerDown, { capture: true });
  window.addEventListener("pointermove", onPointerMove, { capture: true });
  window.addEventListener("pointerup", onPointerEnd, { capture: true });
  window.addEventListener("pointercancel", onPointerEnd, { capture: true });
  controls.addEventListener("change", clampTargetToTree);

  const materials: Three.Material[] = [];
  const geometries: Three.BufferGeometry[] = [];
  const additive = { transparent: true, depthWrite: false, blending: Three.AdditiveBlending };
  function points(attributes: Record<string, [Float32Array, number]>, material: Three.Material) {
    const geometry = new Three.BufferGeometry();
    for (const [key, [array, size]] of Object.entries(attributes)) {
      geometry.setAttribute(key, new Three.BufferAttribute(array, size));
    }
    const mesh = new Three.Points(geometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    geometries.push(geometry);
    materials.push(material);
    return geometry;
  }
  const foliageMaterial = new Three.ShaderMaterial({
    ...additive,
    uniforms: {
      uTime: { value: 0 }, uProgress: { value: 0 }, uBoost: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() }, uSize: { value: 7.2 },
    },
    vertexShader: FoliageMaterialVertex, fragmentShader: FoliageMaterialFragment,
  });
  const foliage = generateTreeAttributes(TREE_CONFIG.foliageCount, "foliage");
  points({
    position: [foliage.chaosPositions, 3], aTargetPosition: [foliage.targetPositions, 3],
    aScale: [foliage.scales, 1], aColor: [foliage.colors, 3],
  }, foliageMaterial);

  const ribbonPath = generateSpiralPath(TREE_CONFIG.treeHeight, TREE_CONFIG.treeRadius + 0.2, 5.5);
  const ridePath = generateSpiralPath(TREE_CONFIG.treeHeight, TREE_CONFIG.treeRadius + 10, 1.6);
  const count = 5000;
  const positions = new Float32Array(count * 3);
  const progress = new Float32Array(count);
  const scale = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const point = ribbonPath.getPointAt(t);
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * 0.4;
    positions.set([
      point.x + Math.cos(angle) * radius, point.y + (Math.random() - 0.5) * 0.3,
      point.z + Math.sin(angle) * radius,
    ], i * 3);
    progress[i] = t;
    scale[i] = Math.random();
  }
  const ribbonMaterial = new Three.ShaderMaterial({
    ...additive,
    uniforms: {
      uTime: { value: 0 }, uVisibleProgress: { value: 0 }, uOpacityMultiplier: { value: 0.56 },
      uColor: { value: new Three.Color("#fcd34d") },
    },
    vertexShader: RibbonParticleMaterialVertex, fragmentShader: RibbonParticleMaterialFragment,
  });
  points({ position: [positions, 3], aProgress: [progress, 1], aScale: [scale, 1] }, ribbonMaterial);
  const hangings = createWishHangings(scene);

  // 给树梢和枝头固定的暖光，减少粒子远看时只剩轮廓的情况。
  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = lightCanvas.height = 64;
  const paint = lightCanvas.getContext("2d")!;
  const glow = paint.createRadialGradient(32, 32, 1, 32, 32, 31);
  glow.addColorStop(0, "#fffdf0");
  glow.addColorStop(0.16, "#ffe8a8");
  glow.addColorStop(0.33, "#ffcb6c80");
  glow.addColorStop(1, "#ff983600");
  paint.fillStyle = glow;
  paint.fillRect(0, 0, 64, 64);
  const lightTexture = new Three.CanvasTexture(lightCanvas);
  const tipMaterial = new Three.SpriteMaterial({ ...additive, map: lightTexture });
  const tip = new Three.Sprite(tipMaterial);
  tip.position.set(0, TREE_CONFIG.treeHeight / 2 + 0.1, 0);
  tip.scale.set(2.2, 2.2, 1);
  scene.add(tip);
  materials.push(tipMaterial);
  const accents = generateTreeAttributes(95, "ornament");
  const lightMaterial = new Three.PointsMaterial({
    ...additive, map: lightTexture, size: 0.48, vertexColors: true,
  });
  points({
    position: [accents.targetPositions, 3], color: [accents.colors, 3],
  }, lightMaterial);

  const flakes = 1200;
  const snow = new Float32Array(flakes * 3);
  const speeds = new Float32Array(flakes);
  const offsets = new Float32Array(flakes);
  for (let i = 0; i < flakes; i++) {
    snow.set([(Math.random() - 0.5) * 100, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 60], i * 3);
    speeds[i] = 1.5 + Math.random() * 3;
    offsets[i] = Math.random() * 100;
  }
  const snowGeometry = points({ position: [snow, 3] }, new Three.PointsMaterial({
    ...additive, color: "#dce9ff", size: 0.1, opacity: 0.55,
  }));
  const coneGeometry = new Three.ConeGeometry(TREE_CONFIG.treeRadius, TREE_CONFIG.treeHeight, 32);
  const coneMaterial = new Three.MeshBasicMaterial({ side: Three.DoubleSide });
  const cone = new Three.Mesh(coneGeometry, coneMaterial);
  const raycaster = new Three.Raycaster();
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.fov = width / height < 0.85 ? 51 : 38;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    hangings.resize(camera, height, renderer.getPixelRatio());
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  const started = performance.now();
  let previous = started;
  let rideStarted: number | null = null;
  const returnPosition = new Three.Vector3();
  const returnFacing = new Three.Quaternion();
  const returnTarget = new Three.Vector3();
  let frame = 0;
  function draw(now: number) {
    const elapsed = (now - started) / 1000;
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    const still = reducedMotion.matches;
    const morph = still ? 1 : Math.min(elapsed / 3.5, 1);
    tipMaterial.opacity = lightMaterial.opacity = Math.max(0, (morph - 0.72) / 0.28);
    foliageMaterial.uniforms.uProgress.value = morph;
    foliageMaterial.uniforms.uTime.value = still ? 0 : elapsed;
    ribbonMaterial.uniforms.uTime.value = still ? 0 : elapsed;
    ribbonMaterial.uniforms.uVisibleProgress.value = still ? 1 : Math.min(Math.max(0, elapsed - 1.3) / 3, 1);
    if (!still) {
      for (let i = 0; i < flakes; i++) {
        snow[i * 3] += Math.sin(elapsed * 0.5 + offsets[i]) * 3 * dt * morph;
        snow[i * 3 + 1] -= speeds[i] * dt * (0.2 + 0.8 * morph);
        if (snow[i * 3 + 1] < -40) {
          snow.set([(Math.random() - 0.5) * 100, 40 + Math.random() * 15, (Math.random() - 0.5) * 60], i * 3);
        }
      }
      snowGeometry.getAttribute("position").needsUpdate = true;
    }
    // 沿上游螺旋取样；演示可中途退出，恢复可拖动的全景。
    if (rideStarted !== null) {
      const t = (now - rideStarted) / 15000;
      if (still || t >= 1) stopRide();
      else {
        const position = ridePath.getPointAt(Math.max(t, 0));
        camera.position.copy(position);
        camera.lookAt(position.clone().add(ridePath.getTangentAt(Math.max(t, 0))).lerp(
          new Three.Vector3(0, position.y, 0), 0.65,
        ));
        // 起落时过渡到用户原来的观察位置，避免镜头从全景突然跳进树里。
        const mix = Three.MathUtils.smoothstep(Math.min(t, 1 - t), 0, 0.12);
        camera.position.lerpVectors(returnPosition, position, mix);
        camera.quaternion.slerp(returnFacing, 1 - mix);
      }
    }
    hangings.draw(camera, now, morph, still);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }
  function stopRide() {
    rideStarted = null;
    controls.target.copy(returnTarget);
    camera.position.copy(returnPosition);
    camera.quaternion.copy(returnFacing);
    controls.enabled = true;
    controls.update();
    onTourChange(false);
  }
  frame = requestAnimationFrame(draw);
  return {
    pickBranch(event: PointerEvent): BranchPoint | undefined {
      if (rideStarted !== null) return undefined;
      const rect = host.getBoundingClientRect();
      camera.updateMatrixWorld();
      raycaster.setFromCamera(new Three.Vector2(
        (event.clientX - rect.left) / rect.width * 2 - 1,
        1 - (event.clientY - rect.top) / rect.height * 2,
      ), camera);
      return raycaster.intersectObject(cone)[0]?.point.multiplyScalar(1.025).toArray();
    },
    pickHanging(event: PointerEvent): string | undefined {
      if (rideStarted !== null) return undefined;
      return hangings.pick(camera, host.getBoundingClientRect(), event);
    },
    syncHangings: hangings.sync,
    pulse: hangings.pulse,
    tour() {
      if (rideStarted !== null) stopRide();
      else if (!reducedMotion.matches) {
        activePointers.clear();
        releasePolarLock();
        returnTarget.copy(controls.target);
        returnPosition.copy(camera.position);
        returnFacing.copy(camera.quaternion);
        rideStarted = performance.now();
        controls.enabled = false;
        onTourChange(true);
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown, { capture: true });
      window.removeEventListener("pointermove", onPointerMove, { capture: true });
      window.removeEventListener("pointerup", onPointerEnd, { capture: true });
      window.removeEventListener("pointercancel", onPointerEnd, { capture: true });
      controls.removeEventListener("change", clampTargetToTree);
      controls.dispose();
      hangings.dispose();
      [...geometries, coneGeometry].forEach((geometry) => geometry.dispose());
      [...materials, coneMaterial].forEach((material) => material.dispose());
      lightTexture.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
