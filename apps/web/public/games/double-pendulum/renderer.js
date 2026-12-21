import {SIZE} from './physics.js';

export const PALETTES = Object.freeze({
  aurora: {
    name: '极光',
    bgCenter: '#131d33',
    bgEdge: '#070a13',
    innerColor: 'rgba(185, 164, 255, 0.16)',
    hueAt: (phase) => 168 + 54 * (0.5 + 0.5 * Math.sin(phase * 0.032)) + 44 * (0.5 + 0.5 * Math.cos(phase * 0.017)),
    sat: 86,
    light: 66
  },
  solar: {
    name: '星火',
    bgCenter: '#24141c',
    bgEdge: '#09070d',
    innerColor: 'rgba(255, 160, 128, 0.15)',
    hueAt: (phase) => (352 + 56 * (0.5 + 0.5 * Math.sin(phase * 0.036))) % 360,
    sat: 92,
    light: 65
  },
  celadon: {
    name: '青瓷',
    bgCenter: '#0f2124',
    bgEdge: '#060c11',
    innerColor: 'rgba(142, 197, 255, 0.15)',
    hueAt: (phase) => 152 + 52 * (0.5 + 0.5 * Math.sin(phase * 0.03)),
    sat: 76,
    light: 68
  },
  prism: {
    name: '棱镜',
    bgCenter: '#17152c',
    bgEdge: '#070912',
    innerColor: 'rgba(244, 156, 255, 0.14)',
    hueAt: (phase) => (185 + phase * 1.15) % 360,
    sat: 88,
    light: 67
  }
});

export const TRAIL_LIMITS = Object.freeze({
  short: 720,
  long: 2400,
  endless: 9600
});

function colorFor(palette, phase, speedRatio, alpha, lightBoost = 0) {
  const hue = Math.round(palette.hueAt(phase) / 6) * 6;
  const light = Math.min(94, Math.round(palette.light + speedRatio * 12 + lightBoost));
  return `hsla(${hue}, ${palette.sat}%, ${light}%, ${alpha.toFixed(3)})`;
}

export function drawScene(ctx, width, height, {segments, sparks, paletteKey, trailMode}) {
  const palette = PALETTES[paletteKey] || PALETTES.aurora;
  const scale = Math.min(width / SIZE.width, height / SIZE.height);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.setTransform(
    scale,
    0,
    0,
    scale,
    (width - SIZE.width * scale) / 2,
    (height - SIZE.height * scale) / 2
  );

  const count = segments.length;
  if (count === 0 && sparks.length === 0) return;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Subtle inner-bob ghost filament for depth
  if (count > 1) {
    const innerStart = Math.max(0, count - 420);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = palette.innerColor;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = innerStart + 1; i < count; i += 2) {
      const prev = segments[i - 1].first;
      const cur = segments[i].first;
      if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 40) continue;
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
    }
    ctx.stroke();
  }

  // 2. Additive optical glow + main core trail (batched for smooth 60fps)
  ctx.globalCompositeOperation = 'lighter';
  const endless = trailMode === 'endless';
  const denom = Math.max(count - 1, 1);

  const drawPass = (passType, startIndex) => {
    for (let i = startIndex; i < count; ) {
      const seg = segments[i];
      const progress = i / denom;
      const fade = endless ? 0.42 + 0.58 * Math.pow(progress, 0.7) : Math.pow(progress, 1.35);
      const speedRatio = Math.min(seg.speed / 12, 1);
      const alphaBucket = Math.floor(fade * 9) / 9;
      const hueBucket = Math.floor(palette.hueAt(seg.phase) / 10);

      let alpha;
      let lineWidth;
      let lightBoost = 0;

      if (passType === 'glow') {
        alpha = 0.035 + alphaBucket * 0.14;
        lineWidth = 5.4 + alphaBucket * 3.2 - speedRatio * 1.1;
      } else if (passType === 'core') {
        alpha = 0.12 + alphaBucket * 0.78;
        lineWidth = 1.55 + alphaBucket * 1.45 - speedRatio * 0.35;
      } else {
        const tipProgress = (i - startIndex) / Math.max(count - startIndex - 1, 1);
        alpha = 0.25 + tipProgress * 0.65;
        lineWidth = 0.95 + tipProgress * 0.7;
        lightBoost = 24;
      }

      ctx.strokeStyle = colorFor(palette, seg.phase, speedRatio, alpha, lightBoost);
      ctx.lineWidth = lineWidth;
      ctx.beginPath();

      for (; i < count; i++) {
        const cur = segments[i];
        const curFade = endless
          ? 0.42 + 0.58 * Math.pow(i / denom, 0.7)
          : Math.pow(i / denom, 1.35);
        if (
          Math.floor(palette.hueAt(cur.phase) / 10) !== hueBucket ||
          Math.floor(curFade * 9) / 9 !== alphaBucket
        ) {
          break;
        }
        ctx.moveTo(cur.from.x, cur.from.y);
        ctx.lineTo(cur.to.x, cur.to.y);
      }
      ctx.stroke();
    }
  };

  // Glow pass (skip oldest segments in endless mode to keep bloom crisp and fast)
  const glowStart = endless ? Math.max(0, count - 3200) : 0;
  drawPass('glow', glowStart);
  drawPass('core', 0);

  // Hot luminous filament near the active tip
  if (count > 2) {
    const tipStart = Math.max(0, count - 180);
    drawPass('tip', tipStart);
  }

  // 3. Stardust sparks shed during fast swings
  if (sparks.length > 0) {
    for (const p of sparks) {
      const lifeRatio = Math.max(0, p.life / p.maxLife);
      const r = p.size * (0.4 + 0.6 * lifeRatio);
      const hue = Math.round(palette.hueAt(p.phase));
      ctx.fillStyle = `hsla(${hue}, ${palette.sat}%, 84%, ${(lifeRatio * 0.85).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalCompositeOperation = 'source-over';
}

export function exportArtwork({segments, sparks, paletteKey, trailMode}) {
  const palette = PALETTES[paletteKey] || PALETTES.aurora;
  const out = document.createElement('canvas');
  out.width = SIZE.width * 2;
  out.height = SIZE.height * 2;
  const ctx = out.getContext('2d');

  // Deep studio backdrop
  const grad = ctx.createRadialGradient(
    out.width * 0.5,
    out.height * 0.5,
    40,
    out.width * 0.5,
    out.height * 0.5,
    out.width * 0.62
  );
  grad.addColorStop(0, palette.bgCenter);
  grad.addColorStop(1, palette.bgEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, out.width, out.height);

  // Subtle orbital reticle
  ctx.save();
  ctx.scale(2, 2);
  ctx.strokeStyle = 'rgba(190, 212, 242, 0.08)';
  ctx.lineWidth = 0.8;
  ctx.setLineDash([3, 6]);
  ctx.beginPath();
  ctx.arc(SIZE.x, SIZE.y, SIZE.length, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(SIZE.x, SIZE.y, SIZE.length * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Draw light trail on offscreen buffer and composite
  const trailCanvas = document.createElement('canvas');
  trailCanvas.width = out.width;
  trailCanvas.height = out.height;
  drawScene(trailCanvas.getContext('2d'), trailCanvas.width, trailCanvas.height, {
    segments,
    sparks,
    paletteKey,
    trailMode
  });
  ctx.drawImage(trailCanvas, 0, 0);

  // Minimal watermark
  ctx.fillStyle = 'rgba(244, 239, 230, 0.42)';
  ctx.font = '600 18px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`PARALLEL LINES · DOUBLE PENDULUM (${palette.name})`, out.width - 32, out.height - 26);

  return out.toDataURL('image/png');
}
