import * as T from 'three';

const pi = Math.PI;
const FONT = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
const SERIF = '"Songti SC","STSong","Noto Serif SC",Georgia,serif';

// 各皮肤卡背深色丝绒与烫金色板，确保高对比全息与压纹层次。
const BACK_PALETTES = {
  era: {
    base: ['#260910', '#48121c', '#180509'],
    gold: '#f6d186',
    glow: '#ff9b6a',
    ink: '#fff2d6',
    sub: '#e6be7d',
    tint: 'rgba(130, 34, 38, 0.42)',
  },
  career: {
    base: ['#081024', '#132752', '#050a18'],
    gold: '#8ceaff',
    glow: '#b99cff',
    ink: '#eefaff',
    sub: '#95d4f6',
    tint: 'rgba(26, 66, 134, 0.44)',
  },
  time: {
    base: ['#23150d', '#3d2415', '#170d08'],
    gold: '#f2c882',
    glow: '#f49d5b',
    ink: '#fff4e1',
    sub: '#ddb481',
    tint: 'rgba(116, 64, 30, 0.44)',
  },
  bond: {
    base: ['#0d2230', '#1e2554', '#0b1428'],
    gold: '#8ff6e4',
    glow: '#f0a6ff',
    ink: '#f2fffd',
    sub: '#a2dfd6',
    tint: 'rgba(42, 68, 118, 0.42)',
  },
  fantasy: {
    base: ['#150b30', '#2b165e', '#0c061d'],
    gold: '#f3d492',
    glow: '#9e88ff',
    ink: '#f8f3ff',
    sub: '#cbb9f5',
    tint: 'rgba(66, 36, 128, 0.44)',
  },
  mystery: {
    base: ['#150b30', '#2b165e', '#0c061d'],
    gold: '#f3d492',
    glow: '#84ecff',
    ink: '#f8f3ff',
    sub: '#cbb9f5',
    tint: 'rgba(62, 34, 122, 0.44)',
  },
};

const TIER_ACCENT = [null, '#e4d5ff', '#ffe296'];

function fitText(c, str, x, y, size, color, weight = '700', maxW = 760, family = FONT) {
  c.save();
  c.fillStyle = color;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  let s = size;
  c.font = `${weight} ${s}px ${family}`;
  while (s > 14 && c.measureText(str).width > maxW) {
    s -= 2;
    c.font = `${weight} ${s}px ${family}`;
  }
  c.fillText(str, x, y);
  c.restore();
}

function drawFourStar(c, cx, cy, r, color) {
  c.save();
  c.translate(cx, cy);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -r);
  c.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
  c.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
  c.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
  c.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
  c.closePath();
  c.fill();
  c.restore();
}

function drawDiamond(c, cx, cy, rx, ry, color, stroke = false) {
  c.save();
  c.beginPath();
  c.moveTo(cx, cy - ry);
  c.lineTo(cx + rx, cy);
  c.lineTo(cx, cy + ry);
  c.lineTo(cx - rx, cy);
  c.closePath();
  if (stroke) {
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
  c.restore();
}

/** 绘制精密天体星盘暗纹与放射光线，为 3D Shader 微法线提供真实压纹起伏。 */
function drawAstrolabeBackdrop(c, cx, cy, gold, glow, tier) {
  c.save();
  // 放射微光线
  const rays = tier === 2 ? 72 : 48;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * pi * 2;
    const major = i % 4 === 0;
    c.strokeStyle = major ? gold + '32' : glow + '16';
    c.lineWidth = major ? 2.2 : 1.1;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * 196, cy + Math.sin(a) * 196);
    c.lineTo(cx + Math.cos(a) * (major ? 460 : 390), cy + Math.sin(a) * (major ? 460 : 390));
    c.stroke();
  }

  // 同心星轨圆与刻度环
  const rings = [212, 244, 286, 332];
  rings.forEach((r, idx) => {
    c.strokeStyle = idx % 2 === 0 ? gold + '66' : glow + '30';
    c.lineWidth = idx === 0 ? 3.2 : 1.6;
    if (idx === 2) c.setLineDash([6, 12]);
    else c.setLineDash([]);
    c.beginPath();
    c.arc(cx, cy, r, 0, pi * 2);
    c.stroke();
  });
  c.setLineDash([]);

  // 表盘刻度
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * pi * 2;
    const isHour = i % 5 === 0;
    const r0 = isHour ? 222 : 230;
    const r1 = 242;
    c.strokeStyle = isHour ? gold + 'aa' : gold + '44';
    c.lineWidth = isHour ? 2.6 : 1.3;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    c.stroke();
  }

  // 交错八角星几何框
  c.translate(cx, cy);
  c.strokeStyle = gold + '44';
  c.lineWidth = 2;
  for (let i = 0; i < 2; i++) {
    c.save();
    c.rotate((i * pi) / 4);
    c.strokeRect(-182, -182, 364, 364);
    c.restore();
  }

  // 轨道行星小星点
  for (const [deg, r, sz] of [
    [-35, 286, 14],
    [145, 286, 11],
    [35, 332, 10],
    [-145, 332, 13],
  ]) {
    const rad = (deg * pi) / 180;
    drawFourStar(c, Math.cos(rad) * r, Math.sin(rad) * r, sz, gold);
  }
  c.restore();
}

