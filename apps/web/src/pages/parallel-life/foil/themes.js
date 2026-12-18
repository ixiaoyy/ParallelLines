import * as T from 'three';
import { CATEGORIES, PLAYS, TIERS } from './catalog.js';
export { CATEGORIES, PLAYS, SKINS, TIERS, themeFor } from './catalog.js';

const PLAY_COUNT = PLAYS.length;

// ———————————————————————————————— 绘制 ————————————————————————————————
const pi = Math.PI;
const FONT = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const makeCanvas = (w = 1024, h = 1536) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
};

function toTex(canvas) {
  const t = new T.CanvasTexture(canvas);
  t.anisotropy = 4;
  return t;
}

/** 按宽度缩小字号而不是横向挤压，长玩法名（如「2077 年的赛博世界」）也保持字形比例。 */
export function drawText(c, str, x, y, size, color, weight = 'bold', maxW = 860) {
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  let s = size;
  c.font = `${weight} ${s}px ${FONT}`;
  while (s > 12 && c.measureText(str).width > maxW) {
    s -= 2;
    c.font = `${weight} ${s}px ${FONT}`;
  }
  c.fillText(str, x, y);
}

function drawEmoji(c, str, x, y, size) {
  c.save();
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.font = `${size}px ${EMOJI}`;
  c.fillText(str, x, y);
  c.restore();
}

function drawStar(c, cx, cy, r, color) {
  c.save();
  c.translate(cx, cy);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    c.moveTo(0, -r);
    c.quadraticCurveTo(r * .16, -r * .16, r, 0);
    c.quadraticCurveTo(r * .16, r * .16, 0, r);
    c.quadraticCurveTo(-r * .16, r * .16, -r, 0);
    c.quadraticCurveTo(-r * .16, -r * .16, 0, -r);
  }
  c.fill();
  c.restore();
}

function drawCornerOrnaments(c, x, y, w, h, color, size = 34) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = 4;
  const pts = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1],
  ];
  for (const [px, py, sx, sy] of pts) {
    c.beginPath();
    c.moveTo(px + sx * size, py);
    c.lineTo(px, py);
    c.lineTo(px, py + sy * size);
    c.stroke();
    drawStar(c, px + sx * 12, py + sy * 12, 9, color);
  }
  c.restore();
}

/** 万物化身沿用手绘卡包原图，只在底部蕾丝处压一块奶油铭牌写玩法名。 */
function creaturePack(theme, bagImage) {
  const c = makeCanvas(1024, 1536);
  c.drawImage(bagImage, 0, 0, 1024, 1536);
  c.save();
  c.shadowColor = '#c2405a55';
  c.shadowBlur = 18;
  c.shadowOffsetY = 6;
  c.fillStyle = '#fff8f1f2';
  c.beginPath(); c.roundRect(170, 1300, 684, 150, 75); c.fill();
  c.restore();
  c.strokeStyle = '#f47d9a';
  c.lineWidth = 6;
  c.beginPath(); c.roundRect(170, 1300, 684, 150, 75); c.stroke();
  c.strokeStyle = '#f9b8c6';
  c.lineWidth = 2.5;
  c.setLineDash([10, 9]);
  c.beginPath(); c.roundRect(186, 1316, 652, 118, 59); c.stroke();
  c.setLineDash([]);
  drawEmoji(c, theme.icon, 252, 1366, 58);
  drawStar(c, 780, 1366, 18, '#f9a8bd');
  drawText(c, theme.play, 518, 1356, 66, '#b8264a', '900', 440);
  drawText(c, '万物化身 · ' + theme.en, 518, 1414, 22, '#d1607a', '700', 440);
  return toTex(c.canvas);
}

