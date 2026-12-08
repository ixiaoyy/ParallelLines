import React, { useRef, useMemo, useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { useStore } from "../store";
import { TreeMorphState } from "../types";
import { generateSpiralPath } from "../utils/geometry";
import { TOUCH_LAYOUT, TREE_CONFIG } from "../constants";

const NEAR_DRAG_MARGIN = 1.5;
const HEIGHT_MIN = -9;
const HEIGHT_MAX = 10;
const DRAG_SLOP = 4;
const TOUCH_MAX_DISTANCE = 100;
const touchActions = {
  one: CameraControlsImpl.ACTION.TOUCH_ROTATE,
  two: CameraControlsImpl.ACTION.TOUCH_DOLLY_TRUCK,
  three: CameraControlsImpl.ACTION.NONE,
};
const touchPanBounds = new THREE.Box3(new THREE.Vector3(-8, HEIGHT_MIN, -8), new THREE.Vector3(8, HEIGHT_MAX, 8));

function isRideState(state: TreeMorphState) {
  return state === TreeMorphState.RIDE || state === TreeMorphState.RIDE_RIBBON ||
    state === TreeMorphState.RIDE_FIREWORK || state === TreeMorphState.RIDE_PREPARE;
}

/** 同时平移观察目标和镜头，不改变既有焦距或环视角度。 */
function moveAtHeight(controls: CameraControls, target: THREE.Vector3, delta: number, smooth: boolean) {
  controls.getTarget(target);
  const next = THREE.MathUtils.clamp(target.y + delta, HEIGHT_MIN, HEIGHT_MAX);
  if (next !== target.y) void controls.moveTo(target.x, next, target.z, smooth);
}

/** 全景才量取画布上未被控件占用的范围；smooth 决定复位是否沿用相机过渡。 */
function frameOverview(controls: CameraControls, canvas: HTMLCanvasElement, smooth: boolean) {
  if (!TOUCH_LAYOUT) {
    void controls.setLookAt(0, 6, 50, 0, 0, 0, smooth);
    return;
  }
  const { camera } = controls;
  if (!(camera instanceof THREE.PerspectiveCamera)) return;
  const root = canvas.closest('.tree-touch');
  const header = root?.querySelector('.tree-ui-top')?.getBoundingClientRect();
  const dock = root?.querySelector('.tree-ui-bottom')?.getBoundingClientRect();
  const rect = canvas.getBoundingClientRect();
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  // 左右沿用工具栏的安全区，上下各留 8px 给星芒和底灯的辉光。
  const halfWidth = header ? Math.min(cx - header.left, header.right - cx) : rect.width / 2 - 8;
  const top = (header?.bottom ?? rect.top) + 8, bottom = (dock?.top ?? rect.bottom) - 8;
  if (halfWidth <= 0 || bottom <= top) return;
  const focal = rect.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2));
  const upper = (cy - top) / focal, lower = (cy - bottom) / focal;

  // 在固定俯角下取顶星最高点和最靠近镜头的灯圈前缘，避免按平面树高估算时裁掉前缘。
  const tilt = Math.atan2(6, 50), sin = Math.sin(tilt), cos = Math.cos(tilt);
  const radius = TREE_CONFIG.treeRadius * 1.5 + 0.1;
  const ringY = -TREE_CONFIG.treeHeight / 2 - 0.6;
  const axis = new THREE.Vector3(1, 0, 0);
  const tip = new THREE.Vector3(0, TREE_CONFIG.treeHeight / 2 + 0.9, 0).applyAxisAngle(axis, tilt);
  const rim = new THREE.Vector3(0, ringY, radius).applyAxisAngle(axis, tilt);
  // 两端各自的透视深度不同；同时满足上下边界和外圈左右切线，才是整树所需的最近距离。
  const fitHeight = (tip.y - rim.y + upper * tip.z - lower * rim.z) / (upper - lower);
  const fitWidth = ringY * sin + radius * Math.hypot(cos, focal / halfWidth);
  const depth = Math.max(fitHeight, fitWidth);
  const up = (tip.y - upper * (depth - tip.z) + rim.y - lower * (depth - rim.z)) / 2;
  const targetY = -2 + up / cos; // Scene 中整棵树的中心向下偏移 2。
  const distance = THREE.MathUtils.clamp(depth - up * Math.tan(tilt), controls.minDistance, controls.maxDistance);
  void controls.setLookAt(0, targetY + distance * sin, distance * cos, 0, targetY, 0, smooth);
}