/** 绘制四角对称花丝角饰与外层烫金双框。 */
function drawOrnateFrame(c, gold, glow, tier) {
  c.save();
  // 外层微斜细格底纹
  c.strokeStyle = gold + '12';
  c.lineWidth = 1.5;
  for (let i = -500; i < 1600; i += 44) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + 520, 1536);
    c.stroke();
    c.beginPath();
    c.moveTo(1024 - i, 0);
    c.lineTo(504 - i, 1536);
    c.stroke();
  }

  // 丝绒暗角遮罩，让中轴更聚光
  const vig = c.createRadialGradient(512, 660, 220, 512, 768, 920);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,3,12,0.52)');
  c.fillStyle = vig;
  c.fillRect(0, 0, 1024, 1536);

  // 三层烫金边框
  c.strokeStyle = gold;
  c.lineWidth = tier === 2 ? 9 : 6;
  c.beginPath();
  c.roundRect(38, 38, 948, 1460, 58);
  c.stroke();

  c.strokeStyle = glow + '77';
  c.lineWidth = 2.5;
  c.beginPath();
  c.roundRect(58, 58, 908, 1420, 44);
  c.stroke();

  c.strokeStyle = gold + '55';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(74, 74, 876, 1388, 36);
  c.stroke();

  // 四角花丝折线 + 菱钻
  const corners = [
    [94, 94, 1, 1],
    [930, 94, -1, 1],
    [94, 1442, 1, -1],
    [930, 1442, -1, -1],
  ];
  for (const [px, py, sx, sy] of corners) {
    c.strokeStyle = gold;
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(px + sx * 86, py);
    c.lineTo(px, py);
    c.lineTo(px, py + sy * 86);
    c.stroke();

    c.strokeStyle = gold + '88';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(px + sx * 62, py + sy * 16);
    c.lineTo(px + sx * 16, py + sy * 16);
    c.lineTo(px + sx * 16, py + sy * 62);
    c.stroke();

    drawDiamond(c, px + sx * 32, py + sy * 32, 10, 10, gold);
    drawFourStar(c, px + sx * 68, py + sy * 30, 9, glow);
    drawFourStar(c, px + sx * 30, py + sy * 68, 9, glow);
  }
  c.restore();
}

