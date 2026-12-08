import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { useStore } from "../store";
import type { HangingCard } from "../types";

const writtenDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
});

interface Props {
  card: HangingCard;
  open: boolean;
  dimensions: RefObject<{ width: number; height: number }>;
}

/** 只有纸内下方还有原文才淡出末行，滚到底时完整露出落款。 */
function markUnreadLines(ink: HTMLDivElement) {
  ink.toggleAttribute("data-more", ink.scrollHeight - ink.clientHeight - ink.scrollTop > 1);
}

/** 树内的同一张纸：下半页托住上半页，展开才露出原文；dimensions 供枝头贴边时排版。 */
export default function WishCardReader({ card, open, dimensions }: Props) {
  const isZh = useStore(state => state.language === "zh");
  const readWish = useStore(state => state.readWish);
  const paper = useRef<HTMLElement>(null);
  const ink = useRef<HTMLDivElement>(null);
  const date = writtenDate.format(card.createdAt);

  useLayoutEffect(() => {
    const sheet = paper.current;
    if (!sheet) return;
    // 不同字数按原文撑开，收起后统一为枝头约 23 × 15 像素的小折纸。
    const measure = () => {
      const width = sheet.offsetWidth, height = sheet.offsetHeight;
      if (!width || !height) return;
      dimensions.current = { width, height };
      sheet.style.setProperty("--fold-x", String(23 / width));
      sheet.style.setProperty("--fold-y", String(30 / height));
      if (ink.current) markUnreadLines(ink.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [dimensions]);

  return (
    <div className="branch-letter" data-open={open} style={{ "--tilt": `${card.id % 2 ? -8 : 6}deg` } as CSSProperties}>
      <span className="wish-thread" aria-hidden="true" />
      <button type="button" id={`wish-pick-${card.id}`} className="wish-pick"
        aria-label={isZh ? `${open ? "合起" : "展开"}第 ${Math.abs(card.id)} 张愿望信纸` : `${open ? "Fold" : "Unfold"} wish ${Math.abs(card.id)}`}
        aria-expanded={open} aria-controls={`wish-ink-${card.id}`}
        onClick={() => readWish(open ? null : card.id)} />
      <article ref={paper} className="wish-paper" aria-hidden={!open}>
        <div className="wish-leaf wish-leaf--lower" aria-hidden="true" />
        <div className="wish-leaf wish-leaf--upper" aria-hidden="true">
          <div className="wish-leaf__front" />
          <div className="wish-leaf__back">
            <svg viewBox="0 0 160 70" preserveAspectRatio="none">
              <path d="M0 2 74 44 Q80 48 86 44 L160 2" fill="none" stroke="#b6a27a" strokeWidth="2" />
              <circle cx="80" cy="43" r="11" fill="#9a4939" />
              <path d="m80 36 1.8 4.8 4.7 1.5-4.7 1.7-1.8 4.5-1.6-4.5-4.6-1.7 4.6-1.5z" fill="#e0b292" />
            </svg>
          </div>
        </div>
        <div ref={ink} id={`wish-ink-${card.id}`} className="wish-ink" tabIndex={open ? 0 : -1}
          role="region" aria-label={isZh ? "愿望原文" : "Your written wish"}
          onScroll={e => markUnreadLines(e.currentTarget)}
          onWheel={e => { if (e.currentTarget.scrollHeight > e.currentTarget.clientHeight) e.stopPropagation(); }}
          onPointerDown={e => { if (e.currentTarget.scrollHeight > e.currentTarget.clientHeight) e.stopPropagation(); }}>
          <p>{card.text}</p>
          <time dateTime={date}>{date.replaceAll("-", ".")}</time>
        </div>
      </article>
    </div>
  );
}
