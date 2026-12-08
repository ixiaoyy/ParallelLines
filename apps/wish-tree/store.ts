import { create } from 'zustand';
import { TreeMorphState, type HangingCard, type WishCard } from './types';
import { EXAMPLE_WISH_CARDS, TOUCH_LAYOUT, WISH_CARD_LIMIT, WISH_TEXT_LIMIT } from './constants';

interface AppState {
  treeState: TreeMorphState;
  morphProgress: number; // 0 to 1
  ribbonProgress: number; // 0 to 1
  starProgress: number; // 0 to 1

  // Camera / Gesture State
  isCameraEnabled: boolean;
  isHandDetected: boolean;
  gestureTargetX: number | null; // -1 to 1 (yaw control)
  gestureTargetY: number | null; // -1 to 1 (pitch control)
  homeViewRequest: number;

  // Wish System
  wishCount: number; // Increment to trigger new wish
  lastAbsorptionTime: number; // Timestamp when tree absorbed energy
  isLastAbsorptionSpecial: boolean; // Tracks if the last wish was a special multicolor one
  isFlyingWish: boolean; // State to track if a wish is currently in flight
  flyingCard: WishCard | null;
  wishCards: HangingCard[];
  readingCardId: number | null;
  uploadedPhotoUrls: string[];
  uploadedPhotoNames: Record<string, string>;
  sharedPhotoBranches: Record<string,number>;
  showExamplePhotos: boolean;
  showExampleCards: boolean;

  // UI Language
  language: 'zh' | 'en';

  // Actions
  setTreeState: (state: TreeMorphState) => void;
  setMorphProgress: (progress: number) => void;
  setRibbonProgress: (progress: number) => void;
  setStarProgress: (progress: number) => void;
  setCameraEnabled: (enabled: boolean) => void;
  setHandDetected: (detected: boolean) => void;
  setGestureTarget: (x: number | null, y: number | null) => void;
  returnToOverview: () => void;
  setUploadedPhotoUrls: (urls: string[], names?: Record<string, string>) => void;
  toggleLanguage: () => void;

  triggerWish: (text: string) => boolean;
  landWish: (id: number, branch: number) => void;
  readWish: (id: number | null) => void;
  removeWish: (id: number) => void;
  triggerAbsorption: (isSpecial?: boolean) => void;

  resetExperience: () => void;
  assembleTree: () => void;
  startRide: () => void;
  exitRide: () => void;
}

