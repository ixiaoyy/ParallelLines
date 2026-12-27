import * as T from "three";
import { box, cord, cylinder, group, oval, pack, piece, shade, texture } from "./model";

const cream = "#ffdbab", ink = "#3b2239", paw = "#ffe1b0";
const signs = [-1, 1];

/** 将原来的横向百分比映射为地面位置，镜头与角色共用同一个床位。 */
export function floorX(x: number, asleep: boolean) {
  return asleep ? -3.49 : (x - 50) * .084;
}

/** 只画阿废的表情和花贴，材质按球面展开；不把原来的动作图集当作立体人物。 */
function expression(c: CanvasRenderingContext2D, pose: number, blink: boolean) {
  c.fillStyle = cream;
  c.fillRect(0, 0, 384, 192);
  const arc = (x: number, y: number, r: number, up: boolean) => {
    c.beginPath();
    c.arc(x, y, r, up ? Math.PI : 0, up ? 2 * Math.PI : Math.PI);
    c.strokeStyle = ink;
    c.lineWidth = 3.5;
    c.stroke();
  };
  const closed = blink || [3, 4, 5, 12, 14, 15].includes(pose);
  for (const side of signs) {
    const x = 192 + side * 24;
    c.fillStyle = "#fb927f";
    c.fillRect(x + side * 6 - 8, 91, 16, 6);
    if (closed) {
      arc(x, 78, 7, false);
      if (pose === 12) {
        c.fillStyle = "#78c8ea";
        c.fillRect(x - 3, 86, 6, 40);
      }
    } else if (pose === 10) {
      arc(x, 82, 8, true);
    } else if (pose === 9 || pose === 11) {
      c.save();
      c.translate(x, 78);
      c.rotate(-side * .49);
      c.fillStyle = ink;
      c.fillRect(-10, -3, 20, 5);
      c.restore();
    } else if (pose === 2 || pose === 13) {
      c.fillStyle = ink;
      c.fillRect(x - 7, 69, 14, 16);
      c.fillStyle = "#fff9da";
      c.fillRect(x - 5, 71, 5, 5);
    } else {
      // 万年没睡醒的黑眼圈和半睁眼。
      c.fillStyle = "#ba8183";
      c.fillRect(x - 11, 75, 22, 12);
      c.fillRect(x - 7, 85, 14, 4);
      c.fillStyle = "#fff7d7";
      c.fillRect(x - 10, 75, 20, 7);
      c.fillStyle = ink;
      c.fillRect(x - 4, 75, 8, 6);
      c.fillRect(x - 12, 72, 24, 4);
    }
  }
  c.fillStyle = ink;
  if ([5, 10, 13].includes(pose)) {
    c.fillRect(185, 87, 14, 10);
    c.fillStyle = "#ff8680";
    c.fillRect(187, 93, 10, 4);
  } else if ([4, 15].includes(pose)) arc(192, 88, 5, false);
  else c.fillRect(187, 88, 10, 4);

  c.fillStyle = "#407052";
  c.fillRect(233, 101, 12, 23);
  c.fillRect(227, 107, 24, 11);
  c.fillStyle = "#8bc568";
  c.fillRect(235, 103, 8, 19);
  c.fillRect(229, 109, 20, 7);
  c.fillStyle = "#fff2a2";
  c.fillRect(236, 109, 6, 7);
}

/** 小橘只有一只；在窗台露头，入住后可以被阿废抱到怀里。 */
function kitten() {
  const cat = new T.Group();
  const orange = "#ff9b48";
  oval(cat, orange, 0, .205, 0, .344, .259, .245);
  oval(cat, "#fff4c8", 0, .13, .155, .242, .15, .107);
  for (const side of signs) {
    const ear = piece(cat, new T.ConeGeometry(.137, .271, 4), orange, side * .21, .413, .008);
    ear.rotation.z = -side * .38;
    oval(cat, "#f46f61", side * .22, .425, .087, .051, .084, .026).rotation.z = -side * .42;
    oval(cat, ink, side * .146, .228, .232, .028, .043, .028);
    oval(cat, "#fffcee", side * .14, .244, .256, .01, .012, .01);
    oval(cat, "#fc8477", side * .213, .162, .193, .044, .024, .017);
    oval(cat, "#fff0ca", side * .177, .023, .267, .08, .066, .078);
    for (let j = 0; j < 2; j++) {
      box(cat, "#c46243", side * .291, .18 + j * .06, .108, .077, .031, .071, .008);
    }
  }
  for (const x of [-.066, 0, .066]) oval(cat, "#c46243", x, .399, .14, .021, .064, .034).rotation.x = -.64;
  oval(cat, ink, 0, .169, .259, .028, .021, .018);
  cord(cat, orange, .051, [-.19, .05, 0], [-.425, .12, 0], [-.45, .35, 0], [-.354, .391, 0]);
  pack(cat);
  return cat;
}

