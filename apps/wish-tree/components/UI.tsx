import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useStore } from "../store";
import { TreeMorphState } from "../types";
import GestureController from "./GestureController";
import { EXAMPLE_PHOTO_FILES, STATIC_PHOTO_FILES, TOUCH_LAYOUT, TREE_CONFIG, WISH_CARD_LIMIT, WISH_TEXT_LIMIT } from "../constants";
import { compressImageFile } from "../utils/photoUpload";
import PageContents from "./PageContents";
import PhotoPicker from "./PhotoPicker";
import MusicButton from "./MusicButton";

const InviteDialog=lazy(()=>import("./InviteDialog"));
const UI: React.FC<{shared?:{tools:React.ReactNode;composer:React.ReactNode}}> = ({shared}) => {
  const {
    isCameraEnabled,
    setCameraEnabled,
    triggerWish,
    isFlyingWish,
    wishCards,
    treeState,
    startRide,
    exitRide,
    uploadedPhotoUrls,
    showExamplePhotos,
    setUploadedPhotoUrls,
    language,
    toggleLanguage,
  } = useStore(useShallow(s=>({
    isCameraEnabled:s.isCameraEnabled,setCameraEnabled:s.setCameraEnabled,triggerWish:s.triggerWish,
    isFlyingWish:s.isFlyingWish,wishCards:s.wishCards,treeState:s.treeState,startRide:s.startRide,exitRide:s.exitRide,
    uploadedPhotoUrls:s.uploadedPhotoUrls,showExamplePhotos:s.showExamplePhotos,setUploadedPhotoUrls:s.setUploadedPhotoUrls,
    language:s.language,toggleLanguage:s.toggleLanguage,
  })));

  const [wishText, setWishText] = useState("");
  const [invite,setInvite]=useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const uploadVersion = useRef(0);

  useEffect(() => {
    if (!TOUCH_LAYOUT) return;
    let timer: number | undefined;
    const dismissOnInteract = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest(".tree-ui")) return;
      window.removeEventListener("pointerdown", dismissOnInteract, true);
      timer = window.setTimeout(() => setHintDismissed(true), 2200);
    };
    window.addEventListener("pointerdown", dismissOnInteract, true);
    return () => {
      window.removeEventListener("pointerdown", dismissOnInteract, true);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  const isStaticPhotoMode = STATIC_PHOTO_FILES.length > 0;
  const photoCount = showExamplePhotos ? EXAMPLE_PHOTO_FILES.length : uploadedPhotoUrls.length;
  const isZh = language === "zh";
  const wishesFull = wishCards.length >= WISH_CARD_LIMIT;
  const cannotSend = !wishText.trim() || isFlyingWish || wishesFull;
  const copy = isZh
    ? {
        title: "圣诞快乐",
        subtitleLine1: "启用相机，张开或移动手掌",
        subtitleLine2: "以解锁魔法",
        enableCamera: "启用相机",
        cameraGestures: "相机手势",
        viewHint: "单指环视 · 双指缩放和平移",
        resetView: "回正视角",
        uploadPhotos: TOUCH_LAYOUT ? "从相册选照片" : "上传照片",
        staticPhotos: "静态照片",
        examples: "示例",
        startJourney: "开始旅程",
        exitRide: "退出旅程",
        wishPlaceholder: "许个愿望...",
        send: "发送",
        clearPhotos: "清空照片",
      }
    : {
        title: "MERRY CHRISTMAS",
        subtitleLine1: "Enable camera, open or move your hand to",
        subtitleLine2: "unlock the magic",
        enableCamera: "ENABLE CAMERA",
        cameraGestures: "Camera",
        viewHint: "Drag to orbit · Pinch to zoom · Two fingers to pan",
        resetView: "Reset view",
        uploadPhotos: TOUCH_LAYOUT ? "Photo album" : "Upload Photos",
        staticPhotos: "Static Photos",
        examples: "Examples",
        startJourney: "Start Journey",
        exitRide: "Exit Ride",
        wishPlaceholder: "Make a wish...",
        send: "SEND",
        clearPhotos: "Clear photos",
      };

  const handleSendWish = (e: React.FormEvent) => {
    e.preventDefault();
    if (triggerWish(wishText)) setWishText("");
  };

  const handlePhotoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;
    const version = ++uploadVersion.current;
    event.target.value = "";
    const limitedFiles = files.slice(0, TREE_CONFIG.polaroidCount);
    const compressed = await Promise.all(
      limitedFiles.map(async (file) => {
        try {
          return await compressImageFile(file, 2048);
        } catch {
          return file;
        }
      })
    );
    // 压缩期间若又重新选图或清空，只采用最新的一次选择。
    if (version !== uploadVersion.current) return;
    const urls = compressed.map((blob) => URL.createObjectURL(blob));
    setUploadedPhotoUrls(urls, Object.fromEntries(urls.map((url, i) => [url, limitedFiles[i].name])));
  };

  const handleClearPhotos = () => {
    ++uploadVersion.current;
    setUploadedPhotoUrls([]);
  };

  // Show Ride button when tree is mostly formed (> 0.8)
  const isTreeReady = useStore(s=>s.morphProgress>0.8);

  // Check if we are in any ride-related state to hide general UI
  const isRideMode =
    treeState === TreeMorphState.RIDE ||
    treeState === TreeMorphState.RIDE_PREPARE ||
    treeState === TreeMorphState.RIDE_RIBBON ||
    treeState === TreeMorphState.RIDE_FIREWORK;

  // 触屏把可选相机手势放在操作栏，腾出首屏给树；桌面仍在原位置。
  const cameraToggle = (
    <button type="button" aria-pressed={isCameraEnabled}
      onClick={() => setCameraEnabled(!isCameraEnabled)}
      className="tree-camera-toggle flex items-center gap-3 group transition-all duration-300">
      <span aria-hidden="true" className={`tree-camera-switch w-8 h-4 rounded-full border border-[#ffd700] flex items-center p-0.5 transition-all duration-500 ${
        isCameraEnabled ? "bg-[#ffd700]/10 shadow-[0_0_10px_rgba(255,215,0,0.2)]" : "bg-transparent"
      }`}>
        <span className={`w-2.5 h-2.5 rounded-full bg-[#ffd700] shadow-sm transition-transform duration-300 ${
          isCameraEnabled ? "translate-x-3.5 shadow-[0_0_10px_#ffd700]" : "translate-x-0"
        }`} />
      </span>
      <span className="tree-camera-label text-[#ffd700] text-[9px] font-bold tracking-[0.25em] uppercase group-hover:text-white transition-colors">
        {TOUCH_LAYOUT ? copy.cameraGestures : copy.enableCamera}
      </span>
    </button>
  );

  return (
    <>
      <GestureController />

      {/* Main UI Layer */}
      <div className={`tree-ui absolute inset-0 pointer-events-none p-6 md:p-10 z-10 flex flex-col justify-between${isRideMode ? " tree-ui--ride" : ""}`}>
        {/* TOP SECTION: Header (Left) + Controls (Right) */}
        <div className="tree-ui-top flex justify-between items-start w-full">
          {/* Header (Top Left) */}
          <div
            className={`tree-ui-heading flex flex-col items-start gap-4 transition-opacity duration-1000 ${
              isRideMode ? "opacity-0" : "opacity-100"
            }`}
          >
            <div className="space-y-2">
              <h1
                className="tree-ui-title text-2xl md:text-4xl font-bold tracking-[0.15em]"
                style={{
                  fontFamily: "serif",
                  background:
                    "linear-gradient(90deg, #ffffff 0%, #ffd700 50%, #ffffff 100%)",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  filter: "drop-shadow(0 0 15px rgba(255, 215, 0, 0.3))",
                }}
              >
                {copy.title}
              </h1>
              {!TOUCH_LAYOUT && <p className="text-white text-[10px] md:text-xs font-light tracking-widest opacity-90 max-w-sm leading-relaxed">
                {copy.subtitleLine1} <br />
                {copy.subtitleLine2}
              </p>}
            </div>

            {/* Camera Toggle */}
            {!TOUCH_LAYOUT && <div className="pointer-events-auto mt-1">{cameraToggle}</div>}
          </div>

          {/* Top Right Controls (Start/Exit Ride) */}
          <div className="tree-tools pointer-events-auto flex flex-col items-end gap-2">
            {!shared && !isStaticPhotoMode && (
                <div className="tree-photo-tools flex items-center gap-2">
                  <PhotoPicker accept="image/*" multiple onChange={handlePhotoUpload}
                    title={uploadedPhotoUrls.length ? (isZh ? "重新选图会替换本页已上传的照片" : "Choosing new photos replaces this page’s uploads") : undefined}
                    className="tree-photo-button group flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/20 bg-black/40 backdrop-blur-md hover:bg-white/10 transition-all duration-300"
                  >
                    <span className="text-white/80 text-[8px] tracking-[0.2em] font-bold uppercase group-hover:text-white">
                      {copy.uploadPhotos}
                    </span>
                    <span className="tree-photo-count text-white/50 text-[8px] tracking-[0.2em] font-bold uppercase">
                      {photoCount}/{TREE_CONFIG.polaroidCount}
                      {showExamplePhotos && <span className="tree-photo-example">{` · ${copy.examples}`}</span>}
                    </span>
                  </PhotoPicker>
                  {photoCount > 0 && (
                    <button
                      onClick={handleClearPhotos}
                      aria-label={copy.clearPhotos}
                      className="group flex items-center justify-center w-7 h-7 rounded-full border border-white/20 bg-black/40 backdrop-blur-md hover:bg-white/10 transition-all duration-300"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="12"
                        height="12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="text-white/70 group-hover:text-white"
                      >
                        <path d="M3 6h18" />
                        <path d="M8 6v-2h8v2" />
                        <path d="M6 6l1 14h10l1-14" />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                      </svg>
                    </button>
                  )}
                </div>
            )}
            {!shared && isStaticPhotoMode && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-full border border-white/10 bg-black/30 backdrop-blur-md">
                <span className="text-white/60 text-[9px] tracking-[0.2em] font-bold uppercase">
                  {copy.staticPhotos}
                </span>
                <div className="text-white/40 text-[9px] tracking-[0.2em] font-bold uppercase">
                  {STATIC_PHOTO_FILES.length}
                </div>
              </div>
            )}
            {TOUCH_LAYOUT && cameraToggle}
            {shared ? shared.tools : <>
              <button type="button" className="tree-night-button" onClick={()=>setInvite(true)}>{isZh?'邀请朋友共建':'Invite friends'}</button>
              {invite&&<Suspense fallback={null}><InviteDialog close={()=>setInvite(false)}/></Suspense>}
              <PageContents />
            </>}
            {isTreeReady && !isRideMode && (
              <button
                onClick={startRide}
                className="group flex items-center gap-2 px-4 py-2 rounded-full border border-[#ffd700]/30 bg-black/40 backdrop-blur-md hover:bg-[#ffd700]/10 transition-all duration-300 hover:border-[#ffd700]"
              >
                <span className="tree-journey-label text-[#ffd700] text-[9px] tracking-[0.2em] font-bold uppercase">
                  {copy.startJourney}
                </span>
                <div className="w-1.5 h-1.5 rounded-full bg-[#ffd700] shadow-[0_0_6px_#ffd700] group-hover:scale-125 transition-transform duration-300" />
              </button>
            )}

            {/* Exit Ride Button */}
            {isRideMode && (
              <button
                onClick={exitRide}
                className="tree-exit group flex items-center gap-2 px-4 py-2 rounded-full border border-white/20 bg-black/40 backdrop-blur-md hover:bg-white/10 transition-all duration-300"
              >
                <span className="tree-journey-label text-white/80 text-[9px] tracking-[0.2em] font-bold uppercase group-hover:text-white">
                  {copy.exitRide}
                </span>
                <div className="w-1.5 h-1.5 rounded-full bg-white/50 group-hover:bg-white transition-colors duration-300" />
              </button>
            )}
          </div>
        </div>

        {/* BOTTOM UI: Wish Input (Centered) */}
        <div className="tree-ui-bottom relative w-full flex items-end justify-center">
          {TOUCH_LAYOUT && !isRideMode && <div className={`tree-viewbar${hintDismissed ? " is-compact" : ""}`}>
            <p className={hintDismissed ? "is-hidden" : undefined}>{copy.viewHint}</p>
            <button type="button" className="tree-night-button tree-reset-view" onClick={() => useStore.getState().returnToOverview()}>
              {copy.resetView}
            </button>
          </div>}
          <div
            inert={!isTreeReady || isRideMode}
            className={`tree-composer-wrap transition-all duration-1000 transform ${
              isTreeReady && !isRideMode
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-10 pointer-events-none"
            }`}
          >
            {shared ? shared.composer : <><form
              onSubmit={handleSendWish}
              className="tree-personal-composer flex items-center rounded-full px-6 py-3 border backdrop-blur-md pointer-events-auto group animate-breathe-glow"
            >
              <div className="absolute inset-0 rounded-full bg-gradient-to-r from-[#ffd700]/5 via-white/10 to-[#ffd700]/5 opacity-50 pointer-events-none" />

              <textarea
                rows={1}
                value={wishText}
                onChange={(e) => setWishText(e.target.value)}
                onKeyDown={e => {
                  // 桌面保留回车发送，Shift+回车和触屏回车均可换行；输入法选字时不误发。
                  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 ||
                    window.matchMedia("(pointer: coarse)").matches) return;
                  e.preventDefault();
                  if (!cannotSend) e.currentTarget.form?.requestSubmit();
                }}
                aria-label={copy.wishPlaceholder}
                title={isZh ? "可输入多行；电脑上按 Shift+Enter 换行" : "For a new line on desktop, press Shift+Enter"}
                placeholder={copy.wishPlaceholder}
                maxLength={WISH_TEXT_LIMIT}
                style={{ fontFamily: "'Space Mono', monospace" }}
                className="wish-composer relative z-10 w-48 bg-transparent border-none outline-none text-white text-xs placeholder:text-white/40 tracking-wider"
              />

              <button
                type="submit"
                disabled={cannotSend}
                style={{ fontFamily: "'Space Mono', monospace" }}
                className={`
                            relative z-10 ml-4 text-[10px] font-bold tracking-widest uppercase transition-all duration-300
                            ${
                              cannotSend
                                ? "text-white/20 cursor-not-allowed"
                                : "text-white hover:text-[#ffd700] hover:scale-110 cursor-pointer shadow-black/0 drop-shadow-[0_0_8px_rgba(255,215,0,0.5)]"
                            }
                        `}
              >
                {isFlyingWish ? "..." : copy.send}
              </button>
            </form>
            {wishesFull && (
              <p className="mt-2 text-center text-xs text-white/70">
                {isZh ? `本页最多挂 ${WISH_CARD_LIMIT} 张愿望卡。` : `This preview holds ${WISH_CARD_LIMIT} wish cards.`}
              </p>
            )}
            <p className="sr-only" role="status">
              {wishCards.length > 0 && !isFlyingWish
                ? isZh ? "愿望已挂上树。" : "Your wish is on the tree." : ""}
            </p></>}
          </div>
        </div>

        <div className="tree-locale absolute bottom-4 left-4 flex items-center gap-2 pointer-events-auto">
          <MusicButton zh={isZh} />
          {/* 分享访问码只保留在原页，跨入口只附带固定的许愿树标识。 */}
          <a href="/feedback.html#wish" target="_blank" rel="noopener noreferrer"
             className="inline-flex min-h-11 items-center rounded-full bg-black/50 px-3 text-xs text-white">
            {isZh ? "反馈" : "Feedback"}
          </a>
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={isZh ? "切换到英文" : "切换到中文"}
            className="w-9 h-9 rounded-full border border-[#ffd700]/70 bg-black/50 text-[#ffd700] text-[11px] font-bold tracking-widest flex items-center justify-center shadow-[0_0_12px_rgba(255,215,0,0.2)] hover:shadow-[0_0_16px_rgba(255,215,0,0.4)] transition-all duration-300"
          >
            {isZh ? "EN" : "中"}
          </button>
        </div>
      </div>
    </>
  );
};

export default UI;