/** 绘制中央圆徽：优先嵌入正面画芯的双色调烫金微缩印记，无图时用矢量星徽。 */
function drawCenterMedallion(c, cx, cy, r, pal, photoImage) {
  c.save();
  // 外发光晕
  const halo = c.createRadialGradient(cx, cy, r * 0.5, cx, cy, r * 1.55);
  halo.addColorStop(0, pal.glow + '55');
  halo.addColorStop(0.55, pal.gold + '22');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = halo;
  c.beginPath();
  c.arc(cx, cy, r * 1.55, 0, pi * 2);
  c.fill();

  // 圆形底托
  const bg = c.createRadialGradient(cx - 40, cy - 50, 16, cx, cy, r);
  bg.addColorStop(0, pal.base[1]);
  bg.addColorStop(1, pal.base[2]);
  c.fillStyle = bg;
  c.beginPath();
  c.arc(cx, cy, r, 0, pi * 2);
  c.fill();

  if (photoImage && photoImage.width && photoImage.height) {
    c.save();
    c.beginPath();
    c.arc(cx, cy, r - 12, 0, pi * 2);
    c.clip();
    const s = Math.max(((r - 12) * 2) / photoImage.width, ((r - 12) * 2) / photoImage.height);
    const dw = photoImage.width * s;
    const dh = photoImage.height * s;
    c.filter = 'contrast(1.12) saturate(0.76) brightness(0.95)';
    c.drawImage(photoImage, cx - dw / 2, cy - dh / 2, dw, dh);
    c.filter = 'none';

    // 轻柔主题色调叠加 + 内圈暗角，使微缩印记与烫金星盘融为一体
    c.fillStyle = pal.tint;
    c.globalCompositeOperation = 'soft-light';
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.globalCompositeOperation = 'source-over';

    const innerVig = c.createRadialGradient(cx, cy, r * 0.45, cx, cy, r - 10);
    innerVig.addColorStop(0, 'rgba(0,0,0,0)');
    innerVig.addColorStop(1, 'rgba(10,6,22,0.58)');
    c.fillStyle = innerVig;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.restore();
  } else {
    // 无成片时的精致几何八芒星徽章
    drawFourStar(c, cx, cy, r * 0.62, pal.gold);
    c.save();
    c.translate(cx, cy);
    c.rotate(pi / 4);
    drawFourStar(c, 0, 0, r * 0.44, pal.glow);
    c.restore();
    drawDiamond(c, cx, cy, 18, 18, pal.ink);
  }

  // 双层金属镶边
  c.strokeStyle = pal.gold;
  c.lineWidth = 7;
  c.beginPath();
  c.arc(cx, cy, r, 0, pi * 2);
  c.stroke();

  c.strokeStyle = pal.ink + 'aa';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(cx, cy, r - 13, 0, pi * 2);
  c.stroke();

  // 徽章上下顶点菱形扣
  drawDiamond(c, cx, cy - r, 11, 16, pal.gold);
  drawDiamond(c, cx, cy + r, 11, 16, pal.gold);
  drawDiamond(c, cx - r, cy, 16, 11, pal.gold);
  drawDiamond(c, cx + r, cy, 16, 11, pal.gold);
  c.restore();
}

