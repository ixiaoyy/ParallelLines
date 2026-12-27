import * as T from "three";
import { box, cord, cylinder, glow, group, oval, pack, plane, shade, texture } from "./model";
import { makeWindow } from "./window";

/** 木地板的拼缝与细纹共用一张画布；门口方向留出近景的地面。 */
function floorboards() {
  return texture(768, 480, c => {
    const tones = ["#b46754", "#ba715b", "#b76c59", "#a15a51", "#c77c5e"];
    for (let y = 0; y < 480; y += 24) {
      for (let x = -127 + y * 5 % 128; x < 768; x += 128) {
        c.fillStyle = tones[Math.floor(Math.random() * tones.length)];
        c.fillRect(x, y, 128, 24);
        c.fillStyle = "#4f2e44";
        c.fillRect(x, y, 128, 1);
        c.fillRect(x, y, 1, 24);
        c.fillStyle = "#ed976c";
        c.fillRect(x + 1, y + 1, 127, 1);
        c.fillStyle = "#773e44";
        for (const py of [6, 18]) c.fillRect(x + 4, y + py, 1, 1);
        for (let i = 0; i < 32; i++) {
          c.fillStyle = i % 2 ? "#68224328" : "#fdb07140";
          c.fillRect(x + ~~(Math.random() * 100), y + 2 + ~~(Math.random() * 22), 3 + ~~(Math.random() * 25), 1);
        }
      }
    }
  });
}

