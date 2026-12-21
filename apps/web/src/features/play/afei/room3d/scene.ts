import * as T from "three";
import type { Action } from "../life";
import type { PropKey, ResidenceKind, RoomProp } from "../useAfeiWorld";
import { observeRoom } from "./camera";
import { buildInterior, rug } from "./interior";
import { bed, books, calendar, fan, lamp, parcel, pothos } from "./furniture";
import { chair, desk, drawer, fridge } from "./study";
import { box, group, pack, release } from "./model";
import { floorX, makeAfei } from "./afei";
import { buildTraces } from "./traces";

export type Thing = Action | "diary" | "drawer" | "bedlight";
export type RoomProps = {
  pose: number;
  x: number;
  sleeping: boolean;
  hints: boolean;
  isDay: boolean;
  hideCat?: boolean;
  roomProps?: Partial<Record<PropKey, RoomProp>>;
  focusedProp?: PropKey | null;
  residence?: ResidenceKind;
};
export type RoomView = ReturnType<typeof mountRoom>;

/** 交互点和模型使用同一组局部坐标，拉近、横移和昼夜切换后无需另设热区。 */
function populate(scene: T.Scene) {
  const interior = buildInterior(scene);
  const nodes = new Map<T.Group, Thing>();
  const anchors = new Map<Thing, T.Object3D>();
  /** 模型原点用于空间布局，偏移量单独指定按钮的可见位置。 */
  function spot(id: Thing, x: number, y: number, z: number, dy = 0, dz = 0, dx = 0) {
    const model = group(scene, x, y, z);
    nodes.set(model, id);
    anchors.set(id, group(model, dx, dy, dz));
    return model;
  }

  bed(spot("nap", -3.539, 0, -.586, 1.102, .03));
  const openBox = parcel(spot("box", -2.272, 0, 1.476, .519, .394));
  const plant = spot("plant", -4.512, 3.345, -2.339, .204, .517);
  pothos(plant);
  calendar(spot("diary", -3.285, 2.697, -2.519));
  const bedside = lamp(spot("bedlight", -4.52, 2.315, -2.085), true);
  const light = lamp(spot("lamp", 3.492, 2.059, -1.624), false);
  const propeller = fan(spot("fan", 2.982, 3.544, -2.299));
  const shelf = spot("read", 4.471, 2.948, -2.346, .235, .191);
  box(shelf, "#9d5539", 0, 0, 0, 1.73, .109, .512, .02);
  books(shelf, -.654, .06, .028, 8);
  pack(shelf);
  const deskNode = spot("work", 2.817, 0, -1.923, 1.79, .181, -.366);
  const swim = desk(deskNode);
  const sock = spot("drawer", 3.728, .828, -1.391, 0, .073);
  drawer(sock);
  const seat = spot("play", 2.371, 0, -.583, 1.078, .444);
  chair(seat);
  const door = fridge(spot("meal", 4.787, 0, -1.536, 1.229, .776));
  rug(spot("sport", 0, 0, .919, .068, 1.048, -1.108));

  // 初遇前仍能点窗台；抱猫后小橘的模型跟随角色，不会在玻璃上留一个副本。
  const sill = spot("cat", -.981, 1.605, -2.483, .281, .18);
  box(sill, "#c7895a", 0, -.032, .079, .912, .059, .279);
  // 没有小橘时玻璃上的同一区域也可点，不要求玩家瞄准窄边。
  box(sill, new T.MeshBasicMaterial({ visible: false }), 0, .256, .025, .96, .66, .164);
  const actor = spot("touch", 0, 0, 0, .97, .633);
  const animate = makeAfei(actor, sill);
  const updateTraces = buildTraces(scene);
  let now = 0, started = 0;
  let last: Thing | undefined;
  const localEffects = new Set<Thing>(["meal", "box", "lamp", "bedlight", "drawer", "fan", "plant"]);

  return {
    nodes, anchors,
    /** 仅为可活动的家具启动一次短动画。 */
    pulse(id: Thing) {
      if (!localEffects.has(id)) return;
      last = id;
      started = now;
    },
    /** 同一时钟驱动可见模型，减少动态时仍展示互动结果。 */
    update(t: number, props: RoomProps, reduced: boolean) {
      now = t;
      const clock = reduced ? 0 : t;
      const age = t - started;
      const strength = reduced ? Number(age < 2.3) :
        T.MathUtils.smoothstep(age, 0, .39) * (1 - T.MathUtils.smoothstep(age, 2.04, 2.73));
      const effect = (id: Thing) => last === id ? strength : 0;
      interior(clock, props.isDay);
      bedside(props.isDay, effect("bedlight"));
      light(props.isDay, effect("lamp"));
      swim(clock);
      deskNode.rotation.z = props.roomProps?.desk?.state === "wobbly"
        ? (reduced ? .012 : Math.sin(clock * 3.4) * .014)
        : 0;
      door.rotation.y = effect("meal") * 1.75;
      openBox(effect("box"));
      plant.rotation.z = Math.sin(clock * 5) * .057 * effect("plant");
      propeller.rotation.z = -clock * 1.8 - (reduced || last !== "fan" ? 0 : Math.min(age, 2.5) * Math.PI * 2.4);
      sock.position.z = -1.391 + effect("drawer") * .556;
      seat.rotation.y = -.47 + effect("drawer") * .534;
      animate(clock, props.pose, props.x, props.sleeping, !!props.hideCat, reduced);
      updateTraces(props.roomProps, props.residence, props.isDay);
    },
  };
}