/** 手上的道具根据现有动作编号显隐，不产生额外生活事件。 */
function accessories(body: T.Group) {
  const bowl = group(body, 0, .35, .738);
  cylinder(bowl, "#bd3543", 0, 0, 0, .34, .37, .235);
  cylinder(bowl, "#fff2d5", 0, .174, 0, .355, .041);
  cylinder(bowl, "#fc9129", 0, .194, 0, .312, .018);
  cylinder(bowl, "#ffe5a0", 0, -.119, 0, .266, .034);
  oval(bowl, "#ffda6a", 0, .03, .294, .124, .093, .026);
  for (let k = -2; k <= 2; k++) {
    const x = k * .036;
    cord(bowl, "#ffcd4a", .016, [x, .194, .073], [x - .033, .356, .04], [x, .55, -.025]);
  }
  for (const z of [-.02, .084]) {
    cord(bowl, "#784138", .02, [-.59, .366, z], [.087, .462, .04 + z * .32]);
  }
  pack(bowl);

  const laptop = group(body, 0, .24, .76);
  box(laptop, "#554966", 0, .018, .07, .94, .07, .46, .03);
  const lid = group(laptop, 0, .298, .28);
  lid.rotation.x = .17;
  box(lid, "#807593", 0, 0, 0, .96, .59, .057, .025);
  oval(lid, "#e1f3da", 0, 0, .033, .093, .075, .01);
  pack(laptop);

  const book = group(body, 0, .43, .763);
  for (const s of signs) {
    const half = group(book, s * .22, 0, -.046);
    half.rotation.y = s * .32;
    box(half, "#fff0c5", 0, 0, 0, .423, .53, .117, .02);
    box(half, "#307969", 0, -.004, .056, .46, .58, .04, .015);
    for (let j = 0; j < 3; j++) box(half, "#edc071", 0, .164 - j * .041, .079, .235, .01, .01);
  }
  pack(book);
  const phone = group(body, 0, .54, .772);
  phone.rotation.z = -.29;
  box(phone, "#423654", 0, 0, 0, .296, .47, .066, .028);
  oval(phone, "#9286ad", -.079, .16, .036, .039, .039, .013);
  pack(phone);

  return (pose: number) => {
    bowl.visible = pose === 5;
    laptop.visible = pose === 6;
    phone.visible = pose === 7;
    book.visible = pose === 8;
  };
}

