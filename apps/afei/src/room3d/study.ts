import * as T from "three";
import { books, plaid } from "./furniture";
import { box, cord, cylinder, glow, group, oval, pack, piece, plane, shade, texture } from "./model";

const oak = "#b16546", edge = "#673248", gold = "#f3b355", linen = "#ffedbe";

/** 显示器上逐格游动的像素鱼；桌上的物件仍共用原求职操作。 */
export function desk(root: T.Group) {
  shade(root, 0, .006, 0, 4.18, 2.736);
  box(root, edge, 0, 1.034, 0, 2.71, .14, 1.18, .038);
  box(root, "#d67e46", 0, 1.094, 0, 2.77, .111, 1.23, .037);
  for (const s of [-1, 1]) box(root, oak, -1.238, .518, .457 * s, .137, 1.037, .16);
  box(root, edge, .911, .511, 0, .786, 1.031, 1.019);
  for (const y of [.203, .503]) {
    box(root, oak, .911, y, .524, .727, .269, .09, .021);
    box(root, gold, .911, y, .59, .223, .07, .054, .013);
  }

  const monitor = group(root, -.314, 1.167, -.145);
  monitor.rotation.y = -.16;
  box(monitor, "#ce956c", 0, .087, 0, .868, .163, .51, .03);
  box(monitor, "#edc890", 0, .633, -.013, 1.201, 1.012, .743, .101);
  box(monitor, "#6c5054", 0, .674, .34, 1.044, .782, .089, .039);
  box(monitor, "#68ab72", .376, .244, .367, .089, .04, .04);
  for (let i = 0; i < 5; i++) box(monitor, "#936349", .071 + i * .047, .244, .367, .025, .038, .017);
  const ocean = texture(96, 72, c => {
    const sea = c.createLinearGradient(0, 0, 0, 72);
    sea.addColorStop(0, "#39e0e3");
    sea.addColorStop(1, "#096299");
    c.fillStyle = sea;
    c.fillRect(0, 0, 96, 72);
    c.fillStyle = "#afa262";
    c.fillRect(0, 68, 96, 4);
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? "#a6ee9c" : "#5ed7b6";
      const x = (i * 13) % 96;
      for (let j = 0; j < i % 4 + 2; j++) c.fillRect(x + j % 2 * 2, 66 - j * 4, 3, 5);
    }
    c.strokeStyle = "#affedd";
    for (let i = 0; i < 8; i++) c.strokeRect(8 + i * 10, 4 + (i * 17) % 43, 3, 3);
    c.fillStyle = "#34325831";
    for (let y = 0; y < 72; y += 3) c.fillRect(0, y, 96, 1);
  });
  plane(monitor, new T.MeshBasicMaterial({ map: ocean }), 0, .674, .389, .954, .71);
  const fish = texture(21, 14, c => {
    c.fillStyle = "#ff963b";
    c.fillRect(0, 3, 6, 9);
    c.fillRect(8, 0, 7, 14);
    c.fillStyle = "#ffe65d";
    c.fillRect(5, 2, 13, 10);
    c.fillRect(16, 4, 5, 6);
    c.fillStyle = "#43294c";
    c.fillRect(15, 5, 2, 2);
  });
  const swimmer = plane(monitor, new T.MeshBasicMaterial({ map: fish, transparent: true, side: T.DoubleSide }),
    0, .692, .397, .231, .157);
  const aura = glow(monitor, "#0ce9ff", 0, .603, .43, 1.883);
  aura.material.opacity = .22;
  const keyboard = group(root, -.32, 1.172, .418);
  keyboard.rotation.y = -.103;
  box(keyboard, "#be907a", 0, 0, 0, .989, .066, .299, .022);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 13; x++) {
    box(keyboard, x === 12 && y === 1 ? "#e48756" : linen, -.426 + x * .072, .048, -.101 + y * .066, .063, .039, .056);
  }
  books(root, .403, 1.144, -.289, 3);
  cylinder(root, linen, -1.086, 1.319, .201, .121, .326);
  cylinder(root, "#622e3f", -1.086, 1.481, .201, .098, .009);
  cord(root, linen, .024, [-1.19, 1.42, .2], [-1.31, 1.35, .2], [-1.19, 1.241, .2]);
  pack(root);
  return (t: number) => {
    swimmer.position.x = Math.sin(t * .78) * .317;
    swimmer.position.y = .68 + .071 * Math.sin(2.6 * t);
    swimmer.scale.x = Math.cos(t * .78) < 0 ? -1 : 1;
  };
}

