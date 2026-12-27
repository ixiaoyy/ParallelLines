import * as T from "three";
import { box, cord, cylinder, glow, group, oval, pack, plane, shade, texture } from "./model";

const oak = "#a1553c", edge = "#633344", gold = "#e79950", linen = "#fff1ca";
const sides = [-1, 1];

/** 给晾在床边和椅背的织物织格子，近看有明暗交错的纱线。 */
export function plaid(base: string, stripe: string) {
  const map = texture(128, 128, c => {
    c.fillStyle = base;
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 16) {
      c.fillStyle = stripe;
      c.fillRect(i, 0, 7, 128);
      c.fillRect(0, i, 128, 7);
      c.fillStyle = "#ffecc771";
      c.fillRect(i + 10, 0, 1, 128);
      c.fillRect(0, i + 10, 128, 1);
    }
  });
  return new T.MeshLambertMaterial({ map });
}

/** 小木床和折回的被角；床面高度与入睡动作的落点一致。 */
export function bed(root: T.Group) {
  shade(root, 0, .006, .1, 4.3, 5.31);
  for (const s of sides) {
    for (const z of [-1.68, 1.68]) {
      box(root, oak, 1.17 * s, .45, z, .18, .9, .19, .04);
      box(root, gold, 1.17 * s, .87, z, .19, .09, .2, .034);
    }
    box(root, edge, 1.17 * s, .448, 0, .115, .273, 3.32, .025);
  }
  box(root, oak, 0, .464, 0, 2.45, .272, 3.48, .058);
  box(root, gold, 0, .53, 1.746, 2.24, .056, .024);
  box(root, oak, 0, 1.019, -1.71, 2.51, 1.03, .19, .089);
  box(root, "#ce8055", 0, 1.3, -1.615, 2.206, .261, .017);
  box(root, "#ffe6c9", 0, .724, 0, 2.35, .306, 3.31, .12);
  box(root, linen, -.073, 1, -1.24, 1.77, .337, .733, .162).rotation.x = .21;
  const duvet = plaid("#82a591", "#40695874");
  box(root, duvet, -.156, .91, .466, 2.62, .34, 2.44, .152);
  box(root, "#b7c68b", -.152, 1.042, -.702, 2.612, .21, .432, .096).rotation.z = -.044;
  box(root, duvet, -.22, .717, 1.657, 1.666, .596, .189, .09);
  for (let i = 0; i < 14; i++) cylinder(root, linen, -1.002 + i * .121, .39, 1.66, .026, .126);
  for (const s of sides) {
    const shoe = group(root, -.39 + s * .246, .119, 2.109);
    shoe.rotation.y = -.14 + s * .16;
    oval(shoe, "#d79378", 0, 0, 0, .194, .084, .29);
    oval(shoe, "#ffcd8b", 0, .062, -.094, .19, .124, .203);
    oval(shoe, "#80404a", 0, .072, .098, .129, .042, .137);
  }
  pack(root);
}

/** 收纳纸箱；点开时两侧盖板短暂翻起。 */
export function parcel(root: T.Group) {
  shade(root, 0, .007, 0, 1.661, 1.48);
  box(root, "#824832", 0, .344, 0, 1.123, .635, .846);
  box(root, "#e19a5e", 0, .339, .435, 1.17, .657, .04);
  box(root, "#eebc75", .052, .555, .466, .237, .223, .022);
  box(root, linen, -.279, .27, .461, .366, .199, .013);
  for (let i = 0; i < 10; i++) box(root, edge, -.4 + i * .027, .27, .471, i % 2 ? .01 : .019, .109, .006);
  pack(root);
  const flaps = sides.map(s => {
    const flap = group(root, .563 * s, .667, 0);
    box(flap, "#cb865b", -.267 * s, 0, 0, .58, .044, .91);
    return flap;
  });
  return (amount: number) => flaps.forEach((f, i) => { f.rotation.z = -sides[i] * (.35 + amount * 1.54); });
}

/** 书挡、旧书和笔记本，为窗边的置物架和写字台共用。 */
export function books(parent: T.Group, x: number, y: number, z: number, count: number) {
  const covers = ["#447277", "#b8503c", "#df9256", "#3f4056", "#789e87", "#653047", "#f8c177"];
  for (let i = 0; i < count; i++) {
    const h = [.49, .6, .44, .52, .54][i % 5];
    const book = group(parent, x + i * .154, y + h / 2, z);
    if (i === count - 1) {
      book.position.x += .077;
      book.rotation.z = .32;
    }
    box(book, covers[i % covers.length], 0, 0, 0, .15, h, .326, .01);
    for (const sign of sides) box(book, "#eed38e", 0, sign * h * .368, .165, .123, .025, .01);
  }
}