/** 只依赖现有房间的响应式状态；镜头和家具动画不会发起共养请求。 */
export function mountRoom(canvas: HTMLCanvasElement, props: RoomProps, labels: Map<Thing, HTMLElement>,
  onAct: (action: Action | "diary") => void, onHover: (thing?: Thing) => void,
  onDrawer: () => void, fail: (error: unknown) => void) {
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!context) throw new Error("WebGL 2 不可用");
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, .12, 45);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ray = new T.Raycaster();
  const screen = new T.Vector2();
  const point = new T.Vector3();
  let world: ReturnType<typeof populate>;
  let hover: Thing | undefined;
  let frame = 0, previous = 0, time = 0;
  let disposed = false;
  let focusing = false;
  let inBed = props.sleeping;

  /** 只命中可见实体，忽略透明灯晕、地面阴影和隐藏的手持物。 */
  function pick(x: number, y: number) {
    if (x < 0) return;
    const rect = canvas.getBoundingClientRect();
    screen.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    ray.setFromCamera(screen, camera);
    for (const { object } of ray.intersectObjects(scene.children, true)) {
      if (!(object instanceof T.Mesh) || !object.material.depthWrite) continue;
      let item: T.Object3D | null = object;
      let thing: Thing | undefined;
      while (item && item.visible) {
        if (item instanceof T.Group && world.nodes.has(item)) thing = world.nodes.get(item);
        item = item.parent;
      }
      if (!item) return thing;
    }
  }
  /** 指针进入不同物件时才更新 Vue 的悬停提示。 */
  function highlight(thing?: Thing) {
    if (hover === thing) return;
    hover = thing;
    canvas.style.cursor = thing ? "pointer" : "grab";
    onHover(thing);
  }
  /** 手动复位时一起取消近景焦点。 */
  function home() {
    focusing = false;
    cameraRig.home();
    highlight();
  }

  /** 交互只向父组件派发一次；抽屉是本地演出，不新增业务动作。 */
  function activate(thing: Thing) {
    const anchor = world.anchors.get(thing);
    if (!anchor) return;
    highlight();
    world.pulse(thing);
    focusing = true;
    cameraRig.look(anchor.getWorldPosition(point), thing === "drawer" ? 1.96 : 1.43);
    if (thing === "drawer") onDrawer();
    else onAct(thing === "bedlight" ? "lamp" : thing);
  }
  const cameraRig = observeRoom(canvas, camera, (x, y) => {
    const id = pick(x, y);
    if (id) activate(id);
    else home();
  }, (x, y) => highlight(pick(x, y)), () => floorX(props.x, props.sleeping));

  /** 按实际按钮投影位置放置提示，键盘聚焦时同样可读。 */
  function project() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const [id, button] of labels) {
      if (!props.hints && hover !== id && document.activeElement !== button) continue;
      const anchor = world.anchors.get(id);
      if (!anchor) continue;
      anchor.getWorldPosition(point).project(camera);
      button.style.left = (point.x + 1) * w / 2 + "px";
      button.style.top = (1 - point.y) * h / 2 + "px";
    }
  }

  /** 后台停帧，回前台不补播。小屏限制像素量，避免高倍屏开销随倍率平方增加。 */
  function render(stamp: number) {
    const dt = Math.min(Math.max(0, stamp - previous) / 1000, .09);
    previous = stamp;
    time += dt;
    world.update(time, props, motion.matches);
    cameraRig.update(motion.matches ? 1 : 1 - Math.exp(-dt * 9));
    renderer.render(scene, camera);
    project();
    focusing = false;
  }
  /** 以浏览器帧为基础限速，60 Hz 屏幕通常每两帧绘制一次。 */
  function draw(stamp: number) {
    if (disposed || document.hidden) return;
    if (stamp - previous >= 1000 / 32) render(stamp);
    frame = requestAnimationFrame(draw);
  }
  /** 标签页重新可见时只保留一个绘图循环。 */
  function resume() {
    cancelAnimationFrame(frame);
    if (!document.hidden) frame = requestAnimationFrame(draw);
  }
  /** 画布按实际容器和像素预算设尺寸，不修改页面布局。 */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6, Math.sqrt(2073600 / (w * h))));
    renderer.setSize(w, h, false);
    cameraRig.resize(w, h);
    if (props.sleeping) cameraRig.look(new T.Vector3(-3.49, 1.54, -.42), 1.38);
  }
  const observer = new ResizeObserver(resize);
  const lost = () => fail(new Error("WebGL 绘图上下文丢失"));

  /** 退出页面或首帧失败都释放绑定和资源，不能留下旧场景继续跑。 */
  function dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange", resume);
    canvas.removeEventListener("webglcontextlost", lost);
    cameraRig.dispose();
    release(scene);
    renderer.dispose();
  }

  try {
    world = populate(scene);
    resize();
    render(performance.now());
  } catch (error) {
    dispose();
    throw error;
  }
  observer.observe(canvas);
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", resume);
  resume();

  return {
    activate, home, dispose, scale: cameraRig.scale,
    follow() {
      // 点家具后保留近景；入睡、起床或抱猫时优先保证角色在画面内。
      const waking = inBed && !props.sleeping;
      inBed = props.sleeping;
      if (inBed) {
        cameraRig.look(new T.Vector3(-3.49, 1.54, -.42), 1.38);
      } else if (waking) home();
      else if (!focusing || props.pose === 15) {
        cameraRig.look(new T.Vector3(floorX(props.x, false), 1.12, .66), 1.33);
      }
    },
  };
}
