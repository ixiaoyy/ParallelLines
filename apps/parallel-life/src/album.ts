import { toRaw } from "vue";
import type { Entry, PortraitFeedback, Work } from "./plays";

/** 一次短事务同步保存索引与原图。账号属于复合主键，列表只读缩略图。 */
async function access<T>(write: boolean, run: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("parallel-life", 1);
    open.onupgradeneeded = () => {
      const index = open.result.createObjectStore("entries", { keyPath: ["owner", "id"] });
      index.createIndex("recent", ["owner", "created", "id"]);
      index.createIndex("saved", ["owner", "starred", "created", "id"]);
      index.createIndex("daily", ["owner", "mode", "day", "scene"]);
      open.result.createObjectStore("photos");
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(["entries", "photos"], write ? "readwrite" : "readonly");
      db.close();
      tx.onabort = () => reject(tx.error);
      // IndexedDB 的同步写入异常也必须中止整笔，不能只留下没有索引的大图。
      try {
        const request = run(tx);
        tx.oncomplete = () => resolve(request.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
  });
}

/** 分页读取当前账号最近的记录，按时间与唯一键稳定翻页。 */
export async function entries(owner: string, favorites: boolean, after?: Entry): Promise<Entry[]> {
  const rows: Entry[] = [];
  await access(false, tx => {
    const prefix = favorites ? [owner, 1] : [owner];
    const range = IDBKeyRange.bound(prefix, after ? [...prefix, after.created, after.id] : [...prefix, []], false, true);
    const req = tx.objectStore("entries").index(favorites ? "saved" : "recent").openCursor(range, "prev");
    req.onsuccess = () => {
      if (!req.result) return;
      rows.push(req.result.value);
      if (rows.length < 40) req.result.continue();
    };
    return req;
  });
  return rows;
}

/** 当天原作按账号、玩法和日期精确检索，今日命运与照片每日穿越各自复看。 */
export function dailyEntry(owner: string, mode: "daily" | "fortune", day: string): Promise<Entry | undefined> {
  return access(false, tx => tx.objectStore("entries").index("daily").get([owner, mode, day, ""]));
}

/** 用户点开后才读取大图，失效记录不能当作可用照片。 */
export async function readWork(entry: Entry): Promise<Work> {
  const saved = await access<Blob | string>(false, tx => tx.objectStore("photos").get([entry.owner, entry.id]));
  if (!saved) throw new Error("作品已移除，请刷新图鉴。");
  // 旧图鉴存 data URL；新图只在详情页按需还原，不做全库迁移或有损转码。
  const image = typeof saved === "string" ? saved : await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(saved);
  });
  return { ...entry, image };
}

/** 只保存生成结果，不保存上传的原照。 */
export async function save(work: Work) {
  const { image, ...meta } = work;
  const file = await (await fetch(image)).blob();
  const thumb = await compress(file, 300);
  await access(true, tx => {
    tx.objectStore("photos").put(file, [work.owner, work.id]);
    // 续写选项可能来自响应式作品，和身份一样要去掉 Vue 代理才能被浏览器克隆。
    return tx.objectStore("entries").put({
      ...meta, card: toRaw(meta.card), ...(meta.choices ? { choices: toRaw(meta.choices) } : {}),
      starred: Number(meta.favorite), thumb,
    });
  });
}

/** 收藏只改索引，不重复编码成片，也不复活另一窗口已移除的记录。 */
export async function markFavorite(work: Work) {
  await access(true, tx => {
    const store = tx.objectStore("entries");
    const request = store.get([work.owner, work.id]);
    request.onsuccess = () => {
      if (!request.result) return tx.abort();
      store.put({ ...request.result, favorite: work.favorite, starred: Number(work.favorite) });
    };
    return request;
  });
}

/** 只更新当前账号的本机评价，不重写图片、覆盖其他窗口的收藏或复活已删作品。 */
export async function ratePortrait(work: Work, feedback: PortraitFeedback) {
  await access(true, tx => {
    const store = tx.objectStore("entries");
    const request = store.get([work.owner, work.id]);
    request.onsuccess = () => {
      if (!request.result) return tx.abort();
      store.put({ ...request.result, feedback });
    };
    return request;
  });
}

/** 本机删除不会影响已经分享的动态。 */
export async function remove(work: Work) {
  await access(true, tx => {
    const key = [work.owner, work.id];
    tx.objectStore("photos").delete(key);
    return tx.objectStore("entries").delete(key);
  });
}

export type Persona = { id: string; name: string; image: string };

/** 按账号和玩法分批读取专属形象，多取一条判断是否还有下一页。 */
export function personas(owner: string, mode: string, after = ""): Promise<Persona[]> {
  const range = IDBKeyRange.bound([owner, mode, after], [owner, mode, []], true);
  return access(false, tx => tx.objectStore("photos").getAll(range, 7));
}

/** 形象使用三段键，独立于原作品的两段键；移除形象不会删除作品，反之亦然。 */
export async function writePersona(owner: string, mode: string, id: string, item: Persona | null) {
  const key = [owner, mode, id];
  if (item) await access(true, tx => tx.objectStore("photos").put(item, key));
  else await access(true, tx => tx.objectStore("photos").delete(key));
}

export class UnsupportedHeic extends Error {}

/** 返回去除元数据的 JPEG；按 side 限制长边，按 limitKiB 控制体积，缩放前回传原始尺寸。 */
export async function compress(photo: Blob, side = 1600, onSize?: (width: number, height: number) => void, limitKiB = 256): Promise<string> {
  const heic = ["image/heic", "image/heif"].includes(photo.type)
    || (photo instanceof File && !photo.type && /\.hei[cf]$/i.test(photo.name));
  if (photo.size > 25 * 1024 * 1024) throw new Error("照片超过 25 MiB，请压缩后重新选择。");
  if (!heic && !["image/jpeg", "image/png", "image/webp"].includes(photo.type)) {
    throw new Error("请选择 JPG、PNG、WebP 或本机支持的 HEIC 照片。");
  }
  // 走浏览器图片解码，兼容支持 HEIF 的相册；不把未解码原件发给服务器。
  const bitmap = new Image();
  const url = URL.createObjectURL(photo);
  bitmap.src = url;
  try {
    await bitmap.decode().catch(() => {
      if (heic) throw new UnsupportedHeic("此浏览器无法读取这张 HEIC 照片，请先转为 JPG。");
      throw new Error("照片无法读取，请检查文件后重试。");
    });
    onSize?.(bitmap.naturalWidth, bitmap.naturalHeight);
    if (bitmap.naturalWidth * bitmap.naturalHeight > 50_000_000) throw new Error("照片超过 5000 万像素，请降低分辨率后重试。");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("浏览器无法处理这张照片。");
    for (const max of [side, side * 0.65, side * 0.4]) {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.72, 0.56]) {
        const result = canvas.toDataURL("image/jpeg", quality);
        // Base64 末组可能有填充，按实际 JPEG 字节数对齐服务端对应上限。
        const prefix = "data:image/jpeg;base64,";
        if (!result.startsWith(prefix)) throw new Error("浏览器无法生成 JPEG，请更换浏览器后重试。");
        const padding = result.endsWith("==") ? 2 : result.endsWith("=") ? 1 : 0;
        if ((result.length - prefix.length) / 4 * 3 - padding <= limitKiB * 1024) return result;
      }
    }
    throw new Error("自动压缩后仍超过 " + limitKiB + " KiB，请裁剪或缩小照片后重试。");
  } finally {
    URL.revokeObjectURL(url);
  }
}