/** 构建柔软团子和表情动画。站位沿用父级百分比，睡眠单独落在被面上。 */
export function makeAfei(actor: T.Group, sill: T.Group) {
  const cat = kitten();
  sill.add(cat);
  const lap = group(cat);
  oval(lap, "#ffa252", 0, -.125, -.013, .252, .247, .186);
  oval(lap, "#fff3cf", 0, -.133, .098, .179, .185, .118);
  for (const s of signs) oval(lap, "#ffebbf", s * .136, -.31, .135, .103, .076, .091);
  pack(lap);
  const shadow = shade(actor, 0, .012, .087, 2.47, 1.73, .94);
  const body = group(actor);
  const face = texture(384, 192, c => expression(c, 0, false));
  const shape = new T.SphereGeometry(1, 48, 28, -Math.PI / 2);
  const v = shape.getAttribute("position");
  for (let i = 0; i < v.count; i++) {
    const y = v.getY(i), belly = 1 - .223 * y;
    v.setXYZ(i, v.getX(i) * .81 * belly, Math.max(y, -.85) * .687, v.getZ(i) * .658 * belly);
  }
  shape.computeVertexNormals();
  const head = piece(body, shape, new T.MeshLambertMaterial({ map: face }), 0, .716, 0);
  head.rotation.x = -.116;
  const tuft = group(body, -.01, 1.35, -.016);
  cord(tuft, ink, .052, [0, 0, 0], [.008, .101, 0], [.13, .24, 0], [.112, .35, 0],
    [.015, .398, 0], [-.118, .355, 0], [-.146, .265, 0]);
  oval(tuft, ink, -.143, .262, 0, .055, .056, .056);
  pack(tuft);
  const feet = group(body);
  const arms = signs.map(side => {
    oval(feet, paw, side * .375, .151, .417, .177, .134, .162);
    oval(feet, ink, side * .555, 1.19, -.034, .113, .145, .104).rotation.z = -.45 * side;
    return oval(body, paw, side * .54, .39, .406, .139, .165, .152);
  });
  pack(feet);
  const props = accessories(body);
  let lastFace = -1;
  let lastX: number | undefined;
  let startX = 0, startY = 0, startZ = 0, began = 0;

  return (t: number, pose: number, x: number, asleep: boolean, hideCat: boolean, still: boolean) => {
    const destX = floorX(x, asleep);
    const destY = asleep ? 1.091 : .048;
    const destZ = asleep ? -.42 : .664;
    if (lastX !== destX) {
      startX = actor.position.x;
      startY = actor.position.y;
      startZ = actor.position.z;
      began = lastX === undefined ? t - 1 : t;
      lastX = destX;
    }
    // 蹦上床时沿弧线抬高，四肢不穿过床沿。
    const progress = still ? 1 : T.MathUtils.smoothstep(t - began, 0, .74);
    const hop = Math.sin(progress * Math.PI);
    actor.position.set(T.MathUtils.lerp(startX, destX, progress), T.MathUtils.lerp(startY, destY, progress) +
      hop * (startY !== destY ? .99 : .21), T.MathUtils.lerp(startZ, destZ, progress));
    shadow.visible = hop < .18;
    const blink = !still && t % 5.3 > 5.14;
    const frame = pose * 2 + Number(blink);
    if (frame !== lastFace) {
      lastFace = frame;
      expression(face.image.getContext("2d")!, pose, blink);
      face.needsUpdate = true;
      props(pose);
    }
    const holding = pose === 15;
    const target = holding ? body : sill;
    if (cat.parent !== target) target.add(cat);
    cat.visible = holding || !hideCat;
    lap.visible = holding;
    cat.position.set(0, holding ? .374 : .023 + Math.sin(t * 1.6) * .016, holding ? .789 : 0);
    cat.rotation.z = Math.sin(t * 1.32) * .056;
    const flat = pose === 3 || pose === 4 || pose === 14;
    const jump = [1, 10, 13].includes(pose);
    const bounce = !still && jump ? .16 * Math.abs(Math.sin(t * 5)) : 0;
    const breath = Math.sin(t * (pose === 9 ? 8 : 2.4)) * (pose === 9 ? .136 : .023);
    const size = asleep ? .86 : 1;
    body.position.y = bounce;
    body.scale.set(size * (1 - breath * .5), size * ((flat ? .64 : 1) + breath), size);
    body.rotation.y = -destX * .089 + Math.sin(t * .89) * .042;
    body.rotation.z = pose === 11 ? Math.sin(t * 35) * .044 : pose === 4 ? .044 : Math.sin(t * 2) * .016;
    tuft.rotation.z = Math.sin(t * 3) * .112;
    const busyHands = [5, 6, 7, 8, 15].includes(pose);
    arms.forEach((arm, i) => {
      const s = signs[i];
      arm.position.set(s * (busyHands ? (pose === 7 ? .18 : .394) : .55),
        jump ? .8 + bounce : .4 + (pose === 5 && i === 0 ? .286 + .032 * Math.sin(t * 7) : 0),
        busyHands ? .83 : .435);
      arm.rotation.z = s * (busyHands ? -.67 : .46);
    });
  };
}