/** 壁挂日历沿用原本的日记入口。 */
export function calendar(parent: T.Group) {
  const map = texture(72, 96, c => {
    c.fillStyle = "#ffe3ba";
    c.fillRect(0, 0, 72, 96);
    c.fillStyle = "#8a718e";
    c.fillRect(5, 5, 62, 39);
    c.fillStyle = "#ffae75";
    c.fillRect(31, 17, 13, 13);
    for (let x = 5; x <= 66; x++) {
      const y = 27 + Math.round(Math.sin(.163 * x) * 6);
      c.fillStyle = "#ffac9c";
      c.fillRect(x, y, 1, 44 - y);
      c.fillStyle = "#714461";
      c.fillRect(x, y + 8, 1, 36 - y);
    }
    for (let k = 0; k < 31; k++) {
      c.fillStyle = k % 7 > 4 ? "#df624b" : "#704451";
      c.fillRect(7 + (k % 7) * 9, 51 + Math.floor(k / 7) * 9, 4, 5);
    }
  });
  box(parent, "#7b3f45", 0, 0, 0, .834, 1.094, .054);
  plane(parent, new T.MeshLambertMaterial({ map }), 0, 0, .033, .774, 1.05);
  for (const x of [-.31, 0, .31]) box(parent, edge, x, .533, .044, .049, .135, .032);
  for (const s of sides) {
    box(parent, s < 0 ? "#fabf59" : "#f4aa88", .18 * s, -.783, 0, .31, .28, .032).rotation.z = s * .165;
    oval(parent, "#bd443e", .18 * s, -.682, .031, .039, .039, .026);
  }
  pack(parent);
}

/** 悬下来的绿萝，枝条缓慢晃动，不改变家具的拾取位置。 */
export function pothos(parent: T.Group) {
  box(parent, oak, .186, -.048, 0, 1.56, .118, .591, .03);
  cylinder(parent, "#ce6950", 0, .227, .033, .292, .47, .221);
  cylinder(parent, "#f1a865", 0, .425, .033, .32, .124);
  books(parent, .476, 0, .05, 3);
  for (let k = 0; k < 5; k++) {
    const x = -.45 + k * .181, count = [7, 4, 5, 2, 4][k];
    cord(parent, "#415336", .022, [0, .44, .1], [x, .665, .29], [x, .35, .445], [x, .71 - count * .22, .476]);
    for (let i = 0; i < count; i++) {
      const s = (-1) ** (i + k);
      const leaf = oval(parent, ["#a2be55", "#68ae5c", "#82c558", "#bee367"][(i + k) % 4],
        x + s * .072, .604 - i * .221, .485 + .033 * k, .119, .192, .067);
      leaf.rotation.z = s * .691;
      leaf.rotation.y = s * .301;
    }
  }
  pack(parent);
}

/** 两盏暖光各自控制灯泡、局部柔光和照明。 */
export function lamp(parent: T.Group, wall: boolean) {
  const glowMat = new T.MeshBasicMaterial();
  if (wall) {
    box(parent, edge, 0, -.29, -.492, .216, .419, .113, .035);
    cord(parent, edge, .038, [0, -.32, -.46], [0, .284, -.324], [0, .333, 0], [0, .111, .039]);
  } else {
    cylinder(parent, edge, .295, -.86, -.055, .26, .099);
    cord(parent, edge, .041, [.292, -.839, -.045], [.43, -.359, -.09], [.059, .189, 0], [0, .098, .029]);
    oval(parent, gold, .43, -.359, -.09, .085, .085, .089);
  }
  cylinder(parent, "#c77038", 0, 0, 0, .11, .286, .296);
  cylinder(parent, glowMat, 0, -.146, 0, .284, .022);
  oval(parent, glowMat, 0, -.151, 0, .104, .092, .1);
  pack(parent);
  const light = new T.PointLight("#ff9d48", 0, 4.75, 1.55);
  light.position.set(0, -.278, .216);
  parent.add(light);
  const halo = glow(parent, "#ff9228", 0, -.155, .139, 1.8);
  return (day: boolean, strength: number) => {
    const level = day ? 0 : 1;
    light.intensity = (wall ? 5.4 : 3.55) * level + strength * 1.63;
    glowMat.color.set(day && !strength ? "#c58a5b" : "#ffffae");
    halo.material.opacity = level * .49 + strength * .25;
  };
}

/** 风扇外罩固定，转子独立旋转，停用动效时固定在初始角度。 */
export function fan(parent: T.Group) {
  cylinder(parent, "#eeb986", 0, 0, -.203, .467, .133).rotation.x = Math.PI / 2;
  box(parent, "#c89272", 0, -.391, -.291, .407, .634, .095, .036);
  cord(parent, edge, .015, [.094, -.6, -.14], [.094, -1.01, -.14]);
  cylinder(parent, linen, .094, -1.036, -.14, .046, .12);
  for (const r of [.484, .308]) pieceRing(parent, r);
  for (let k = 0; k < 9; k++) box(parent, "#b78269", 0, 0, .089, .017, .964, .023).rotation.z = k * Math.PI / 9;
  cylinder(parent, "#f6bc81", 0, 0, .106, .125, .103).rotation.x = Math.PI / 2;
  pack(parent);
  const rotor = group(parent);
  for (let k = 0; k < 4; k++) {
    const blade = group(rotor);
    blade.rotation.z = k * Math.PI / 2;
    oval(blade, "#60506d", .046, .253, -.036, .132, .194, .05).rotation.z = -.349;
  }
  pack(rotor);
  return rotor;
}

/** 风扇圆形的金属护网。 */
function pieceRing(parent: T.Group, r: number) {
  const ring = new T.Mesh(new T.TorusGeometry(r, .022, 6, 32), new T.MeshLambertMaterial({ color: "#efbf8f" }));
  ring.position.z = .081;
  parent.add(ring);
}