export function createPackTexture(theme, bagImage) {
  if (theme.useArtwork) return creaturePack(theme, bagImage);
  const c = makeCanvas(1024, 1536);
  const p = theme.palette;
  const grad = c.createLinearGradient(0, 0, 1024, 1536);
  grad.addColorStop(0, p.bg[0]);
  grad.addColorStop(.52, p.bg[1]);
  grad.addColorStop(1, p.bg[2]);
  c.fillStyle = grad;
  c.fillRect(0, 0, 1024, 1536);

  // 柔和中央光晕
  const glow = c.createRadialGradient(512, 680, 40, 512, 680, 520);
  glow.addColorStop(0, p.accent + '44');
  glow.addColorStop(.6, p.accent2 + '18');
  glow.addColorStop(1, 'transparent');
  c.fillStyle = glow;
  c.fillRect(0, 0, 1024, 1536);

  // 外框线
  c.strokeStyle = p.accent + 'cc';
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(54, 130, 916, 1280, 46);
  c.stroke();
  c.strokeStyle = p.accent + '44';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(74, 150, 876, 1240, 34);
  c.stroke();

  const skin = theme.skin;
  if (skin === 'era') {
    // 另一个时代：花灯 + 卷云纹，灯面写当期地名 / 年代
    c.strokeStyle = p.accent + '35';
    c.lineWidth = 3;
    for (let r = 200; r <= 340; r += 45) {
      c.beginPath(); c.arc(512, 660, r, 0, pi * 2); c.stroke();
    }
    const lan = c.createRadialGradient(512, 640, 20, 512, 660, 210);
    lan.addColorStop(0, '#fff4be');
    lan.addColorStop(.45, '#f4a24a');
    lan.addColorStop(1, '#a92a24');
    c.fillStyle = lan;
    c.beginPath(); c.ellipse(512, 660, 148, 178, 0, 0, pi * 2); c.fill();
    c.strokeStyle = p.accent; c.lineWidth = 6; c.stroke();
    for (const rx of [52, 102]) {
      c.beginPath(); c.ellipse(512, 660, rx, 178, 0, 0, pi * 2); c.stroke();
    }
    c.fillStyle = p.accent;
    c.fillRect(442, 464, 140, 24);
    c.fillRect(452, 834, 120, 22);
    c.lineWidth = 5;
    for (const dx of [-32, -16, 0, 16, 32]) {
      c.beginPath(); c.moveTo(512 + dx, 856); c.lineTo(512 + dx * 1.15, 960); c.stroke();
    }
    drawText(c, theme.seal, 512, 665, 84, '#5a1016', 'bold', 210);
    drawText(c, '另一个时代 · 典藏盲袋', 512, 315, 38, p.accent);
    drawText(c, theme.play, 512, 1120, 92, p.ink, 'bold', 780);
    drawText(c, theme.en + ' EDITION', 512, 1210, 26, p.accent + 'bb', '600');
  } else if (skin === 'career') {
    // 平行职业：轨道行星，行星中心放职业徽记
    c.strokeStyle = p.accent + '45';
    c.lineWidth = 2.5;
    for (let r = 180; r <= 370; r += 60) {
      c.beginPath(); c.arc(512, 650, r, 0, pi * 2); c.stroke();
    }
    c.save();
    c.translate(512, 650);
    c.rotate(-.34);
    c.strokeStyle = p.accent;
    c.lineWidth = 7;
    c.beginPath(); c.ellipse(0, 0, 285, 76, 0, 0, pi * 2); c.stroke();
    c.strokeStyle = p.accent2 + 'aa';
    c.lineWidth = 3;
    c.beginPath(); c.ellipse(0, 0, 325, 94, 0, 0, pi * 2); c.stroke();
    c.restore();
    const pl = c.createRadialGradient(465, 595, 25, 512, 650, 165);
    pl.addColorStop(0, '#c7f6ff');
    pl.addColorStop(.5, '#3b73e0');
    pl.addColorStop(1, '#121c44');
    c.fillStyle = pl;
    c.beginPath(); c.arc(512, 650, 152, 0, pi * 2); c.fill();
    c.strokeStyle = '#ffffff88'; c.lineWidth = 3; c.stroke();
    drawEmoji(c, theme.icon, 512, 656, 128);
    for (const [sx, sy, sr] of [[240, 420, 16], [790, 470, 22], [290, 880, 14], [760, 860, 18]]) {
      drawStar(c, sx, sy, sr, p.accent);
    }
    drawText(c, 'PARALLEL CAREER · ' + theme.en, 512, 295, 28, p.accent, '600', 780);
    drawText(c, theme.play, 512, 1095, 96, p.ink, 'bold', 780);
    drawText(c, `平行职业 · ${theme.seal}限定卡包`, 512, 1190, 36, p.accent2, '600');
  } else if (skin === 'time') {
    // 时光旅行：35mm 胶片齿孔 + 拍立得 + 邮戳，相纸下沿写时间跨度
    c.fillStyle = '#5a321a28';
    for (let y = 180; y < 1340; y += 64) {
      c.beginPath(); c.roundRect(92, y, 28, 38, 6); c.fill();
      c.beginPath(); c.roundRect(904, y, 28, 38, 6); c.fill();
    }
    c.save();
    c.translate(512, 650);
    c.rotate(-.04);
    c.fillStyle = '#fffaf1';
    c.shadowColor = '#6e3a1638'; c.shadowBlur = 28;
    c.beginPath(); c.roundRect(-220, -250, 440, 500, 20); c.fill();
    c.shadowBlur = 0;
    const sky = c.createLinearGradient(-185, -210, 185, 130);
    sky.addColorStop(0, '#ffd49d'); sky.addColorStop(.55, '#f29a6f'); sky.addColorStop(1, '#9d605d');
    c.fillStyle = sky;
    c.beginPath(); c.roundRect(-188, -214, 376, 336, 10); c.fill();
    c.fillStyle = '#fff3cf';
    c.beginPath(); c.arc(70, -85, 48, 0, pi * 2); c.fill();
    c.fillStyle = '#6f3f3c';
    c.beginPath(); c.moveTo(-188, 122); c.lineTo(-60, 20); c.lineTo(50, 88); c.lineTo(135, 36); c.lineTo(188, 122); c.closePath(); c.fill();
    drawEmoji(c, theme.icon, -110, -130, 60);
    drawText(c, theme.seal, 0, 185, 38, '#8a4a24', 'bold', 360);
    c.restore();
    c.save();
    c.translate(710, 820);
    c.rotate(.18);
    c.strokeStyle = '#b94e34aa'; c.lineWidth = 5;
    c.beginPath(); c.arc(0, 0, 92, 0, pi * 2); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 76, 0, pi * 2); c.stroke();
    drawText(c, 'TIME POST', 0, -14, 24, '#b94e34cc');
    drawText(c, '时光邮局', 0, 22, 26, '#b94e34cc');
    c.restore();
    drawText(c, '时光旅行 · 纪念信笺', 512, 285, 38, p.accent);
    drawText(c, theme.play, 512, 1110, 76, p.ink, 'bold', 780);
    drawText(c, theme.en + ' EDITION', 512, 1196, 26, p.accent + 'cc', '600');
  } else if (skin === 'bond') {
    // 双人世界：极光双星罗盘，下方放玩法徽记
    c.strokeStyle = p.accent + '42';
    c.lineWidth = 3;
    c.save();
    c.translate(512, 645);
    for (let i = 0; i < 2; i++) {
      c.rotate(pi / 4);
      c.strokeRect(-185, -185, 370, 370);
    }
    c.restore();
    const g1 = c.createRadialGradient(455, 620, 10, 455, 620, 140);
    g1.addColorStop(0, '#c2fff1'); g1.addColorStop(1, '#31b3a600');
    c.fillStyle = g1; c.beginPath(); c.arc(455, 620, 140, 0, pi * 2); c.fill();
    const g2 = c.createRadialGradient(575, 675, 10, 575, 675, 140);
    g2.addColorStop(0, '#ffd0ff'); g2.addColorStop(1, '#9d5cf600');
    c.fillStyle = g2; c.beginPath(); c.arc(575, 675, 140, 0, pi * 2); c.fill();
    drawStar(c, 455, 620, 62, '#e2fff8');
    drawStar(c, 575, 675, 52, '#ffe0ff');
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(455, 620); c.lineTo(575, 675); c.stroke();
    c.fillStyle = '#ffffff1c';
    c.beginPath(); c.arc(512, 925, 66, 0, pi * 2); c.fill();
    c.strokeStyle = p.accent + 'aa'; c.lineWidth = 3; c.stroke();
    drawEmoji(c, theme.icon, 512, 930, 70);
    drawText(c, 'DUO & PARTY · 羁绊盲袋', 512, 295, 36, p.accent);
    drawText(c, theme.play, 512, 1100, 92, p.ink, 'bold', 780);
    drawText(c, theme.en + ' EDITION', 512, 1192, 26, p.accent2, '600');
  } else {
    // 惊喜盲盒：全息问号徽章 + 五大分类星位，封面不剧透结果
    const cx = 512, cy = 650;
    for (let i = 0; i < 24; i++) {
      c.strokeStyle = `hsla(${i * 15},90%,78%,.18)`;
      c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, 190 + i * 7, i * .4, i * .4 + pi * 1.2); c.stroke();
    }
    const orb = c.createRadialGradient(cx - 50, cy - 60, 20, cx, cy, 175);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(.35, '#d6c4ff');
    orb.addColorStop(.75, '#7a52e6');
    orb.addColorStop(1, '#2b1660');
    c.fillStyle = orb;
    c.beginPath(); c.arc(cx, cy, 165, 0, pi * 2); c.fill();
    const ring = c.createConicGradient(0, cx, cy);
    for (let i = 0; i <= 6; i++) ring.addColorStop(i / 6, `hsl(${i * 60},95%,75%)`);
    c.strokeStyle = ring; c.lineWidth = 9;
    c.beginPath(); c.arc(cx, cy, 172, 0, pi * 2); c.stroke();
    const fantasy = skin === 'fantasy';
    if (fantasy) drawEmoji(c, theme.icon, cx, cy + 6, 168);
    else drawText(c, '?', cx, cy + 8, 220, '#2a1554', '900');
    CATEGORIES.filter(cat => !cat.special).forEach((cat, i) => {
      const a = -pi / 2 + i * pi * 2 / 5;
      const x = cx + Math.cos(a) * 300, y = cy + Math.sin(a) * 300;
      c.fillStyle = '#ffffff16';
      c.beginPath(); c.arc(x, y, 46, 0, pi * 2); c.fill();
      c.strokeStyle = p.accent + '88'; c.lineWidth = 2.5; c.stroke();
      drawEmoji(c, cat.icon, x, y + 2, 46);
    });
    drawText(c, fantasy ? '平行人生 · 幻想卡包' : `惊喜盲盒 · ${PLAY_COUNT} 种平行人生`, 512, 295, 36, p.accent);
    drawText(c, theme.play, 512, 1100, 96, p.ink, 'bold', 780);
    const sub = fantasy ? theme.day : theme.play === "自定义假如" ? "YOUR STORY" : theme.playId === 'daily' ? `DAILY · ${theme.day}` : 'RANDOM JUMP · NO SPOILERS';
    drawText(c, sub, 512, 1192, 28, p.accent2, '600');
  }

  drawCornerOrnaments(c, 92, 170, 840, 1200, p.accent, 36);
  return toTex(c.canvas);
}