const CameraRig: React.FC = () => {
  const controlsRef = useRef<CameraControls>(null);
  const {
    treeState,
    gestureTargetX,
    gestureTargetY,
    isCameraEnabled,
    ribbonProgress,
    setMorphProgress,
    setTreeState,
    setRibbonProgress,
  } = useStore((state) => state);
  const { camera, pointer } = useThree();
  const viewportWidth = useThree(state => state.size.width);
  const canvas = useThree(state => state.gl.domElement);
  const homeViewRequest = useStore(state => state.homeViewRequest);
  // 相机控制器本来就监听场景容器；折纸和画布共用它，按着纸拖也能继续看树。
  const surface = useThree(state => state.events.connected || state.gl.domElement) as HTMLElement;

  const rideStartTime = useRef<number | null>(null);
  const fireworkStartTime = useRef<number | null>(null);
  const ribbonFinishTime = useRef<number | null>(null);
  const previousTreeState = useRef(treeState);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!TOUCH_LAYOUT || !controls || !viewportWidth) return;
    // 只限制平移目标；横竖屏宽度变化重新取景，地址栏和键盘改变高度时保留手动视角。
    controls.setBoundary(touchPanBounds);
    if (!isRideState(useStore.getState().treeState)) frameOverview(controls, canvas, false);
  }, [camera, canvas, viewportWidth]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!homeViewRequest || !controls || isRideState(useStore.getState().treeState)) return;
    frameOverview(controls, canvas, !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [canvas, homeViewRequest]);

  // Camera Ride Path
  const ridePath = useMemo(() => {
    // INCREASED RADIUS: treeRadius + 10.0 (Far away view)
    const p = generateSpiralPath(
      TREE_CONFIG.treeHeight,
      TREE_CONFIG.treeRadius + 10.0,
      5.5
    );
    // Apply Y offset of -2 to every point in the curve
    p.points.forEach((pt) => (pt.y -= 2));
    p.updateArcLengths();
    return p;
  }, []);

  // Mouse Wheel Control
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      const state = useStore.getState();
      if (state.isCameraEnabled && state.isHandDetected) return;

      // Disable scroll morph during Cinematic Sequence
      if (isRideState(state.treeState)) return;

      const delta = e.deltaY * 0.0015;
      const current = state.morphProgress;
      const next = Math.max(0, Math.min(1, current + delta));

      state.setMorphProgress(next);

      if (next < 0.1 && state.treeState !== TreeMorphState.SCATTERED) {
        state.setTreeState(TreeMorphState.SCATTERED);
      } else if (next > 0.5 && state.treeState === TreeMorphState.SCATTERED) {
        state.setTreeState(TreeMorphState.TREE_SHAPE);
      }
    };

    surface.addEventListener("wheel", handleWheel, { passive: true });
    return () => surface.removeEventListener("wheel", handleWheel);
  }, [surface]);

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const perspective = camera;
    const element = surface;
    const ownerDocument = element.ownerDocument;
    const activePointers = new Set<number>();
    const target = new THREE.Vector3();
    let drag: {
      id: number; lastY: number; controls: CameraControls; polarSpeed: number; moving: boolean;
    } | undefined;

    function endDrag() {
      if (!drag) return;
      drag.controls.polarRotateSpeed = drag.polarSpeed;
      drag = undefined;
    }

    function onPointerDown(event: PointerEvent) {
      // 单指始终环视；双指平移和捏合缩放交给同一个原版控制器。
      if (TOUCH_LAYOUT && event.pointerType === "touch") return;
      const ink = event.target instanceof Element ? event.target.closest<HTMLElement>(".wish-ink") : null;
      if (ink && ink.scrollHeight > ink.clientHeight) return;
      activePointers.add(event.pointerId);
      if (activePointers.size !== 1) {
        // 双指缩放仍由原版控制器处理，不接着拖单指留下的视角。
        endDrag();
        return;
      }
      const controls = controlsRef.current;
      const state = useStore.getState();
      if (!controls?.enabled || !event.isPrimary || event.button !== 0 ||
        controls.distance > controls.minDistance + NEAR_DRAG_MARGIN ||
        isRideState(state.treeState) || (state.isCameraEnabled && state.isHandDetected)) return;
      drag = {
        id: event.pointerId, lastY: event.clientY, controls,
        polarSpeed: controls.polarRotateSpeed, moving: false,
      };
      // 拉到最近时，竖向拖动沿树身平移；横向仍交给原版环视。
      controls.polarRotateSpeed = 0;
    }

    function onPointerMove(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      const state = useStore.getState();
      if (!drag.controls.enabled || isRideState(state.treeState) ||
        (state.isCameraEnabled && state.isHandDetected)) {
        endDrag();
        return;
      }
      const deltaY = event.clientY - drag.lastY;
      if (!drag.moving && Math.abs(deltaY) < DRAG_SLOP) return;
      const viewportHeight = element.clientHeight;
      if (!viewportHeight) return;
      drag.moving = true;
      drag.lastY = event.clientY;
      const visibleHeight = 2 * drag.controls.distance * Math.tan(THREE.MathUtils.degToRad(perspective.getEffectiveFOV()) / 2);
      moveAtHeight(drag.controls, target, deltaY * visibleHeight / viewportHeight, false);
    }

    function onPointerEnd(event: PointerEvent) {
      activePointers.delete(event.pointerId);
      if (event.pointerId === drag?.id) endDrag();
    }

    function cancelPointers() {
      activePointers.clear();
      endDrag();
    }

    element.addEventListener("pointerdown", onPointerDown, true);
    ownerDocument.addEventListener("pointermove", onPointerMove, true);
    ownerDocument.addEventListener("pointerup", onPointerEnd, true);
    ownerDocument.addEventListener("pointercancel", onPointerEnd, true);
    window.addEventListener("blur", cancelPointers);
    return () => {
      cancelPointers();
      element.removeEventListener("pointerdown", onPointerDown, true);
      ownerDocument.removeEventListener("pointermove", onPointerMove, true);
      ownerDocument.removeEventListener("pointerup", onPointerEnd, true);
      ownerDocument.removeEventListener("pointercancel", onPointerEnd, true);
      window.removeEventListener("blur", cancelPointers);
    };
  }, [camera, surface]);

  // Keyboard Controls
  useEffect(() => {
    const target = new THREE.Vector3();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key))
        return;
      if (e.target instanceof HTMLElement &&
        (e.target.matches("input, textarea, select, .wish-ink") || e.target.isContentEditable)) return;

      const state = useStore.getState();
      const controls = controlsRef.current;
      if (!controls?.enabled || isRideState(state.treeState)) return;
      e.preventDefault();

      const rotSpeed = 0.05;
      const moveSpeed = 0.5;

      switch (e.key) {
        case "ArrowLeft":
          void controls.rotate(-rotSpeed, 0, true);
          break;
        case "ArrowRight":
          void controls.rotate(rotSpeed, 0, true);
          break;
        case "ArrowUp":
          moveAtHeight(controls, target, moveSpeed, true);
          break;
        case "ArrowDown":
          moveAtHeight(controls, target, -moveSpeed, true);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // === STEP 3: APPROACH ===
  useEffect(() => {
    if (treeState === TreeMorphState.RIDE_PREPARE && controlsRef.current) {
      controlsRef.current.enabled = false;

      const startPoint = ridePath.getPointAt(0);
      // Look towards center-ish but also along path
      const tangent = ridePath.getTangentAt(0).normalize();
      const center = new THREE.Vector3(0, startPoint.y, 0);
      const lookTarget = startPoint.clone().add(tangent).lerp(center, 0.3);

      controlsRef.current.setLookAt(
        startPoint.x,
        startPoint.y,
        startPoint.z,
        lookTarget.x,
        lookTarget.y,
        lookTarget.z,
        true
      );

      const timeout = setTimeout(() => {
        setTreeState(TreeMorphState.RIDE);
      }, 1500);

      return () => clearTimeout(timeout);
    }
  }, [treeState, ridePath, setTreeState]);

  // === STEP 5: FINALE POSITIONING ===
  // When entering RIDE_FIREWORK, return camera to Assembly Position (Wide Shot)
  useEffect(() => {
    if (treeState === TreeMorphState.RIDE_FIREWORK && controlsRef.current) {
      controlsRef.current.enabled = false;
      // Move smoothly to the default assembly view
      frameOverview(controlsRef.current, canvas, true);
    }
  }, [canvas, treeState]);

  // Handle Exit Logic
  useEffect(() => {
    const previous = previousTreeState.current;
    previousTreeState.current = treeState;
    if (treeState === TreeMorphState.TREE_SHAPE && controlsRef.current) {
      controlsRef.current.enabled = true;
      rideStartTime.current = null;
      fireworkStartTime.current = null;
      ribbonFinishTime.current = null;
      // 退出旅程返回全景；触屏相机手势只聚散树形，不打断当前拖出的视角。
      if (!TOUCH_LAYOUT || isRideState(previous)) frameOverview(controlsRef.current, canvas, true);
    }
  }, [canvas, treeState]);

  useFrame((state, delta) => {
    // STEP 1: GROW RIBBON
    if (treeState === TreeMorphState.RIDE_RIBBON) {
      const speed = 0.25; // Slower growth (approx 4s)
      const next = Math.min(1, ribbonProgress + delta * speed);
      setRibbonProgress(next);

      // Ribbon reaches top -> Light the Star
      if (next >= 1) {
        if (ribbonFinishTime.current === null) {
          ribbonFinishTime.current = state.clock.elapsedTime;
        }

        // Wait 1.0s for the "Star Lighting" moment before moving camera
        if (state.clock.elapsedTime - ribbonFinishTime.current > 1.0) {
          ribbonFinishTime.current = null;
          setTreeState(TreeMorphState.RIDE_PREPARE);
        }
      }
      return;
    }

    // STEP 2: CAMERA RIDE
    if (treeState === TreeMorphState.RIDE) {
      if (rideStartTime.current === null)
        rideStartTime.current = state.clock.elapsedTime;

      const elapsed = state.clock.elapsedTime - rideStartTime.current;
      const duration = 90; // Cinematic spiral duration
      let u = Math.min(elapsed / duration, 1.0);

      // 1. Position on Curve
      const pos = ridePath.getPointAt(u);
      camera.position.copy(pos);

      // 2. ANGLED VIEW LOGIC
      const tangent = ridePath.getTangentAt(u).normalize();
      const lookAtTangent = pos.clone().add(tangent);
      const center = new THREE.Vector3(0, pos.y, 0);
      const lookTarget = new THREE.Vector3().lerpVectors(
        lookAtTangent,
        center,
        0.3
      );

      camera.lookAt(lookTarget);

      // 3. Free View Offsets (Mouse)
      const targetYaw = -pointer.x * (Math.PI / 3);
      const targetPitch = pointer.y * (Math.PI / 4);
      camera.rotateY(targetYaw);
      camera.rotateX(targetPitch);

      if (controlsRef.current) controlsRef.current.enabled = false;

      // Arrived at Top -> Transition to Fireworks
      if (u >= 1.0) {
        rideStartTime.current = null;
        setTreeState(TreeMorphState.RIDE_FIREWORK);
      }

      return;
    }

    // STEP 3: FINALE (Ambient Fireworks from Assembly View)
    if (treeState === TreeMorphState.RIDE_FIREWORK) {
      if (fireworkStartTime.current === null)
        fireworkStartTime.current = state.clock.elapsedTime;
      const elapsed = state.clock.elapsedTime - fireworkStartTime.current;

      // The camera is moving automatically due to the useEffect above.
      // We just wait here for the show to finish.
      // 2.5s travel time + 10s show = 12.5s total

      if (elapsed > 12.5) {
        fireworkStartTime.current = null;
        setTreeState(TreeMorphState.TREE_SHAPE);
      }
      return;
    }

    // PREPARE PHASE (Already handled by useEffect)
    if (treeState === TreeMorphState.RIDE_PREPARE) {
      if (controlsRef.current) controlsRef.current.enabled = false;
      return;
    }

    // === INTERACTIVE MODE ===
    if (controlsRef.current) {
      if (!controlsRef.current.enabled) controlsRef.current.enabled = true;

      const store = useStore.getState();
      if (
        isCameraEnabled &&
        store.isHandDetected &&
        gestureTargetX !== null &&
        gestureTargetY !== null
      ) {
        const targetAzimuth = gestureTargetX * Math.PI;
        const targetPolar = Math.PI / 2 + gestureTargetY * (Math.PI / 6);
        controlsRef.current.rotateTo(targetAzimuth, targetPolar, true);
      }
    }
  });

  return (
    <CameraControls
      ref={controlsRef}
      makeDefault
      minPolarAngle={1.4}
      maxPolarAngle={1.85}
      minDistance={15}
      maxDistance={TOUCH_LAYOUT ? TOUCH_MAX_DISTANCE : 70}
      smoothTime={TOUCH_LAYOUT ? 0.3 : 1.0}
      dollySpeed={TOUCH_LAYOUT ? 1.15 : 0.5}
      {...(TOUCH_LAYOUT ? { touches: touchActions } : {})}
    />
  );
};

export default CameraRig;