export const useStore = create<AppState>((set, get) => ({
  // 触屏没有滚轮，直接展示成形的树和许愿入口；桌面保留散粒子开场。
  treeState: TOUCH_LAYOUT ? TreeMorphState.TREE_SHAPE : TreeMorphState.SCATTERED,
  morphProgress: TOUCH_LAYOUT ? 1 : 0,
  ribbonProgress: 0,
  starProgress: 0,

  isCameraEnabled: false,
  isHandDetected: false,
  gestureTargetX: null,
  gestureTargetY: null,
  homeViewRequest: 0,

  wishCount: 0,
  lastAbsorptionTime: 0,
  isLastAbsorptionSpecial: false,
  isFlyingWish: false,
  flyingCard: null,
  wishCards: [],
  readingCardId: null,
  uploadedPhotoUrls: [],
  uploadedPhotoNames: {},
  sharedPhotoBranches: {},
  showExamplePhotos: true,
  showExampleCards: true,
  language: 'en',

  setTreeState: (state) => set({ treeState: state }),
  setMorphProgress: (progress) => set({ morphProgress: progress }),
  setRibbonProgress: (progress) => set({ ribbonProgress: progress }),
  setStarProgress: (progress) => set({ starProgress: progress }),
  setCameraEnabled: (enabled) => set({ isCameraEnabled: enabled }),
  setHandDetected: (detected) => set({ isHandDetected: detected }),
  setGestureTarget: (x, y) => set({ gestureTargetX: x, gestureTargetY: y }),
  // 回正只发出镜头请求，不改变树形、愿望和礼盒状态。
  returnToOverview: () => set(state => ({ homeViewRequest: state.homeViewRequest + 1, gestureTargetX: null, gestureTargetY: null })),
  // 用户选择了自己的照片，或点了清空，替换初始示例而不是混到一起。
  setUploadedPhotoUrls: (urls, names = get().uploadedPhotoNames) => {
    // 逐张移除和整批替换共用这一入口；只释放已离开本页相册的对象地址。
    const removed = get().uploadedPhotoUrls.filter(url => !urls.includes(url));
    set({ uploadedPhotoUrls: urls, showExamplePhotos: false,
      uploadedPhotoNames: Object.fromEntries(urls.map(url => [url, names[url] ?? ''])) });
    removed.forEach(url => URL.revokeObjectURL(url));
  },
  toggleLanguage: () =>
    set((state) => ({ language: state.language === 'zh' ? 'en' : 'zh' })),

  // 只有通过长度和数量检查的愿望会开始原版的飞行；这份数据只留在当前页面。
  triggerWish: (text) => {
    const { flyingCard, wishCards, wishCount } = get();
    // 只用 trim 判空；纸上保留用户写下的缩进、空行和标点。
    if (!text.trim() || text.length > WISH_TEXT_LIMIT || flyingCard || wishCards.length >= WISH_CARD_LIMIT) return false;
    const id = wishCount + 1;
    set({ wishCount: id, isFlyingWish: true, readingCardId: null, flyingCard: { id, text, createdAt: Date.now() } });
    return true;
  },
  landWish: (id, branch) => {
    const card = get().flyingCard;
    if (card?.id !== id) return;
    set((state) => ({ flyingCard: null, isFlyingWish: false, wishCards: [...state.wishCards, { ...card, branch }] }));
  },
  readWish: (id) => set((state) => {
    const valid = id !== null && (
      state.wishCards.some((wish) => wish.id === id) ||
      (state.showExampleCards && EXAMPLE_WISH_CARDS.some((card) => card.id === id))
    );
    return { readingCardId: valid ? id : null };
  }),
  // 用投递编号移除同一份愿望，重名或同文的另一张保留；飞行中取消后不会再落卡。
  removeWish: (id) => set(state => ({
    wishCards: state.wishCards.filter(card => card.id !== id),
    readingCardId: state.readingCardId === id ? null : state.readingCardId,
    ...(state.flyingCard?.id === id ? { flyingCard: null, isFlyingWish: false } : {}),
  })),
  triggerAbsorption: (isSpecial = false) => set({
    lastAbsorptionTime: Date.now() / 1000,
    isLastAbsorptionSpecial: isSpecial
  }),

  resetExperience: () => set({
    treeState: TreeMorphState.SCATTERED,
    morphProgress: 0,
    ribbonProgress: 0,
    starProgress: 0,
    gestureTargetX: null,
    gestureTargetY: null,
    isHandDetected: false,
    isFlyingWish: get().flyingCard !== null,
    isLastAbsorptionSpecial: false
  }),

  assembleTree: () => {
    const { treeState } = get();
    if (treeState !== TreeMorphState.SCATTERED) return;
    set({ treeState: TreeMorphState.MORPHING });
  },

  startRide: () => {
    const { treeState, morphProgress } = get();
    if (treeState !== TreeMorphState.TREE_SHAPE && morphProgress < 0.8) return;

    set({
      treeState: TreeMorphState.RIDE_RIBBON,
      ribbonProgress: 0,
      isCameraEnabled: false,
      isHandDetected: false,
      gestureTargetX: null,
      gestureTargetY: null
    });
  },

  exitRide: () => {
    set({
      treeState: TreeMorphState.TREE_SHAPE,
      ribbonProgress: 0 // Reset ribbon so it disappears
    });
  }
}));