export function createFrameTexture(theme, tier) {
  const c = makeCanvas(1024, 1536);
  const p = theme.palette;
  const g = c.createLinearGradient(0, 0, 1024, 1536);
  const boost = [0, 1, 2][tier];
  g.addColorStop(0, p.bg[0]);
  g.addColorStop(.5, p.bg[1]);
  g.addColorStop(1, p.bg[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, 1024, 1536);

  c.strokeStyle = p.accent + (boost === 2 ? '36' : '22');
  c.lineWidth = 2;
  for (let i = -200; i < 1600; i += 54) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 420, 1536); c.stroke();
  }

  c.strokeStyle = boost === 2 ? '#ffe39c' : p.accent;
  c.lineWidth = boost === 2 ? 12 : 8;
  c.beginPath(); c.roundRect(24, 24, 976, 1488, 54); c.stroke();
  c.strokeStyle = p.accent2 + '88';
  c.lineWidth = 3;
  c.beginPath(); c.roundRect(44, 44, 936, 1448, 42); c.stroke();

  // 顶部系列标识栏
  drawText(c, theme.group + ' · ' + theme.play, 512, 74, 34, p.accent, '700', 720);
  drawCornerOrnaments(c, 58, 58, 908, 1420, boost === 2 ? '#ffe6a3' : p.accent, 32);

  // 底部立体铭牌底座
  const plateGrad = c.createLinearGradient(120, 1110, 904, 1430);
  plateGrad.addColorStop(0, p.plate[0]);
  plateGrad.addColorStop(1, p.plate[1]);
  c.fillStyle = plateGrad;
  c.beginPath(); c.roundRect(96, 1112, 832, 306, 48); c.fill();
  c.strokeStyle = boost === 2 ? '#ffe29a' : p.accent;
  c.lineWidth = 5;
  c.stroke();

  drawStar(c, 162, 1265, 22, p.accent);
  drawStar(c, 862, 1265, 22, p.accent);

  const label = theme.names[tier];
  c.shadowColor = p.bg[2];
  c.shadowBlur = 10;
  drawText(c, label, 512, 1228, 86, p.ink, 'bold', 620);
  c.shadowBlur = 0;
  drawText(c, `✦   ${TIERS[tier]} · ${theme.codes[tier]}   ✦`, 512, 1336, 44, p.subInk, 'bold', 640);

  return toTex(c.canvas);
}

