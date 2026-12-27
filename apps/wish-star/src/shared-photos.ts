import { computed, onScopeDispose, shallowRef, watch, type Ref } from "vue";

import type { SharedWishTree, WishAccess } from "@/features/wish-tree/shared-api";
import { fetchWishPhoto } from "./shared-api";

/** 挂件只拿已授权的照片；换树和摘下即时释放本地对象地址。 */
export function useSharedWishPhotos(access: Ref<WishAccess | null>, tree: Ref<SharedWishTree | undefined>) {
  const urls = shallowRef(new Map<string, string>());
  const failed = shallowRef(new Set<string>());
  const active = shallowRef(new Set<string>());
  const photoKeys = computed(() => (tree.value?.items ?? [])
    .filter((item) => item.has_photo).map((item) => item.id).join(","));
  let currentTree: string | undefined;
  let controller: AbortController | undefined;

  function clearVisiblePhotos() {
    for (const url of urls.value.values()) URL.revokeObjectURL(url);
    urls.value = new Map();
    failed.value = new Set();
    active.value = new Set();
  }

  async function fetchOne(itemId: string, source: WishAccess, signal: AbortSignal) {
    if (urls.value.has(itemId) || active.value.has(itemId) || signal.aborted) return;
    active.value = new Set(active.value).add(itemId);
    try {
      const blob = await fetchWishPhoto(source, itemId, signal);
      if (!signal.aborted) {
        urls.value = new Map(urls.value).set(itemId, URL.createObjectURL(blob));
        failed.value = new Set([...failed.value].filter((id) => id !== itemId));
      }
    } catch {
      if (!signal.aborted) failed.value = new Set(failed.value).add(itemId);
    } finally {
      if (!signal.aborted) active.value = new Set([...active.value].filter((id) => id !== itemId));
    }
  }

  watch([access, photoKeys], ([source, keys]) => {
    controller?.abort();
    active.value = new Set();
    if (currentTree !== source?.shareId) clearVisiblePhotos();
    currentTree = source?.shareId;
    if (!source) return;
    const ids = keys ? keys.split(",") : [];
    const keep = new Set(ids);
    const retained = new Map<string, string>();
    for (const [id, url] of urls.value) {
      if (keep.has(id)) retained.set(id, url);
      else URL.revokeObjectURL(url);
    }
    urls.value = retained;
    failed.value = new Set([...failed.value].filter((id) => keep.has(id)));
    controller = new AbortController();
    const signal = controller.signal;
    // 照片最多 12 张；每次并行 3 张，不让预览占满挂件写入通道。
    void (async () => {
      for (let i = 0; i < ids.length && !signal.aborted; i += 3) {
        await Promise.all(ids.slice(i, i + 3).map((id) => fetchOne(id, source, signal)));
      }
    })();
  }, { immediate: true });

  onScopeDispose(() => { controller?.abort(); clearVisiblePhotos(); });

  return {
    urls,
    failed,
    active,
    retry(itemId: string) {
      const source = access.value;
      if (source && controller) void fetchOne(itemId, source, controller.signal);
    },
  };
}
