import React, { lazy, Suspense, useEffect } from "react";
import UI from "./components/UI";
import { useStore } from "./store";
import { sharedIdFromLocation } from "./utils/inviteIdentity";
import { TOUCH_LAYOUT } from "./constants";

// 先显示可操作的页面，再加载三维引擎；本地树不下载共建管理或摄像头模块。
const Scene = lazy(() => import("./components/Scene"));
const SharedUI = lazy(() => import("./components/SharedUI"));

const App: React.FC = () => {
  const language = useStore((state) => state.language);
  const isZh = language === "zh";
  const sharedId = sharedIdFromLocation(location.hash);
  useEffect(() => {
    const switchTree = () => { if (sharedIdFromLocation(location.hash) !== sharedId) location.reload(); };
    window.addEventListener("hashchange", switchTree);
    return () => window.removeEventListener("hashchange", switchTree);
  }, [sharedId]);

  useEffect(() => {
    document.title = isZh
      ? "给你的特别礼物，圣诞快乐！"
      : "A Special Gift 4U, Merry Christmas!";
  }, [isZh]);

  return (
    <div className={`relative w-full h-full bg-black${TOUCH_LAYOUT ? " tree-touch" : ""}`}>
      {location.hash.startsWith('#t/')&&!sharedId ? <p role="alert" className="absolute top-8 z-20 bg-black p-4 text-white">邀请链接不完整，请重新复制整条链接。</p>
        : sharedId ? <Suspense fallback={null}><SharedUI shareId={sharedId} /></Suspense> : <UI />}
      <Suspense
        fallback={
          <div className="absolute inset-0 flex items-center justify-center text-white/50 tracking-widest text-xs uppercase">
            {isZh ? "体验加载中..." : "Loading Experience..."}
          </div>
        }
      >
        <Scene />
      </Suspense>
    </div>
  );
};

export default App;