export function createBackTexture(theme, tier) {
  const c = makeCanvas(1024, 1536);
  const p = theme.palette;
  c.fillStyle = p.backBg[tier];
  c.fillRect(0, 0, 1024, 1536);

  c.fillStyle = '#ffffff16';
  for (let j = 0; j < 1536; j += 76) {
    c.fillRect(0, j, 1024, 36);
    c.fillRect(j, 0, 36, 1536);
  }

  c.lineWidth = 10;
  c.strokeStyle = p.accent + 'dd';
  c.beginPath(); c.roundRect(34, 34, 956, 1468, 62); c.stroke();

  c.fillStyle = p.backPaper;
  c.beginPath(); c.roundRect(82, 110, 860, 1316, 82); c.fill();

  const badgeGrad = c.createRadialGradient(512, 412, 20, 512, 412, 185);
  badgeGrad.addColorStop(0, p.bg[1]);
  badgeGrad.addColorStop(1, p.bg[0]);
  c.fillStyle = badgeGrad;
  c.beginPath(); c.arc(512, 412, 178, 0, pi * 2); c.fill();
  c.strokeStyle = p.accent;
  c.lineWidth = 8;
  c.stroke();
  drawStar(c, 420, 340, 20, p.accent2);
  drawStar(c, 608, 480, 24, p.accent2);
  drawEmoji(c, theme.icon, 512, 420, 150);

  drawText(c, '平行人生', 512, 730, 84, p.backInk);
  drawText(c, `${theme.group}   /   ${theme.play}`, 512, 855, 45, p.backInk + 'bb', '600', 780);
  drawText(c, theme.quote[0], 512, 1015, 50, p.backInk + 'dd', '600', 780);
  drawText(c, theme.quote[1], 512, 1096, 50, p.backInk + 'dd', '600', 780);
  drawText(c, `✦   ${TIERS[tier]} · ${theme.codes[tier]}   ✦`, 512, 1285, 48, p.stamp, 'bold', 700);

  return toTex(c.canvas);
}