/** 绘制下半部「平行宇宙典藏档案」铭文区。 */
function drawArchivePlaque(c, theme, tier, tiers, pal) {
  const x = 112, y = 760, w = 800, h = 580;
  c.save();
  // 半透明深邃玻璃铭牌底座
  const plateGrad = c.createLinearGradient(x, y, x, y + h);
  plateGrad.addColorStop(0, 'rgba(16, 10, 34, 0.78)');
  plateGrad.addColorStop(1, 'rgba(10, 6, 24, 0.90)');
  c.fillStyle = plateGrad;
  c.beginPath();
  c.roundRect(x, y, w, h, 40);
  c.fill();

  c.strokeStyle = pal.gold + '99';
  c.lineWidth = 3;
  c.stroke();

  c.strokeStyle = pal.glow + '38';
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(x + 14, y + 14, w - 28, h - 28, 28);
  c.stroke();

  // 顶边中央菱形扣件
  drawDiamond(c, 512, y, 22, 12, pal.gold);
  drawFourStar(c, 512, y, 14, pal.ink);

  // 主标题与玩法分类
  c.shadowColor = pal.glow + '88';
  c.shadowBlur = 18;
  fitText(c, '平行人生', 512, 846, 74, pal.ink, '800', 680, SERIF);
  c.shadowBlur = 0;

  fitText(c, `${theme.group}  ·  ${theme.play}`, 512, 922, 34, pal.sub, '600', 700);

  // 精致横线分割 + 星芒
  const divY = 974;
  const lineGrad = c.createLinearGradient(180, divY, 844, divY);
  lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
  lineGrad.addColorStop(0.25, pal.gold + 'aa');
  lineGrad.addColorStop(0.5, pal.ink);
  lineGrad.addColorStop(0.75, pal.gold + 'aa');
  lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
  c.strokeStyle = lineGrad;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(180, divY);
  c.lineTo(844, divY);
  c.stroke();
  drawFourStar(c, 512, divY, 12, pal.gold);

  // 身份标签胶囊（如「面包师 · 海边白屋」）+ 金句
  const q0 = (theme.quote?.[0] || '').trim();
  const q1 = (theme.quote?.[1] || '').trim();
  if (q0.includes('·')) {
    c.font = `600 34px ${FONT}`;
    const pillW = Math.min(680, Math.max(280, c.measureText(q0).width + 78));
    c.fillStyle = pal.gold + '1f';
    c.beginPath();
    c.roundRect(512 - pillW / 2, 1018, pillW, 62, 31);
    c.fill();
    c.strokeStyle = pal.gold + '88';
    c.lineWidth = 2;
    c.stroke();
    fitText(c, q0, 512, 1050, 34, pal.gold, '600', pillW - 44);
    fitText(c, q1 ? `「${q1}」` : '', 512, 1146, 40, pal.ink + 'ee', '500', 700, SERIF);
  } else {
    fitText(c, q0, 512, 1058, 42, pal.ink + 'ee', '500', 700, SERIF);
    fitText(c, q1, 512, 1134, 42, pal.ink + 'ee', '500', 700, SERIF);
  }

  // 底部防伪钢印与稀有度铭刻
  const stampY = 1262;
  c.strokeStyle = pal.gold + '55';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(176, stampY);
  c.lineTo(318, stampY);
  c.moveTo(706, stampY);
  c.lineTo(848, stampY);
  c.stroke();

  const tierColor = TIER_ACCENT[tier] || pal.gold;
  const badge = tier === 2 ? '♛' : '✦';
  fitText(c, `${badge}  ${tiers[tier]} · ${theme.codes[tier]}  ${badge}`, 512, stampY, 38, tierColor, '700', 420);
  c.restore();
}

/** 创建高定典藏星盘卡背纹理，融合正面画芯微缩印记与多层烫金暗纹。 */
export function createOrnateBackTexture(theme, tier, tiers, photoImage) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1536;
  const c = canvas.getContext('2d');
  const pal = BACK_PALETTES[theme.skin] || BACK_PALETTES.fantasy;
  const gold = tier === 2 ? '#ffe399' : pal.gold;

  // 1. 深邃丝绒背景渐变
  const bg = c.createLinearGradient(0, 0, 1024, 1536);
  bg.addColorStop(0, pal.base[0]);
  bg.addColorStop(0.48, pal.base[1]);
  bg.addColorStop(1, pal.base[2]);
  c.fillStyle = bg;
  c.fillRect(0, 0, 1024, 1536);

  // 中心星云聚光
  const neb = c.createRadialGradient(512, 460, 40, 512, 540, 620);
  neb.addColorStop(0, pal.glow + '3a');
  neb.addColorStop(0.55, pal.gold + '12');
  neb.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = neb;
  c.fillRect(0, 0, 1024, 1536);

  // 2. 外层花丝框架 + 精密星盘底纹
  drawOrnateFrame(c, gold, pal.glow, tier);
  drawAstrolabeBackdrop(c, 512, 466, gold, pal.glow, tier);

  // 3. 顶部典藏眉标
  fitText(c, `✦   PARALLEL UNIVERSE · ${theme.codes[tier]}   ✦`, 512, 148, 26, gold + 'dd', '700', 700);

  // 4. 中央星轨圆徽（含正面成片微缩浮雕印记）
  drawCenterMedallion(c, 512, 466, 178, { ...pal, gold }, photoImage);

  // 5. 下半部平行宇宙典藏档案铭文
  drawArchivePlaque(c, theme, tier, tiers, { ...pal, gold });

  const tex = new T.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}
