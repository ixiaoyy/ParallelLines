import { useRef, useState } from "react";
import { useStore } from "../store";
import { useShallow } from "zustand/react/shallow";

/** 管理本页手动添加的内容。按照片地址或愿望编号确认移除，不把内置示例列作用户数据。 */
export default function PageContents() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<string | number | null>(null);
  const { language, uploadedPhotoUrls, uploadedPhotoNames, wishCards, flyingCard, removeWish, setUploadedPhotoUrls } =
    useStore(useShallow(s=>({language:s.language,uploadedPhotoUrls:s.uploadedPhotoUrls,uploadedPhotoNames:s.uploadedPhotoNames,
      wishCards:s.wishCards,flyingCard:s.flyingCard,removeWish:s.removeWish,setUploadedPhotoUrls:s.setUploadedPhotoUrls})));
  const zh = language === "zh";
  const wishes = flyingCard ? [...wishCards, flyingCard] : wishCards;
  const title = zh ? "管理内容" : "Manage items";
  const total = uploadedPhotoUrls.length + wishes.length;

  function removal(key: string | number, label: string) {
    if (pending === key) return <div className="shrink-0 flex flex-col gap-1">
      <button type="button" className="text-xs px-2 py-1 rounded bg-rose-100 text-rose-900" onClick={() => {
        if (typeof key === "number") removeWish(key);
        else setUploadedPhotoUrls(useStore.getState().uploadedPhotoUrls.filter(url => url !== key));
        setPending(null);
      }}>{zh ? "确认移除" : "Remove now"}</button>
      <button type="button" className="text-xs py-1 text-stone-600" onClick={() => setPending(null)}>{zh ? "取消" : "Cancel"}</button>
    </div>;
    return <button type="button" aria-label={`${zh ? "移除" : "Remove"} ${label}`}
      className="shrink-0 text-xs text-stone-600 hover:text-rose-800 px-2 py-2 rounded hover:bg-stone-100"
      onClick={() => setPending(key)}>{zh ? "移除" : "Remove"}</button>;
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
      className="rounded-full border border-white/20 bg-black/50 px-3 py-1.5 text-xs text-white/85 hover:border-white/50">
      {title} · {total}
    </button>
    <dialog ref={dialog} aria-labelledby="contents-title" onClose={() => setPending(null)}
      onKeyDown={e => e.stopPropagation()} onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}
      className="m-auto p-0 border-0 rounded-xl bg-transparent text-stone-800 backdrop:bg-black/55"
      style={{ width: "min(390px, calc(100vw - 28px))" }}>
      <section className="flex flex-col bg-[#faf5ea] px-5 py-4" style={{ maxHeight: "min(75dvh, 560px)" }}>
        <header className="flex items-center justify-between pb-2 border-b border-stone-300">
          <h2 id="contents-title" className="text-lg font-semibold">{zh ? "这棵树上的内容" : "On your tree"}</h2>
          <button type="button" aria-label={zh ? "关闭管理列表" : "Close list"} className="h-9 w-9 rounded-full text-xl hover:bg-stone-200" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <div className="overflow-y-auto overscroll-contain" style={{ scrollbarWidth:"thin" }}>
          <h3 className="mt-4 mb-1 text-sm font-semibold">{zh ? "我的照片" : "My photos"} · {uploadedPhotoUrls.length}</h3>
          {uploadedPhotoUrls.length ? <ul>
            {uploadedPhotoUrls.map((url, i) => {
              const label = uploadedPhotoNames[url] || `${zh ? "照片" : "Photo"} ${i+1}`;
              return <li key={url} className="flex items-center gap-3 border-b border-stone-200 py-2">
                <img src={url} alt="" width="48" height="48" className="h-12 w-12 shrink-0 rounded object-cover" />
                <span className="min-w-0 flex-1 break-all text-sm">{label}</span>{removal(url,label)}
              </li>;
            })}
          </ul> : <p className="py-2 text-sm text-stone-600">{zh ? "还没有上传照片。" : "No uploaded photos yet."}</p>}
          <h3 className="mt-4 mb-1 text-sm font-semibold">{zh ? "我的愿望" : "My wishes"} · {wishes.length}</h3>
          {wishes.length ? <ul>{wishes.map(wish => <li key={wish.id} className="flex items-center gap-3 border-b border-stone-200 py-2">
            <div className="min-w-0 flex-1">
              {flyingCard?.id === wish.id && <small className="text-stone-600">{zh ? "正在飞向树枝" : "On its way"}</small>}
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{wish.text}</p>
            </div>{removal(wish.id, `${zh ? "愿望" : "wish"} ${wish.id}`)}
          </li>)}</ul> : <p className="py-2 text-sm text-stone-600">{zh ? "还没有写下愿望。" : "No wishes yet."}</p>}
        </div>
        <p className="pt-3 mt-2 text-xs text-stone-600 border-t border-stone-300">{zh ? "移除只影响本页，不会删除原文件。" : "Removing an item here leaves your original file untouched."}</p>
      </section>
    </dialog>
  </>;
}