/** 抽屉只藏了一个本地彩蛋，不调用工作接口或写日记。 */
export function drawer(parent: T.Group) {
  box(parent, "#582b39", 0, -.096, -.241, .663, .096, .59);
  box(parent, "#ca7546", 0, 0, 0, .735, .278, .092, .019);
  box(parent, gold, 0, .04, .061, .271, .078, .059, .013);
  for (let i = 0; i < 8; i++) {
    oval(parent, ["#5492a2", "#e9725b", "#fff2c0"][i % 3], (i % 4 - 1.5) * .154, .052, -.164 - .212 * Math.floor(i / 4), .106, .116, .126);
  }
  box(parent, linen, -.214, .132, .061, .146, .124, .027).rotation.z = .16;
  pack(parent);
}

/** 带脚轮和格毯的转椅。 */
export function chair(parent: T.Group) {
  shade(parent, 0, .01, 0, 1.74, 1.42);
  for (let i = 0; i < 5; i++) {
    const spoke = group(parent);
    spoke.rotation.y = i * Math.PI * .4;
    box(spoke, edge, 0, .154, .235, .077, .096, .475);
    oval(spoke, "#39233c", 0, .084, .46, .069, .077, .079);
  }
  cylinder(parent, "#5c4052", 0, .398, 0, .085, .554);
  box(parent, "#ac6551", 0, .697, 0, .912, .192, .802, .089);
  box(parent, "#724548", 0, .989, .335, .425, .791, .08);
  box(parent, "#bf8e73", 0, 1.285, .379, .912, .626, .175, .085);
  const cloth = plaid("#ffc48e", "#ae564181");
  box(parent, cloth, -.136, 1.262, .491, .538, .745, .103, .038);
  box(parent, cloth, -.136, 1.596, .369, .538, .084, .314, .035);
  for (let k = 0; k < 7; k++) cylinder(parent, linen, -.366 + k * .076, .841, .499, .016, .137);
  pack(parent);
}

/** 冰箱打开时能看清半根葱和牛奶。只展示短动画，投喂仍交给父层判断。 */
export function fridge(root: T.Group) {
  shade(root, 0, .008, 0, 2.11, 1.96);
  box(root, "#82a66e", 0, 1.051, -.057, 1.197, 2.036, 1.188, .109);
  box(root, "#305666", 0, 1.011, .531, 1, 1.77, .03, .012);
  for (const y of [.281, .898, 1.486]) box(root, "#a1e1d8", 0, y, .512, 1.037, .054, .207);
  box(root, "#ffffe7", -.186, 1.166, .516, .252, .47, .163);
  box(root, "#409ba7", -.186, 1.161, .605, .247, .192, .015);
  cylinder(root, "#b0dc79", .178, .515, .526, .044, .415).rotation.z = -.244;
  cylinder(root, "#fff2cb", .132, .405, .526, .04, .23).rotation.z = -.244;
  const jar = cylinder(root, "#d37d45", .224, 2.246, -.159, .163, .372);
  cylinder(root, linen, .224, jar.position.y + .192, -.159, .163, .047);
  pack(root);
  const door = group(root, .59, 0, .643);
  box(door, "#aed38f", -.589, 1.058, 0, 1.198, 2.031, .185, .086);
  box(door, "#5e815c", -.589, 1.451, .094, 1.176, .032, .013);
  for (const y of [1.218, 1.658]) box(door, "#ffdfb1", -.943, y, .141, .322, .09, .103, .031);
  box(door, linen, -.427, .871, .105, .447, .463, .032).rotation.z = -.156;
  box(door, "#8e8abd", -.417, .914, .125, .382, .297, .017).rotation.z = -.156;
  oval(door, "#ffad66", -.461, .949, .138, .062, .062, .014);
  oval(door, "#ef7562", -.416, 1.073, .149, .061, .061, .036);
  const magnet = piece(door, new T.OctahedronGeometry(.135), gold, -.33, 1.743, .116);
  magnet.rotation.z = .21;
  pack(door);
  return door;
}
