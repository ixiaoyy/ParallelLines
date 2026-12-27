import * as T from "three";
import { box, cord, cylinder, glow, group, oval, pack, plane, texture } from "./model";

/** 固定街景的楼层、招牌和亮灯位置，昼夜切换不会换一座城市。 */
function skyline(c: CanvasRenderingContext2D, day: boolean) {
  let seed = 65;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sky = c.createLinearGradient(0, 0, 0, 190);
  const tones = day ? ["#509eec", "#89d9ff", "#fff3bf"] : ["#19134d", "#4143aa", "#b275bd"];
  tones.forEach((color, i) => sky.addColorStop(i / 2, color));
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 84; i++) {
    c.fillStyle = day ? "#ffffff78" : "#ece9ffbd";
    c.fillRect(~~(rand() * 512), ~~(rand() * 126), 1, 1);
  }
  // 远云、城市天际线和近处楼顶分层着色。
  for (let i = 0; i < 12; i++) {
    const x = rand() * 512, y = 32 + rand() * 86;
    c.fillStyle = day ? "#fff8e795" : "#6963bd46";
    for (let j = 0; j < 5; j++) c.fillRect(~~x - j * 7, ~~y + j * 2, 25 + 12 * j, 2);
  }
  const layers = day ? ["#a4c6dc", "#7e9ebc", "#516995"] : ["#555198", "#323871", "#191f4a"];
  layers.forEach((color, layer) => {
    for (let x = -10; x < 512;) {
      const w = 18 + ~~(rand() * 24 + layer * 9);
      const y = 82 + ~~(rand() * 62 + layer * 37 - (Math.abs(x - 220) > 94 ? 24 : 0));
      c.fillStyle = color;
      c.fillRect(x, y, w, 256 - y);
      c.fillRect(x + 6, y - 5, 10, 5);
      c.fillRect(x + 12, y - 17, 1, 18);
      c.fillStyle = day ? "#fff2b3af" : "#91a4ff49";
      c.fillRect(x, y, w, 1);
      c.fillRect(x + w - 6, y, 6, 256 - y);
      c.fillStyle = day ? "#fc9369" : "#ff6886";
      c.fillRect(x + 12, y - 18, 2, 2);
      for (let a = 4; a < w - 7; a += 7) {
        for (let b = y + 6; b < 255; b += 10) {
          const light = rand();
          c.fillStyle = day ? (light > .75 ? "#fff1c5" : "#344b754c") :
            (light > .85 ? "#ffe799" : light > .73 ? "#ff9d69" : light > .58 ? "#78aeff" : "#151b473f");
          c.fillRect(x + a, b, 3, 5);
          if (light > .73 && !day) {
            c.fillStyle = "#ffa45525";
            c.fillRect(x + a - 2, b - 2, 7, 9);
          }
        }
      }
      x += w + ~~(rand() * 4);
    }
  });
}

/** 窗外雨线独立于街景，局限在窗洞内；白天停雨。 */
function rain(parent: T.Group) {
  const count = 178;
  const positions = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", positions);
  const drops = new T.LineSegments(geometry, new T.LineBasicMaterial({
    color: "#b8dcff", transparent: true, opacity: .55, depthWrite: false,
  }));
  drops.frustumCulled = false;
  parent.add(drops);
  return (time: number, day: boolean) => {
    drops.visible = !day;
    if (day) return;
    for (let i = 0; i < count; i++) {
      const length = .056 + (i % 11) * .016;
      const x = ((i * 37.741) % 4.92) - 2.46;
      const y = 2.65 - ((i * 12.134 + time * (2.4 + i % 4)) % 2.65);
      positions.setXYZ(i * 2, x, y, -.06);
      positions.setXYZ(i * 2 + 1, x - .012, y - length, -.06);
    }
    positions.needsUpdate = true;
  };
}

/** 铺设窗台、木百叶和悬垂的小灯串，返回昼夜与雨景动画。 */
export function makeWindow(scene: T.Scene) {
  const window = group(scene, -.23, 1.55, -2.63);
  const frame = group(window);
  const sky = texture(512, 256, c => skyline(c, false));
  plane(window, new T.MeshBasicMaterial({ map: sky }), 0, 1.39, -.6, 6.3, 3.62);
  const streaks = rain(window);
  const wood = "#754248";
  for (const x of [-2.54, -1.23, 1.23, 2.54]) {
    box(frame, wood, x, 1.36, 0, .105, 2.8, .15, .014);
    box(frame, "#ba7252", x - .03, 1.36, .079, .025, 2.77, .028);
    if (Math.abs(x) < 2) {
      box(frame, "#422e42", x, .87, .1, .092, .34, .065, .03);
      box(frame, "#e2aa69", x, .88, .138, .033, .25, .025);
    }
  }
  for (const y of [0, 2.7]) box(frame, wood, 0, y, 0, 5.28, .17, .18);
  box(frame, "#b9714f", 0, -.015, .12, 5.46, .14, .49, .035);
  box(frame, "#efaf68", 0, -.015, .36, 5.36, .05, .016);
  for (let i = 0; i < 4; i++) {
    box(frame, i % 2 ? "#9d604e" : "#73404a", 0, 2.83 - i * .09, .13, 5.44, .105, .105, .014);
  }
  for (const x of [-2.25, 2.25]) box(frame, "#443144", x, 2.69, .2, .1, .42, .026);
  cord(frame, "#674044", .013, [2.64, 2.7, .22], [2.68, 2.2, .22], [2.66, 1.77, .22]);
  cylinder(frame, "#c79062", 2.66, 1.71, .22, .035, .106);

  // 灯串的光晕只做局部叠色，不额外增加实时光源。
  const bulbs = group(window);
  const light = new T.MeshBasicMaterial({ color: "#ffe697" });
  const wire = (x: number) => 2.69 - .4 * Math.cos(x * .63);
  cord(frame, "#452d42", .017, ...[-2.67, -1.6, 0, 1.6, 2.67].map(x =>
    [x, wire(x), .32] as [number, number, number]));
  for (let i = -5; i <= 5; i++) {
    const x = i * .46, y = wire(x);
    cylinder(frame, "#552d43", x, y - .041, .32, .037, .095);
    oval(bulbs, light, x, y - .113, .32, .047, .068, .047);
    glow(bulbs, "#ff902f", x, y - .113, .35, .57);
  }
  pack(frame);
  let daylight = false;
  return (t: number, day: boolean) => {
    if (daylight !== day) {
      daylight = day;
      skyline(sky.image.getContext("2d")!, day);
      sky.needsUpdate = true;
      light.color.set(day ? "#fff2ca" : "#ffe697");
      for (const child of bulbs.children) if (child instanceof T.Sprite) child.visible = !day;
    }
    streaks(t, day);
  };
}
