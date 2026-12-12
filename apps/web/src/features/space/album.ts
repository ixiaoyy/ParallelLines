import { computed, nextTick, ref, watch, type ComputedRef } from "vue";
import { message } from "ant-design-vue";
import { useRoute, useRouter } from "vue-router";

import { currentLocale, uiText } from "@/shared/i18n/locale";
import type { SpaceJournalItem } from "./model";

export interface AlbumPhoto {
  entryId: string;
  src: string;
  key: string;
  day: string;
  caption: string;
  monthStart?: { label: string; count: number };
}

/** 配图也会进入原图链接；保留旧相对路径和浏览器图片来源，不允许脚本协议。 */
export function canPreview(url: string) {
  return /^(?:https?:\/\/|blob:|data:image\/|[^:/?#]*(?:[/?#]|$))/i.test(url);
}

/** 已通过可见性筛选的分享按发布时间聚合。查看原动态时用所属空间的读取方法复核，不能混读本人的工作区。 */
export function useSpaceAlbum(
  shares: ComputedRef<SpaceJournalItem[]>, refreshSpace: () => Promise<{ isSuccess: boolean }>,
) {
  const route = useRoute();
  const router = useRouter();
  // 旧资料页的内嵌空间沿用面板内部切换，不替换账号、资料等其他标签页的地址。
  const embedded = computed(() => route.name === "user-profile" && route.query.view !== "space");
  const inlineAlbum = ref(false);
  const albumOpen = computed(() => embedded.value ? inlineAlbum.value : route.query.tab === "album");

  /** 两个独立空间共用可回退的页签；保留现有入口、用户编号及其他查询参数。 */
  function selectAlbum(open: boolean) {
    if (open === albumOpen.value) return;
    if (embedded.value) {
      inlineAlbum.value = open;
      return;
    }
    void router.push({ path: route.path, query: { ...route.query, tab: open ? "album" : undefined } });
  }

  const albumPhotos = computed(() => {
    const month = new Intl.DateTimeFormat(currentLocale.value, { year: "numeric", month: "long" });
    const day = new Intl.DateTimeFormat(currentLocale.value, { dateStyle: "long" });
    const entries = shares.value
      .filter(entry => entry.media_urls.length)
      .map(entry => ({ entry, time: Date.parse(entry.created_at) }))
      .sort((a, b) => (Number.isFinite(b.time) ? b.time : -Infinity) - (Number.isFinite(a.time) ? a.time : -Infinity));
    const result: AlbumPhoto[] = [];
    let group: AlbumPhoto["monthStart"];
    for (const { entry, time } of entries) {
      const label = Number.isFinite(time) ? month.format(time) : uiText("日期未知");
      const published = Number.isFinite(time) ? day.format(time) : label;
      const caption = entry.title.trim() || (entry.content === "图片记录" ? "" : entry.content.trim());
      // 同一条的配图保持上传顺序。过滤无法打开的旧地址后再计数，避免空月份和错位的照片编号。
      for (const [index, src] of entry.media_urls.entries()) {
        if (!canPreview(src)) continue;
        const photo: AlbumPhoto = { entryId: entry.id, key: entry.id + ":" + index, src, day: published, caption };
        if (!group || group.label !== label) {
          group = { label, count: 0 };
          photo.monthStart = group;
        }
        group.count++;
        result.push(photo);
      }
    }
    return result;
  });
  const stream = ref<HTMLElement | null>(null);
  const loadingSource = ref(false);
  // 只在当前空间组件里保存定位信息。相册与原文存在不同排序，同一照片也可能出现多次。
  let origin: { layer: number; path: string; entryId: string; src: string } | null = null;

  /** 只替换预览的历史项，不增加后退次数，也不向 URL 写动态或照片信息。 */
  async function openSource(photo: AlbumPhoto) {
    const layer = window.history.state?.position;
    if (loadingSource.value || !albumOpen.value || typeof layer !== "number" || !window.history.state?.circlePhoto) return;
    const point = { layer, path: route.path, entryId: photo.entryId, src: photo.src };
    origin = point;
    loadingSource.value = true;
    try {
      const failure = await router.replace({
        path: point.path, query: { ...route.query, tab: undefined }, force: true, state: { circlePhoto: null },
      });
      if (failure || origin !== point || route.path !== point.path || !stream.value) return;
      inlineAlbum.value = false;
      await reloadStream();
    } finally {
      if (origin === point) loadingSource.value = false;
    }
  }

  /** 原文入口与失败重试共用同一次授权读取。重新排序不影响定位，撤回或换图不借用原位置的其他记录。 */
  async function reloadStream() {
    const point = origin;
    const result = await refreshSpace();
    if (!point || !result.isSuccess || point !== origin || !stream.value ||
        route.path !== point.path || window.history.state?.position !== point.layer) return;
    await nextTick();
    if (!albumPhotos.value.some(photo => photo.entryId === point.entryId && photo.src === point.src)) {
      origin = null;
      loadingSource.value = false;
      message.info(uiText("这条动态已不可见或照片已移除。"));
      return;
    }

    // 路由恢复和列表排版完成后再交还焦点。离开或退回相册时不能被迟到的读取带走。
    requestAnimationFrame(() => {
      if (point !== origin || !stream.value || route.path !== point.path || window.history.state?.position !== point.layer) return;
      const card = stream.value.querySelector<HTMLElement>(`[data-album-entry="${CSS.escape(point.entryId)}"]`);
      if (!card) return;
      card.scrollIntoView({ block: "start", behavior: "instant" });
      card.focus({ preventScroll: true });
    });
  }

  // 浏览器后退只回到相册。刷新后即使原来的序号被别的照片占据，也不定位到错误的缩略图。
  watch(router.currentRoute, () => {
    const point = origin;
    if (!point || point.path !== route.path || window.history.state?.position !== point.layer - 1) return;
    origin = null;
    loadingSource.value = false;
    if (embedded.value) inlineAlbum.value = true;
    requestAnimationFrame(() => {
      if (!stream.value || !albumOpen.value || window.history.state?.position !== point.layer - 1) return;
      const index = albumPhotos.value.findIndex(item => item.entryId === point.entryId && item.src === point.src);
      if (index < 0) return;
      const thumb = stream.value.querySelectorAll<HTMLAnchorElement>(".moment-album .space-journal-card__photo")[index];
      if (!thumb) return;
      thumb.scrollIntoView({ block: "center", behavior: "instant" });
      thumb.focus({ preventScroll: true });
    });
  }, { flush: "post" });

  return { albumOpen, selectAlbum, albumPhotos, stream, openSource, loadingSource, reloadStream };
}