/** 小块重复花纹保持近看时的像素墙纸质感。 */
function wallpaper() {
  const map = texture(64, 64, c => {
    c.fillStyle = "#b18489";
    c.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 32) {
      c.fillStyle = "#eaada62b";
      c.fillRect(i, 0, 2, 64);
      const y = i + 16;
      c.fillRect(i + 15, y - 4, 2, 8);
      c.fillRect(i + 12, y - 1, 8, 2);
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(6, 4);
  return new T.MeshLambertMaterial({ map });
}

/** 软椭圆地毯，沿同心环绣出小花和短流苏。 */
export function rug(parent: T.Group) {
  const map = texture(384, 272, c => {
    c.translate(192, 136);
    for (let i = 0; i < 176; i++) {
      c.rotate(2 * Math.PI / 176);
      c.fillStyle = i % 2 ? "#e3b65a" : "#5c9287";
      const r = 1 / Math.hypot(Math.cos(i * Math.PI / 88) / 183, Math.sin(i * Math.PI / 88) / 126);
      c.fillRect(Math.round(r - 7), -2, 10, 4);
    }
    const rings = ["#345961", "#559885", "#edb867", "#263f51", "#599784", "#428783", "#bcbd79", "#476e74", "#629589"];
    rings.forEach((color, i) => {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(0, 0, 183 - i * 5, 126 - i * 4, 0, 0, Math.PI * 2);
      c.fill();
    });
    for (let i = 0; i < 26; i++) {
      const x = Math.round(Math.sin(i * Math.PI / 13) * 159), y = Math.round(Math.cos(i * Math.PI / 13) * 108);
      c.fillStyle = "#fff0ac";
      c.fillRect(x - 8, y - 3, 16, 6);
      c.fillRect(x - 3, y - 8, 6, 16);
      c.fillStyle = "#dc8243";
      c.fillRect(x - 3, y - 3, 6, 6);
    }
    for (let i = 0; i < 1800; i++) {
      const x = Math.round(Math.random() * 360) - 180, y = Math.round(Math.random() * 250) - 125;
      if (Math.hypot(x / 180, y / 125) > 1) continue;
      c.fillStyle = i % 2 ? "#ffe99340" : "#1b49553b";
      c.fillRect(x, y, 4, 2);
    }
  });
  shade(parent, 0, .007, .09, 5.6, 3.95);
  plane(parent, new T.MeshLambertMaterial({ map, alphaTest: .45 }), 0, .032, 0, 4.72, 3.16).rotation.x = -Math.PI / 2;
}

/** 从贴花向地板投出窗格形状的斜光；夜里换成城市倒影。 */
function spill(scene: T.Scene) {
  const map = texture(320, 308, c => {
    c.fillStyle = "#fff";
    c.transform(1, 0, -.32, 1, 95, 0);
    for (const x of [0, 58, 168]) c.fillRect(x, 0, x === 58 ? 103 : 51, 283);
    c.globalCompositeOperation = "destination-in";
    const fade = c.createLinearGradient(0, 0, 0, 302);
    fade.addColorStop(0, "#ffffff00");
    fade.addColorStop(.23, "#fff");
    fade.addColorStop(1, "#ffffff00");
    c.fillStyle = fade;
    c.fillRect(-100, 0, 600, 310);
  });
  const mat = new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
  plane(scene, mat, .1, .04, .5, 6, 5).rotation.x = -Math.PI / 2;
  return mat;
}

/** 侧墙上的照片、床边的拖线板和书堆，转过镜头后可从两侧看到。 */
function details(room: T.Group) {
  for (const side of [-1, 1]) {
    const wall = group(room, side * 5.5, 2.736, -.29);
    wall.rotation.y = -side * Math.PI * .5;
    const width = side > 0 ? 1.11 : 1.35;
    const poster = texture(68, 84, c => {
      c.fillStyle = "#ffecca";
      c.fillRect(0, 0, 68, 84);
      c.fillStyle = side > 0 ? "#e1aa75" : "#6377ab";
      c.fillRect(4, 4, 60, 76);
      c.fillStyle = "#ffdf85";
      c.beginPath();
      c.arc(30, 34, 17, 0, 2 * Math.PI);
      c.fill();
      for (let i = 0; i < 3; i++) {
        c.fillStyle = ["#a97789", "#5b5677", "#3c394e"][i];
        for (let x = 4; x < 64; x++) {
          const y = Math.floor(40 + i * 11 + 6 * Math.sin(x * .108 + i * 2));
          c.fillRect(x, y, 1, 80 - y);
        }
      }
    });
    box(wall, "#743e43", 0, 0, 0, width + .11, 1.73, .124);
    plane(wall, new T.MeshLambertMaterial({ map: poster }), 0, 0, .066, width, 1.62);
  }
  box(room, "#e5af97", .964, .604, -2.604, .398, .29, .062, .023);
  box(room, "#5f3545", .981, .604, -2.53, .138, .136, .127, .021);
  cord(room, "#433147", .027, [.987, .604, -2.489], [1.12, .269, -2.473],
    [1.5, .111, -2.335], [2.161, .68, -2.419], [2.131, 1.506, -2.499]);
  // 拖鞋边与后墙根部叠加柔和的接触阴影，避免家具悬空。
  for (const side of [-1, 1]) {
    shade(room, -3.929 + side * .252, .014, 1.496, .602, .838, .8);
    shade(room, side * 5.48, .009, 0, 1.57, 14.2, .6);
  }
  shade(room, 0, .013, -2.613, 19.7, 1.781, .78);
  for (const [x, y, width, height] of [[-4.4, 3.19, 2.73, 1.05], [4.471, 2.844, 2.82, .812],
    [3, 3.44, 1.768, 1.83], [-3.265, 2.619, 1.4, 1.94], [0, 1.416, 7.747, .638]]) {
    shade(room, x, y, -2.623, width, height, .686).rotation.x = 0;
  }
  const pot = group(room, 1.57, 1.625, -2.373);
  cylinder(pot, "#c77151", 0, .142, 0, .179, .282, .142);
  cylinder(pot, "#fcb36c", 0, .259, 0, .198, .06);
  for (let j = -2; j <= 2; j++) {
    const stem = group(pot, j * .039, .27, 0);
    stem.rotation.z = j * .478;
    oval(stem, j % 2 ? "#acdf63" : "#689955", 0, .166, .012 * j, .065, .193, .034);
  }
}

/** 木地板上破碎的暖光倒影，随天亮淡出。 */
function reflections(scene: T.Scene) {
  const map = texture(196, 192, c => {
    for (let y = 0; y < 192; y++) {
      const r = Math.sin(y * Math.PI / 192);
      c.fillStyle = "rgba(255,176,77," + (.13 + Math.random() * .63) * r + ")";
      const w = r * (7 + Math.random() * 34);
      c.fillRect(98 - w + Math.random() * 13, y, 2 * w, 1);
    }
  });
  const mat = new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .44,
  });
  for (const x of [-3.79, 3.26]) {
    plane(scene, mat, x, .021, 1.647, 2.974, 5.68).rotation.x = -Math.PI / 2;
  }
  return mat;
}

