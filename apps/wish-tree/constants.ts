import { TreeConfig } from './types';

// 以主要输入方式识别触屏布局；横竖屏切换不改变交互模式。
export const TOUCH_LAYOUT = window.matchMedia('(pointer: coarse)').matches;

export const TREE_CONFIG: TreeConfig = {
  foliageCount: 35000,
  ornamentCount: 150, // Reduced from 500
  giftCount: 45, // New: Number of gift boxes
  polaroidCount: 24,
  treeHeight: 18,
  treeRadius: 6,
  chaosRadius: 10, // Reduced from 30 to 10 for tighter scatter
};

// If you want to ship static photos, list filenames here from `public/static/photos`.
// Example: export const STATIC_PHOTO_FILES: string[] = ['photo-1.jpg', 'photo-2.png']
// Leave empty to allow user uploads at runtime.
export const STATIC_PHOTO_FILES: string[] = [];

// 新建的本地示例，不进入原版静态相册模式；访客仍能上传或清空。
export const EXAMPLE_PHOTO_FILES = ["christmas-ornament.jpg", "christmas-cabin.jpg", "christmas-cocoa.jpg"] as const;
export const WISH_CARD_LIMIT = 24;
export const WISH_TEXT_LIMIT = 200;

export const COLORS = {
  background: '#050810',
  foliage: '#0f4d22',
  foliageHighlight: '#4ade80',
  ornamentGold: '#ffd700',
  ornamentRed: '#d92626',
  ribbon: '#fcd34d',
  star: '#fff5b6',
  snow: '#ffffff',
  giftRed: '#ef4444',
  giftGreen: '#22c55e',
  giftBlue: '#3b82f6',
  giftGold: '#eab308'
};

export const EXPLOSION_PALETTE = [
  '#FFD98A', // Warm Gold
  '#FFC1D9', // Soft Pink
  '#CFE9FF', // Sky Blue
  '#CFF5EC', // Mint Cyan
  '#FFFFFF', // Ivory White
];

// Animation durations in seconds
export const DURATIONS = {
  morph: 3.5,
  ribbon: 3.0,
  star: 0.8,
  ride: 15.0,
};
