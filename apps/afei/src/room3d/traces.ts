import * as T from "three";
import type { PropKey, ResidenceKind, RoomProp } from "../useAfeiWorld";
import { books, plaid } from "./furniture";
import { box, cylinder, glow, group, oval, pack, plane, shade, texture } from "./model";

/** 房间里的轻量实体痕迹：不新建复杂模型，按 room_props 实时显隐或切换材质。 */
export function buildTraces(scene: T.Scene) {
  // 1. 墙上工牌（后墙靠近书桌侧）
  const badge = group(scene, 1.42, 2.42, -2.51);
  box(badge, "#3b4768", 0, .24, 0, .026, .34, .016);
  box(badge, "#fff4d9", 0, 0, .01, .28, .38, .022, .012);
  box(badge, "#4d8ea3", 0, .07, .024, .18, .12, .008);
  box(badge, "#6b546f", 0, -.08, .024, .18, .032, .008);
  pack(badge);
  badge.visible = false;

  // 2. 欠租催缴条（贴在日历旁后墙）
  const rentNotice = group(scene, -2.18, 2.46, -2.51);
  const paper = texture(64, 80, c => {
    c.fillStyle = "#fff1dc";
    c.fillRect(0, 0, 64, 80);
    c.fillStyle = "#d95b5b";
    c.fillRect(8, 10, 48, 12);
    c.fillStyle = "#6e4c5c";
    for (let y = 30; y < 70; y += 10) c.fillRect(10, y, 42 - (y % 14), 4);
  });
  plane(rentNotice, new T.MeshLambertMaterial({ map: paper }), 0, 0, .01, .42, .52);
  box(rentNotice, "#d95b5b", 0, .25, .018, .14, .05, .01);
  rentNotice.rotation.z = -.07;
  rentNotice.visible = false;

  // 3. 面摊汤锅（靠冰箱角落，支持营业中 / 落灰两种材质）
  const pot = group(scene, 3.82, 0, .58);
  shade(pot, 0, .007, 0, 1.05, 1.05);
  const potMat = new T.MeshLambertMaterial({ color: "#cfd5de" });
  const lidMat = new T.MeshLambertMaterial({ color: "#b6bec9" });
  cylinder(pot, potMat, 0, .29, 0, .36, .56);
  cylinder(pot, lidMat, 0, .59, 0, .38, .05);
  oval(pot, "#66556b", 0, .64, 0, .09, .04, .09);
  for (const s of [-1, 1]) box(pot, "#66556b", .38 * s, .42, 0, .09, .05, .14);
  pot.visible = false;

  // 4. 门口未署名纸箱（两日敲门伏笔落地）
  const doorstep = group(scene, -.42, 0, 2.08);
  shade(doorstep, 0, .007, 0, 1.08, .92);
  box(doorstep, "#b67449", 0, .24, 0, .74, .48, .58, .015);
  box(doorstep, "#e7be84", 0, .485, 0, .75, .015, .14);
  box(doorstep, "#fff0cd", .14, .26, .296, .22, .14, .01);
  pack(doorstep);
  doorstep.visible = false;

  // 5. 小橘入住后的毛毯与猫粮碗（纸箱旁）
  const catCozy = group(scene, -1.48, 0, 1.56);
  box(catCozy, plaid("#e6a26d", "#b5643e78"), -.14, .04, 0, .62, .07, .52, .02);
  cylinder(catCozy, "#8cc4b0", .34, .07, .12, .14, .12);
  cylinder(catCozy, "#965a3c", .34, .125, .12, .11, .02);
  pack(catCozy);
  catCozy.visible = false;

  // 6. 书架/书桌旁堆满的额外书堆（study >= 6）
  const extraBooks = group(scene, 3.88, 2.95, -2.32);
  books(extraBooks, -.48, .06, .03, 5);
  pack(extraBooks);
  extraBooks.visible = false;

  // 7. 玩家照料并挪到窗边晒太阳的绿萝（plant === "window"）
  const windowPlant = group(scene, -.08, 1.62, -2.38);
  cylinder(windowPlant, "#c6774d", 0, .12, 0, .14, .22);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * .5 + .4;
    oval(windowPlant, "#69a86b", Math.cos(a) * .13, .26, Math.sin(a) * .12, .11, .06, .14);
  }
  pack(windowPlant);
  windowPlant.visible = false;

  // 8. 搬进「朝阳单间」后的窗边暖金日光束
  const sunnyBeam = group(scene, -.5, 1.85, -2.05);
  const sunGlow = glow(sunnyBeam, "#ffe49e", 0, .15, .15, 4.4);
  sunGlow.material.opacity = .24;
  const beamMat = new T.MeshBasicMaterial({
    color: "#ffebb5",
    transparent: true,
    opacity: .11,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const ray = plane(sunnyBeam, beamMat, .35, -.65, 1.05, 2.2, 2.8);
  ray.rotation.x = -.62;
  ray.rotation.z = -.24;
  sunnyBeam.visible = false;

  return function updateTraces(
    roomProps?: Partial<Record<PropKey, RoomProp>>,
    residence?: ResidenceKind,
    isDay?: boolean,
  ) {
    sunnyBeam.visible = residence === "sunny" && !!isDay;
    if (!roomProps) return;
    badge.visible = roomProps.badge?.state === "hanging";
    rentNotice.visible = roomProps.rent_notice?.state === "posted";

    const potState = roomProps.pot?.state;
    pot.visible = potState === "active" || potState === "dusty";
    if (potState === "dusty") {
      potMat.color.set("#7d768a");
      lidMat.color.set("#6b6478");
    } else {
      potMat.color.set("#cfd5de");
      lidMat.color.set("#b6bec9");
    }

    doorstep.visible = roomProps.parcel?.state === "doorstep";
    const catState = roomProps.cat_box?.state;
    catCozy.visible = catState === "cozy" || catState === "blanket";
    extraBooks.visible = roomProps.bookshelf?.state === "stacked";
    windowPlant.visible = roomProps.plant?.state === "window";
  };
}
