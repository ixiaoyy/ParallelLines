import * as T from "three";

const clamp = T.MathUtils.clamp;

/** 镜头可左右转、抬高、聚焦局部；竖屏时同时平移，防止两侧家具永远看不到。 */
export function observeRoom(canvas: HTMLCanvasElement, camera: T.PerspectiveCamera,
  tap: (x: number, y: number) => void, hover: (x: number, y: number) => void, subjectX: () => number) {
  const target = new T.Vector3(), goal = new T.Vector3();
  let aspect = 1, distance = 11, yaw = 0, pitch = 0, zoom = 1;
  let angle = yaw, elevation = pitch, magnification = zoom;
  const active = new Map<number, T.Vector2>();
  let moved = false, pinch = 0;
  const origin = new T.Vector2();
  const listener = new AbortController();
  const options = { signal: listener.signal };
  const narrow = () => aspect < 1.28;

  /** 改用另一种屏幕比例时重取全景，不沿用旧横向偏移。 */
  function home() {
    yaw = narrow() ? .03 : .12;
    pitch = .297;
    zoom = 1;
    goal.set(narrow() ? subjectX() : 0, 1.49, -.44);
  }

  /** 点击家具或通过键盘定位；贴近时仍让物体与地面同时入镜。 */
  function look(point: T.Vector3, factor: number) {
    goal.set(point.x * (narrow() ? .95 : .79), clamp(point.y, .94, 3.19), clamp(point.z, -2.2, 1.23));
    yaw = -point.x * .047;
    pitch = point.y < 1.41 ? .286 : .124;
    zoom = narrow() ? Math.min(1.34, factor) : factor;
  }

  /** 保持光标或双指中心附近的物品在视野内，避免近景切掉房间两侧。 */
  function scale(factor: number, x = .5, y = .6) {
    const next = clamp(zoom * factor, .91, 2.35);
    const delta = 2 * distance * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * (1 / zoom - 1 / next);
    goal.x = clamp(goal.x + (x - .5) * delta * aspect, -4.6, 4.6);
    goal.y = clamp(goal.y - (y - .5) * delta, .91, 3.285);
    zoom = next;
  }

  /** 滑动既能绕看也能横移，缩放越深每像素移动越少。 */
  function turn(dx: number, dy: number) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const reach = narrow() ? 4.6 : 2.4 + 1.64 * Math.max(0, zoom - 1);
    const pan = narrow() ? 5.67 : 5.8 + (zoom - 1) * 7;
    goal.x = clamp(goal.x - dx / w * pan / zoom, -reach, reach);
    yaw = clamp(yaw + dx / w * (narrow() ? .306 : 1.014), -.535, .535);
    pitch = clamp(pitch + dy / h * .91, .044, .551);
    goal.y = clamp(goal.y + dy / h * 1.65, .91, 3.285);
  }
  function span() {
    const [a, b] = active.values();
    return Math.max(1, a.distanceTo(b));
  }

  canvas.addEventListener("pointerdown", e => {
    if (e.button !== 0 || active.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    active.set(e.pointerId, new T.Vector2(e.clientX, e.clientY));
    moved = active.size === 2;
    if (moved) pinch = span();
    else origin.set(e.clientX, e.clientY);
    canvas.style.cursor = "grabbing";
    hover(-1, -1);
  }, options);

  canvas.addEventListener("pointermove", e => {
    const p = active.get(e.pointerId);
    if (!p) {
      if (!active.size && e.pointerType === "mouse") hover(e.clientX, e.clientY);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.set(e.clientX, e.clientY);
    if (active.size === 2) {
      const next = span();
      const [a, b] = active.values();
      const bounds = canvas.getBoundingClientRect();
      scale(next / pinch, ((a.x + b.x) / 2 - bounds.left) / bounds.width,
        ((a.y + b.y) / 2 - bounds.top) / bounds.height);
      pinch = next;
    } else {
      if (p.distanceTo(origin) > 6) moved = true;
      if (moved) turn(dx, dy);
    }
  }, options);

  /** 拖拽、双指和中途取消均不派发家具点击，防止误触投喂。 */
  function finish(e: PointerEvent) {
    if (!active.delete(e.pointerId)) return;
    if (!active.size) canvas.style.cursor = "grab";
    if (!moved && e.type === "pointerup" && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) <= 6) {
      tap(e.clientX, e.clientY);
    }
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(type, finish, options);
  }
  canvas.addEventListener("pointerleave", () => hover(-1, -1), options);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 0 ? 1 : 16);
    scale(Math.exp(-clamp(delta, -200, 200) * .00156), e.offsetX / canvas.clientWidth, e.offsetY / canvas.clientHeight);
  }, { ...options, passive: false });
  canvas.addEventListener("keydown", e => {
    switch (e.key) {
      case "ArrowLeft": turn(64, 0); break;
      case "ArrowRight": turn(-64, 0); break;
      case "ArrowUp": turn(0, 45); break;
      case "ArrowDown": turn(0, -45); break;
      case "-": scale(.84); break;
      case "+":
      case "=": scale(1.19); break;
      case "Home":
      case "Escape": home(); break;
      default: return;
    }
    e.preventDefault();
  }, options);

  return {
    home, look, scale,
    resize(width: number, height: number) {
      camera.aspect = aspect = width / height;
      distance = 11.74 + 1.96 * clamp((1.78 - aspect) / .57, 0, 1);
      home();
      this.update(1);
    },
    update(ease: number) {
      angle = T.MathUtils.lerp(angle, yaw, ease);
      elevation = T.MathUtils.lerp(elevation, pitch, ease);
      magnification = T.MathUtils.lerp(magnification, zoom, ease);
      target.lerp(goal, ease);
      camera.zoom = magnification;
      camera.updateProjectionMatrix();
      camera.position.setFromSphericalCoords(distance, Math.PI / 2 - elevation, angle).add(target);
      camera.lookAt(target);
      camera.updateMatrixWorld();
    },
    dispose() { listener.abort(); },
  };
}