/** 构造真实窗洞，前方不封墙，限制镜头时仍可从两侧看家具。 */
export function buildInterior(scene: T.Scene) {
  const room = group(scene);
  scene.background = new T.Color("#332442");
  const paper = wallpaper();
  plane(room, new T.MeshLambertMaterial({ map: floorboards() }), 0, 0, 1.68, 11.4, 8.8).rotation.x = -Math.PI / 2;
  for (const sign of [-1, 1]) {
    const side = group(room, sign * 5.55, 0, 1.65);
    side.rotation.y = -sign * Math.PI / 2;
    plane(side, paper, 0, 3.8, 0, 8.7, 7.6);
    box(side, "#663842", 0, .12, .032, 8.74, .24, .094);
    box(side, "#d48860", 0, .24, .064, 8.7, .045, .067);
    plane(room, paper, (sign * 8.08 - .23) / 2, 3.8, -2.65, 3.04 + sign * .23, 7.6);
  }
  plane(room, paper, -.23, .78, -2.65, 5.08, 1.56);
  plane(room, paper, -.23, 5.9, -2.65, 5.08, 3.38);
  box(room, "#623547", 0, .12, -2.59, 11.13, .24, .12);
  box(room, "#c48155", 0, .25, -2.57, 11.13, .042, .087);
  box(room, "#78424a", 0, 4.83, -2.54, 11.13, .17, .22);
  details(room);
  pack(room);
  const window = makeWindow(scene);

  // 窗外光负责冷暖变化，床头与书桌的点光由各自的灯控制。
  const sky = new T.HemisphereLight();
  const key = new T.DirectionalLight();
  key.position.set(-3, 6, 4);
  const rim = new T.DirectionalLight();
  rim.position.set(1, 4, -6);
  const floorLight = spill(scene);
  const amber = reflections(scene);
  const haze = glow(scene, "#686aff", -.2, 2.4, -2.18, 6.7);
  const wash = new T.PointLight("#7a89ff", 6, 6);
  wash.position.set(.1, 2.35, -1.69);
  const reading = new T.PointLight("#ffe6bf", 11, 5.82);
  reading.position.set(-.93, 2.51, 2.91);
  scene.add(sky, key, rim, wash, reading);
  let previous: boolean | undefined;
  return (time: number, day: boolean) => {
    window(time, day);
    if (day === previous) return;
    previous = day;
    sky.color.set(day ? "#fff7ef" : "#a49afc");
    sky.groundColor.set(day ? "#ddb4b8" : "#83528b");
    sky.intensity = day ? 1.68 : 1.04;
    key.color.set(day ? "#fff3da" : "#ffd7cd");
    key.intensity = day ? 1.45 : .75;
    reading.intensity = day ? 3.08 : 10.94;
    rim.color.set(day ? "#ffe2a0" : "#827bff");
    rim.intensity = day ? 1.85 : 2.53;
    wash.color.set(day ? "#ffebbd" : "#7a89ff");
    wash.intensity = day ? 4 : 6;
    floorLight.color.set(day ? "#ffb54b" : "#695de0");
    floorLight.opacity = day ? .32 : .15;
    amber.visible = !day;
    haze.material.opacity = day ? .09 : .15;
  };
}
