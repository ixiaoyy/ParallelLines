import { uiText as t } from "@/shared/i18n/locale";

const ink = "#162c36",
  yellow = "#ffdb48",
  green = "#76dab5";
// 所有图形只用内置矢量路径，素材、昵称和原帖都不参与绘制。
const svg = (w: number, h: number, inside: string, cls = "") =>
  `<svg class="${cls}" aria-hidden="true" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" stroke="${ink}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" fill="none">${inside}</svg>`;

export const iconUrl = (xml: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
export const eyes = svg(
  56,
  30,
  '<g fill="white"><ellipse cx="17" cy="15" rx="11" ry="13"/><ellipse cx="38" cy="15" rx="11" ry="13"/></g><g fill="#162c36"><circle cx="20" cy="17" r="4"/><circle cx="41" cy="17" r="4"/></g>',
);
// 五个表情使用相同轮廓，嘴型和眼睛随选择改变。
export function face(n: number, cls = "") {
  const color = ["", "#c9d8e9", "#9ee0ce", "#ffdf66", "#ffae68", "#ff8664"][n];
  const eye =
    n < 4
      ? '<path d="M22 25v4m20-4v4" stroke-width="5"/>' + (n === 3 ? '<path d="M37 18q4-4 9 0"/>' : "")
      : '<path d="M15 23l10 5-10 2m34-7-10 5 10 2" stroke-width="3.5"/>';
  const mouth = [
    "",
    "M23 41h18",
    "M23 39q9 8 18 0",
    "M24 41q13 5 21-5",
    "M19 37q13 2 26 0c-2 18-24 18-26 0Z",
    "M17 36q15 4 30 0c-1 24-29 24-30 0Z",
  ][n];
  return svg(
    64,
    64,
    `<g transform="rotate(${[0, 0, 0, -8, 7, -14][n]} 32 32)"><circle cx="32" cy="32" r="28.5" fill="${color}"/>${eye}<path d="${mouth}" fill="${n > 3 ? ink : "none"}" stroke-width="3.2"/>${n > 3 ? '<path d="M26 46q6-4 12 0" stroke="#fa8b87" stroke-width="4"/>' : ""}${n === 5 ? '<path fill="#76cdeb" d="M13 30Q0 32 4 39t9-9M51 30q13 2 9 9t-9-9"/>' : ""}</g>`,
    cls,
  );
}
// 本期的巡场员：拿着放大镜找乐子的白鹅。
export function goose() {
  return svg(
    166,
    146,
    `<g stroke-width="3.4"><path d="M54 150C35 104 68 96 68 79S31 74 40 45Q48 16 84 18L77 6q13 1 20 13l10-9-1 14c32 16 31 49 9 76-12 16 14 11 29 48Z" fill="#fffdf4"/>
 <path d="M46 62Q28 74 14 70q-10 14 22 18c18 2 29-5 34-13Q63 56 46 62Z" fill="#ff9252"/><path d="M42 77q11 1 18-3M41 68h1"/>
 <ellipse cx="76" cy="57" rx="6" ry="9" fill="${ink}"/><ellipse cx="50" cy="49" rx="3" ry="6" fill="${ink}"/><path d="M68 37q7-3 14 2"/>
 <ellipse cx="99" cy="76" rx="9" ry="5" fill="#ff967c" stroke="none"/><path d="M103 74l37 47" stroke-width="12"/><path d="M103 74l37 47" stroke="#ff955b" stroke-width="5"/>
 <circle cx="81" cy="56" r="27" fill="#a0ebee" fill-opacity=".26"/><circle cx="81" cy="56" r="31"/><path d="M85 34q12 2 17 13" stroke="white" stroke-width="5"/>
 <path d="M74 135q7-22 33-22-2-14 8-14 7-2 10 7 10-7 13 3l-2 6q15-1 9 12-9 11-23 11l-6 12H78" fill="#fffdf4"/>
 <path d="M19 34l10 5m-3-22 9 13m106 23v18m-9-9h18" /></g>`,
    "check",
  );
}
export const titles: Record<string, [string, string, number, string]> = {
  contributor: ["民间情报员", "你带来的乐子，编辑收下了。", 4, "普通"],
  pass: ["路过的", "您已成功从路人变成了围观群众。", 2, "普通"],
  flip: ["笑容消失术", "刚才笑出了声，下一条就沉默了。", 1, "稀有"],
  strict: ["嘴角有自己的原则", "三条看完，只有手指动了。", 1, "稀有"],
  hype: ["气氛组临时工", "没开工资，你把场子暖起来了。", 5, "稀有"],
  calm: ["端水实习生", "三碗水，一滴没洒。", 3, "稀有"],
  veteran: ["资深路过人士", "你说你只是路过，可你连着看了好几条。", 2, "稀有"],
  regular: ["跨期串门王", "两期都有你的票。还说只是路过？", 4, "隐藏"],
  no: ["拒不配合调查", "好的，您的反对意见已做成胸牌。", 3, "隐藏"],
};
// 按已获得的称号代码返回奖章。
export function award(id: string) {
  const pts = Array.from({ length: 32 }, (_, i) =>
    [
      110 + Math.cos((i * Math.PI) / 16) * (i % 2 ? 61 : 68),
      76 + Math.sin((i * Math.PI) / 16) * (i % 2 ? 61 : 68),
    ].join(","),
  ).join(" ");
  return svg(
    220,
    185,
    `<path d="M69 98l-20 69 30-10 16 21 15-66 19 66 15-21 30 10-26-70" fill="#ef7450" stroke-width="3.8"/><polygon points="${pts}" fill="${titles[id][3] === "隐藏" ? green : yellow}" stroke-width="3.6"/><circle cx="110" cy="76" r="49" fill="#fffdf3"/><g transform="translate(70 36) scale(1.25)">${face(titles[id][2]).replace("<svg ", '<svg width="64" height="64" ')}</g><path d="M20 62v20m-10-10h20m163-46v20m-10-10h20M36 16l5 8m141 65 11-4m-5 19 10 5" stroke-width="4"/>`,
    "award",
  );
}
export const labels = ["", "就这？", "礼貌笑", "嘴角上扬", "绷不住", "笑出声"];

// 单张鉴定卡只显示当前期的统计，关闭统计后只保留称号。
export async function cardImage(
  id: string,
  summary: boolean,
  issue: number,
  total: number,
  a: number[],
): Promise<Blob> {
  const [name, desc, , rarity] = titles[id],
    color = rarity === "隐藏" ? green : yellow;
  const textStyle = '"Microsoft YaHei","PingFang SC",sans-serif';
  const medal = new Image();
  medal.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(award(id).replace("<svg ", '<svg width="660" height="555" '));
  await medal.decode();
  const surface = document.createElement("canvas");
  surface.width = 1080;
  surface.height = 1350;
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error(t("无法生成图片"));
  const g = ctx;
  function box(x: number, y: number, w: number, h: number, r: number, bg: string, line = 0) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = bg;
    g.fill();
    if (line) {
      g.lineWidth = line;
      g.strokeStyle = ink;
      g.stroke();
    }
  }
  function print(
    str: string,
    x: number,
    y: number,
    size: number,
    weight = 700,
    align: CanvasTextAlign = "center",
    fg = ink,
    max = 840,
  ) {
    g.fillStyle = fg;
    g.font = `${weight} ${size}px ${textStyle}`;
    g.textAlign = align;
    g.textBaseline = "middle";
    g.fillText(t(str), x, y, max);
  }
  g.fillStyle = color;
  g.fillRect(0, 0, 1080, 1350);
  for (let i = 12; i < 1080; i += 28)
    for (let j = 12; j < 1350; j += 28) {
      g.fillStyle = "#172c361f";
      g.beginPath();
      g.arc(i, j, 2.1, 0, Math.PI * 2);
      g.fill();
    }
  box(73, 78, 960, 1218, 52, ink);
  box(58, 60, 960, 1218, 52, "#fffdf7", 8);
  box(113, 118, 74, 55, 16, ink);
  g.beginPath();
  g.moveTo(122, 168);
  g.lineTo(122, 190);
  g.lineTo(149, 169);
  g.fill();
  for (const x of [132, 150, 168]) box(x - 5, 141, 10, 10, 5, color);
  print("什么动静", 208, 150, 49, 900, "left");
  print(t("第 {n} 期", { n: issue }) + "   /   " + t(summary ? "期末鉴定" : "称号收藏"), 956, 150, 31, 700, "right");
  box(115, 222, 850, 5, 2, ink);
  g.drawImage(medal, 263, 249, 554, 466);
  box(402, 730, 276, 63, 31, ink);
  print(rarity + "称号", 540, 761, 33, 700, "center", color);
  print(name, 540, 875, 92, 900);
  print(desc, 540, 974, 38, 500);
  g.setLineDash([12, 12]);
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(116, 1053);
  g.lineTo(962, 1053);
  g.stroke();
  g.setLineDash([]);
  if (summary) {
    const stats = [
      [a.length + " / " + total, "已评分"],
      [(a.reduce((s, v) => s + v, 0) / a.length).toFixed(1), "平均分"],
      [String(a.filter((v) => v === 5).length), "满分次数"],
    ];
    stats.forEach(([value, label], i) => {
      print(value, 245 + 295 * i, 1136, 61, 900);
      print(label, 245 + 295 * i, 1208, 32, 500);
    });
  } else {
    print("这个称号，你服不服？", 540, 1156, 48, 800);
  }
  // 导出独立的 PNG 文件，不把整张图的编码文本塞进下载地址。
  return new Promise<Blob>((resolve, reject) =>
    surface.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG 编码失败"));
    }, "image/png"),
  );
}
