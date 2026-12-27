<script setup lang="ts">
import FeedbackEntry from "@/features/feedback/FeedbackEntry.vue";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from "vue";
import { useRoute } from "vue-router";
import { useCurrentUser } from "@/features/auth/queries";
import type { mountWishScene } from "./scene";
import type {
  BranchPoint, SharedWishItem, SharedWishTree, WishAccess,
  WishKind as Kind, WishOrnament as Ornament,
} from "@/features/wish-tree/shared-api";
import { playWishMusic } from "./music";
import {
  addSharedWishItem, createWishAccess, fetchSharedWishTree, lightSharedWishItem,
  removeSharedWishItem, setWishTreeAccepting, shareIdFromHash,
} from "./shared-api";
import { useSharedWishPhotos } from "./shared-photos";
import WishTreeSharePanel from "./WishTreeSharePanel.vue";
import { ApiError } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";

type Hanging = {
  id: string; kind: Kind; date: string; place: BranchPoint; text?: string; opens?: string;
  photo?: string; ornament?: Ornament; blessed?: boolean;
  sealed?: boolean; hasPhoto?: boolean; targetId?: string; sentLight?: boolean; canRemove?: boolean;
};
const ornaments = [
  { key: "star", icon: "✦", title: "星星" },
  { key: "bell", icon: "♧", title: "铃铛" },
  { key: "ball", icon: "●", title: "彩球" },
] as const;
const choices = [
  { key: "star", icon: "✦", title: "装饰" }, { key: "card", icon: "▤", title: "祝福卡" },
  { key: "letter", icon: "✉", title: "写信" }, { key: "photo", icon: "▧", title: "照片" },
] as const;
const hosts = ref<HTMLElement>();
const dialog = ref<HTMLDialogElement>();
const shareDialog = ref<HTMLDialogElement>();
const listDialog = ref<HTMLDialogElement>();
const sharePanelOpen = ref(false);
const localHanging = ref<Hanging[]>([]);
const selectedId = ref<string>();
const kind = ref<Kind>();
const writing = ref(false);
const placing = ref(false);
const content = ref("");
const opens = ref("");
const draftPhoto = ref<string>();
const draftPhotoFile = shallowRef<File>();
const draftTarget = shallowRef<Hanging>();
const draftRequestId = ref<string>();
const ornament = ref<Ornament>("star");
const error = ref("");
const audioError = ref("");
const sceneError = ref(false);
const music = ref(false);
const musicPending = ref(false);
const status = ref("");
const actionError = ref("");
const busy = ref(false);
const confirmingRemove = ref(false);
const touring = ref(false);
const hoveringHanging = ref(false);
const scene = shallowRef<ReturnType<typeof mountWishScene>>();
const photoUrls: string[] = [];
let stopMusic: (() => void) | undefined;
let destroyed = false;
const pointers = new Set<number>();
let pointerStart: { id: number; x: number; y: number } | undefined;
let serial = 0;
const positions: BranchPoint[] = [[-2.1, 2.1, 3.15], [2.5, -0.6, 3.8], [-2.9, -3.8, 4.45],
  [1.2, 4.2, 2.6], [3.6, -4.5, 3.85], [-1.3, 5.4, 1.8]];
const LOCAL_CAPACITY = 24;
const SHARED_CAPACITY = 120;
const SHARED_PHOTO_CAPACITY = 12;

const route = useRoute();
const shareMode = computed(() => route.name === "wish-tree-shared");
const shareId = computed(() => shareMode.value ? shareIdFromHash(route.hash) : null);
const access = shallowRef<WishAccess | null>(null);
const currentUser = useCurrentUser();
const queryClient = useQueryClient();
const shareKey = computed(() => queryKeys.wishTreeShared(
  access.value?.shareId ?? "", currentUser.data.value?.id ?? "",
));
const shared = useQuery({
  queryKey: shareKey,
  queryFn: ({ signal }) => {
    if (!access.value) throw new Error("Missing wish tree access");
    return fetchSharedWishTree(access.value, signal);
  },
  enabled: () => Boolean(access.value),
  retry: false,
  refetchInterval: query => query.state.status === "error" ? false : 8000,
  refetchIntervalInBackground: false,
  gcTime: 0,
});
const sharedTree = shared.data;
const sharedPhotos = useSharedWishPhotos(access, sharedTree);
const hanging = computed<Hanging[]>(() => shareMode.value ? (sharedTree.value?.items ?? []).map((item) => ({
  id: item.id, kind: item.kind, date: item.created_on, place: item.place, text: item.text,
  opens: item.opens_on, ornament: item.ornament, photo: sharedPhotos.urls.value.get(item.id),
  sealed: item.sealed, hasPhoto: item.has_photo, targetId: item.target_id,
  blessed: item.received_light, sentLight: item.sent_light, canRemove: item.can_remove,
})) : localHanging.value);
const selected = computed(() => hanging.value.find((item) => item.id === selectedId.value));
const attachedNotes = computed(() => selected.value
  ? hanging.value.filter((item) => item.targetId === selected.value?.id) : []);
const capacity = computed(() => shareMode.value ? SHARED_CAPACITY : LOCAL_CAPACITY);
const canWrite = computed(() => !shareMode.value || sharedTree.value?.accepting === true);
const photoLimit = computed(() => shareMode.value
  && hanging.value.filter((item) => item.kind === "photo").length >= SHARED_PHOTO_CAPACITY);

watch(shareId, (value) => {
  // 切换树时不复用旧树的草稿、照片或挂件权限。
  scene.value?.syncHangings([]);
  access.value = value ? createWishAccess(value, () => localStorage) : null;
  cancelPlacement();
  selectedId.value = undefined;
  status.value = "";
  actionError.value = "";
  dialog.value?.close();
  shareDialog.value?.close();
  listDialog.value?.close();
}, { immediate: true });

function beijingDate() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

// 沿用日期字符串比较北京时间的自然日；本地样片不作为真实封存或授权边界。
function isSealed(item: Hanging) { return item.sealed ?? Boolean(item.opens && item.opens > beijingDate()); }
function stamp(value: string) { return value.replaceAll("-", "."); }
function ornamentIcon(value?: Ornament) { return ornaments.find((item) => item.key === value)?.icon ?? "✦"; }
function itemTitle(item: Hanging) {
  return ornaments.find((choice) => choice.key === item.ornament)?.title
    ?? (item.kind === "letter" ? "信" : choices.find((choice) => choice.key === item.kind)?.title);
}
function discardPhoto() {
  if (draftPhoto.value) URL.revokeObjectURL(draftPhoto.value);
  draftPhoto.value = undefined;
  draftPhotoFile.value = undefined;
}
// 只给场景照片、类型、公开日期与未封存摘要；封存信件不向 3D 层传正文。
watchEffect(() => scene.value?.syncHangings(hanging.value.map((item) => {
  const sealed = isSealed(item);
  return {
    id: item.id,
    kind: item.kind,
    place: item.place,
    ornament: item.ornament,
    photo: item.photo,
    preview: !sealed && item.text ? item.text.slice(0, 32) : undefined,
    sealedDate: item.opens && sealed ? stamp(item.opens) : undefined,
    blessed: item.blessed,
  };
})));

onMounted(async () => {
  if (!hosts.value) return;
  try {
    // 表单与邀请入口先显示；等待场景代码期间已离开页面则不创建 WebGL 上下文。
    const { mountWishScene } = await import("./scene");
    if (!destroyed && hosts.value) scene.value = mountWishScene(hosts.value, (active) => { touring.value = active; });
  }
  catch { sceneError.value = true; }
});
onBeforeUnmount(() => {
  destroyed = true;
  scene.value?.dispose();
  stopMusic?.();
  discardPhoto();
  photoUrls.forEach((url) => URL.revokeObjectURL(url));
});

async function toggleMusic() {
  audioError.value = "";
  if (stopMusic) {
    stopMusic();
    stopMusic = undefined;
    music.value = false;
    return;
  }
  musicPending.value = true;
  try {
    const stop = await playWishMusic();
    if (destroyed) stop();
    else { stopMusic = stop; music.value = true; }
  } catch { audioError.value = "音乐无法播放，可以重试。"; }
  finally { musicPending.value = false; }
}

async function showSheet() {
  await nextTick();
  if (!dialog.value?.open) dialog.value?.showModal();
}
async function openSharePanel() {
  sharePanelOpen.value = true;
  await nextTick();
  shareDialog.value?.showModal();
}

function begin(choice: Kind, target?: Hanging) {
  if (busy.value || !canWrite.value || hanging.value.length >= capacity.value) return;
  if (touring.value) scene.value?.tour();
  kind.value = choice;
  selectedId.value = undefined;
  draftTarget.value = target;
  draftRequestId.value = access.value ? crypto.randomUUID() : undefined;
  content.value = "";
  opens.value = "";
  discardPhoto();
  error.value = "";
  placing.value = false;
  writing.value = true;
  status.value = "";
  void showSheet();
}
function placement() {
  if (kind.value === "letter" && (!opens.value || opens.value <= beijingDate())) {
    error.value = "请选择今天之后的日期。";
    return;
  }
  if (kind.value === "photo" && !draftPhoto.value) { error.value = "请先选择照片。"; return; }
  if ((kind.value === "letter" || kind.value === "card") && !content.value.trim()) {
    error.value = "请先写下内容。";
    return;
  }
  writing.value = false;
  placing.value = true;
  dialog.value?.close();
  if (draftTarget.value) void hang(defaultPlace());
}

/** 夹在原挂件旁的卡片有一致的位置，失败时可原位重试。 */
function defaultPlace(): BranchPoint {
  if (!draftTarget.value) return positions[hanging.value.length % positions.length];
  const [x, y, z] = draftTarget.value.place;
  return [Math.min(12, Math.max(-12, x + (x > 0 ? 0.65 : -0.65))), Math.max(-10, y - 0.1), z];
}
function readPhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  discardPhoto();
  error.value = "";
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 ** 2) {
    error.value = "请选择不超过 5 MB 的 JPG、PNG 或 WebP。";
    return;
  }
  draftPhoto.value = URL.createObjectURL(file);
  draftPhotoFile.value = file;
}
function cancelPlacement() {
  placing.value = false;
  kind.value = undefined;
  draftTarget.value = undefined;
  draftRequestId.value = undefined;
  discardPhoto();
}
function onSheetClosed() {
  if (writing.value) cancelPlacement();
  writing.value = false;
  selectedId.value = undefined;
}
function displayError(cause: unknown) {
  return cause instanceof ApiError && cause.code.startsWith("wish_")
    ? cause.message : "暂时无法完成，请稍后重试。";
}

/** 只接受服务端确认的挂件；失败保留草稿，相同编号重试不会多挂一件。 */
async function hang(place: BranchPoint) {
  const type = kind.value;
  if (!type || !placing.value || !canWrite.value || busy.value || hanging.value.length >= capacity.value) return;
  const source = access.value;
  let litId: string;
  if (source && draftRequestId.value) {
    const key = shareKey.value;
    busy.value = true;
    actionError.value = "";
    try {
      const item = await addSharedWishItem(source, {
        request_id: draftRequestId.value, kind: type, place,
        ornament: type === "star" ? ornament.value : undefined,
        text: content.value.trim() || undefined, opens_on: opens.value || undefined,
        target_id: draftTarget.value?.id,
      }, draftPhotoFile.value);
      if (access.value !== source) return;
      updateSharedItem(key, item);
      litId = item.id;
      discardPhoto();
      void shared.refetch();
    } catch (cause) {
      if (access.value === source) actionError.value = displayError(cause);
      return;
    } finally { busy.value = false; }
  } else if (!shareMode.value) {
    const url = draftPhoto.value;
    if (url) photoUrls.push(url);
    litId = String(++serial);
    localHanging.value.push({
      id: litId, kind: type, date: beijingDate(), place,
      text: content.value.trim() || undefined, opens: opens.value || undefined, photo: url,
      ornament: type === "star" ? ornament.value : undefined, targetId: draftTarget.value?.id,
    });
  } else return;
  placing.value = false;
  kind.value = undefined;
  draftPhoto.value = undefined;
  draftPhotoFile.value = undefined;
  draftTarget.value = undefined;
  draftRequestId.value = undefined;
  status.value = source?.persistent === false ? "已挂好。关闭此页后，只有树主能摘下。" : "已挂好";
  await nextTick();
  if (!destroyed && access.value === source) scene.value?.pulse(litId);
}

// 拖动视角或多指缩放后不触发挂上/打开；点击才交给枝头和近处挂件拾取。
function pointDown(event: PointerEvent) {
  pointers.add(event.pointerId);
  pointerStart = pointers.size === 1 && event.isPrimary && event.button === 0
    ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
}
function pointMove(event: PointerEvent) {
  if (pointerStart?.id === event.pointerId &&
    Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 7) pointerStart = undefined;
  hoveringHanging.value = event.pointerType === "mouse" && !pointers.size && !placing.value
    && Boolean(scene.value?.pickHanging(event));
}
function pointCancel(event: PointerEvent) {
  pointers.delete(event.pointerId);
  if (pointerStart?.id === event.pointerId) pointerStart = undefined;
}
function pointUp(event: PointerEvent) {
  const start = pointerStart;
  pointCancel(event);
  if (!start || start.id !== event.pointerId ||
    Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return;
  if (placing.value) {
    const place = scene.value?.pickBranch(event);
    if (place) void hang(place);
    return;
  }
  const id = scene.value?.pickHanging(event);
  const item = id ? hanging.value.find((entry) => entry.id === id) : undefined;
  if (item) void openItem(item);
}
async function openItem(item: Hanging) {
  if (busy.value) return;
  listDialog.value?.close();
  writing.value = false;
  confirmingRemove.value = false;
  selectedId.value = item.id;
  actionError.value = "";
  void showSheet();
  // 跨过零点后点信封即重新取服务器投影，浏览器不自行解封。
  if (shareMode.value && item.sealed) await shared.refetch({ cancelRefetch: false });
}
function updateSharedItem(key: readonly string[], item: SharedWishItem) {
  queryClient.setQueryData<SharedWishTree>(key, (old) => {
    if (!old) return undefined;
    const known = old.items.some((entry) => entry.id === item.id);
    return { ...old, items: known
      ? old.items.map((entry) => entry.id === item.id ? item : entry) : [...old.items, item] };
  });
}

async function bless() {
  const item = selected.value;
  if (!item || busy.value || !canWrite.value || (shareMode.value ? item.sentLight : item.blessed)) return;
  const source = access.value;
  if (source) {
    const key = shareKey.value;
    busy.value = true;
    actionError.value = "";
    try {
      const result = await lightSharedWishItem(source, item.id);
      if (access.value !== source) return;
      updateSharedItem(key, result);
      void shared.refetch();
    } catch (cause) {
      if (access.value === source) actionError.value = displayError(cause);
      return;
    } finally { busy.value = false; }
  } else item.blessed = true;
  scene.value?.pulse(item.id);
  dialog.value?.close();
  status.value = "已送出一束光";
}

async function removeItem() {
  const item = selected.value;
  const source = access.value;
  if (!item?.canRemove || !source || busy.value) return;
  const key = shareKey.value;
  busy.value = true;
  actionError.value = "";
  try {
    await removeSharedWishItem(source, item.id);
    if (source !== access.value) return;
    queryClient.setQueryData(key, (tree: typeof sharedTree.value) => tree
      ? { ...tree, items: tree.items.filter((entry) => entry.id !== item.id) } : undefined);
    dialog.value?.close();
    status.value = "已摘下";
    void shared.refetch();
  } catch (cause) {
    if (access.value === source) actionError.value = displayError(cause);
  } finally { busy.value = false; }
}

async function toggleReceiving() {
  const tree = sharedTree.value;
  const source = access.value;
  if (!tree?.can_manage || !source || busy.value) return;
  busy.value = true;
  actionError.value = "";
  try {
    const result = await setWishTreeAccepting(source, !tree.accepting);
    if (source === access.value) queryClient.setQueryData(shareKey.value, result);
  } catch (cause) {
    if (access.value === source) actionError.value = displayError(cause);
  } finally { busy.value = false; }
}
</script>

<template>
  <main class="wish-tree" :class="{ 'is-placing': placing }">
    <div ref="hosts" class="wish-tree__scene" :class="{ 'is-over-hanging': hoveringHanging }"
      @pointerdown="pointDown" @pointermove="pointMove" @pointerup="pointUp" @pointercancel="pointCancel"
      @pointerleave="hoveringHanging = false">
      <div v-if="sceneError" class="wish-tree__fallback" aria-hidden="true">✦</div>
    </div>
    <header class="wish-tree__header">
      <div class="wish-tree__brand">
        <p class="wish-tree__edition">{{ shareMode ? "许愿星" : "本地预览" }}</p>
        <h1>{{ sharedTree?.title || "许愿星" }}</h1>
      </div>
      <div class="wish-tree__controls">
        <FeedbackEntry page="wish" />
        <button v-if="!sceneError" class="wish-tree__tour" type="button" :aria-pressed="touring" @click="scene?.tour()">
          <svg class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 2.5v13M4.2 6.4C2.7 7.2 2 8.2 2 9.3c0 2.1 3.1 3.7 7 3.7s7-1.6 7-3.7c0-1.1-.7-2.1-2.2-2.9" />
            <path d="m12.8 11.4 1.8 1.3-2.1.9" />
          </svg>
          <span>{{ touring ? "结束绕树" : "绕树" }}</span>
        </button>
        <button class="wish-tree__music" type="button" :aria-pressed="music" :disabled="musicPending" @click="toggleMusic">
          <svg class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M7 13.2V4.6l7-1.6v8.8" />
            <circle cx="5.2" cy="13.4" r="1.9" />
            <circle cx="12.2" cy="12" r="1.9" />
          </svg>
          <span>{{ music ? "停止音乐" : "播放音乐" }}</span>
        </button>
        <a v-if="!shareMode" href="/christmas-tree/" class="wish-tree__share-btn">礼盒圣诞树 ↗</a>
        <button v-if="!shareMode || sharedTree" class="wish-tree__share-btn" type="button" @click="openSharePanel">
          <svg class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 2.4 4.2 8.6h3L4.8 13h8.4L10.8 8.6h3L9 2.4ZM9 13v2.6" />
          </svg>
          <span>{{ shareMode ? "分享这棵树" : "邀请朋友共建" }}</span>
        </button>
      </div>
    </header>
    <p v-if="sceneError || audioError" class="wish-tree__notice" role="status">
      {{ audioError || "当前设备无法显示 3D，仍可用下方按钮挂上和查看。" }}
    </p>
    <footer class="wish-tree__dock">
      <div v-if="(shareMode && sharedTree) || hanging.length" class="wish-tree__shared-controls">
        <button v-if="shareMode && sharedTree" type="button"
          :disabled="shared.isFetching.value" @click="shared.refetch()">刷新</button>
        <button v-if="hanging.length" type="button" @click="listDialog?.showModal()">看挂件</button>
        <button v-if="sharedTree?.can_manage" type="button" :disabled="busy" @click="toggleReceiving">
          {{ sharedTree.accepting ? "暂停接收" : "恢复接收" }}
        </button>
      </div>
      <p v-if="shareMode && !shareId" class="wish-tree__status" role="status">分享链接不完整。</p>
      <p v-else-if="shareMode && shared.isPending.value" class="wish-tree__status" role="status">正在打开这棵树…</p>
      <div v-else-if="shareMode && shared.isError.value && !sharedTree" class="wish-tree__placing">
        <span role="alert">{{ displayError(shared.error.value) }}</span>
        <button type="button" @click="shared.refetch()">重试</button>
      </div>
      <p v-else-if="shareMode && !canWrite" class="wish-tree__status" role="status">这棵树暂时不接收新挂件。</p>
      <p v-if="actionError && !selected" class="wish-tree__status" role="alert">{{ actionError }}</p>
      <div v-if="placing" class="wish-tree__placing">
        <span v-if="!sceneError" class="wish-tree__placing-hint">选个枝头</span>
        <button class="wish-tree__hang-btn" type="button" :disabled="busy || !canWrite"
          @click="hang(defaultPlace())">
          {{ busy ? "正在挂…" : "挂上" }}
        </button>
        <button class="wish-tree__cancel-btn" type="button" :disabled="busy" @click="cancelPlacement">取消</button>
      </div>
      <p v-else class="wish-tree__status" aria-live="polite">{{ status }}</p>
      <div class="wish-tree__choices">
        <button v-for="choice in choices" :key="choice.key" type="button"
          :class="{ 'is-active': placing && kind === choice.key }"
          :disabled="busy || !canWrite || hanging.length >= capacity || (choice.key === 'photo' && photoLimit)"
          @click="begin(choice.key)">
          <svg v-if="choice.key === 'star'" class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 2.2 10.9 7l4.9 2-4.9 2L9 15.8 7.1 11 2.2 9l4.9-2Z" />
          </svg>
          <svg v-else-if="choice.key === 'card'" class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <rect x="3.5" y="2.5" width="11" height="13" rx="1.8" />
            <path d="M6.5 6.8h5M6.5 9.8h5M6.5 12.6h3.2" />
          </svg>
          <svg v-else-if="choice.key === 'letter'" class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <rect x="2.5" y="4" width="13" height="10" rx="1.6" />
            <path d="m3.2 4.8 5.8 4.6 5.8-4.6" />
          </svg>
          <svg v-else class="wish-tree__icon" viewBox="0 0 18 18" aria-hidden="true">
            <rect x="3" y="2.5" width="12" height="13" rx="1.6" />
            <path d="M5.2 11.5h7.6M5.8 9.6l2-2.2 1.8 1.7 1.4-1.3 1.5 1.8" />
            <circle cx="7" cy="6" r=".9" />
          </svg>
          <span>{{ choice.title }}</span>
        </button>
      </div>
      <p v-if="hanging.length >= capacity" class="wish-tree__limit">
        {{ shareMode ? "这棵树已经挂满了。" : "本地样片最多挂 24 件。" }}
      </p>
      <p v-else-if="photoLimit" class="wish-tree__limit">这棵树已挂满 12 张照片。</p>
    </footer>

    <dialog ref="dialog" class="wish-tree__paper" aria-label="挂件卡片"
      :data-compact="!writing && selected && (isSealed(selected) || (!selected.text && !selected.photo)) ? 'true' : undefined"
      @close="onSheetClosed" @click="(e) => { if (e.target === dialog && !busy) dialog?.close(); }">
      <button class="wish-tree__close" type="button" aria-label="关闭" @click="dialog?.close()">×</button>
      <template v-if="writing">
        <div class="wish-tree__sheet-head">
          <h2>{{ choices.find(choice => choice.key === kind)?.title }}</h2>
          <div v-if="kind === 'letter' || kind === 'card'" class="wish-tree__date">{{ stamp(beijingDate()) }}</div>
        </div>
        <div v-if="kind === 'star'" class="wish-tree__ornament-picker">
          <button v-for="item in ornaments" :key="item.key" type="button" :data-ornament="item.key"
            :aria-pressed="ornament === item.key" @click="ornament = item.key">
            <span class="wish-tree__ornament-medallion" aria-hidden="true">
              <span class="wish-tree__ornament" :data-ornament="item.key">{{ item.icon }}</span>
            </span>
            <span class="wish-tree__ornament-label">{{ item.title }}</span>
          </button>
        </div>
        <textarea v-if="kind === 'letter' || kind === 'card'" v-model="content" class="wish-tree__textarea" aria-label="正文" rows="5" maxlength="200" />
        <label v-if="kind === 'letter'" class="wish-tree__field">
          <span class="wish-tree__field-label">拆信日</span>
          <input v-model="opens" type="date" :min="beijingDate()" />
        </label>
        <label v-if="kind === 'photo'" class="wish-tree__field wish-tree__field--file">
          <span class="wish-tree__field-label">选择照片</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" @change="readPhoto" />
        </label>
        <figure v-if="kind === 'photo' && draftPhoto" class="wish-tree__photo">
          <img :src="draftPhoto" alt="照片预览" @error="discardPhoto(); error = '无法打开这张照片。'" />
        </figure>
        <p v-if="shareMode && kind === 'photo' && draftPhoto" class="wish-tree__privacy">
          挂上后，拿到链接的人都能看这张照片。
        </p>
        <p v-if="error" class="wish-tree__error" role="alert">{{ error }}</p>
        <button class="wish-tree__action" type="button" @click="placement">选位置</button>
      </template>
      <template v-else-if="selected">
        <div v-if="isSealed(selected)" class="wish-tree__seal wish-tree__seal--envelope">
          <span class="wish-tree__envelope-art" aria-hidden="true">
            <span class="wish-tree__wax">✦</span>
          </span>
          <time :datetime="selected.opens">{{ stamp(selected.opens ?? selected.date) }}</time>
        </div>
        <template v-else>
          <time v-if="selected.kind === 'card' || selected.kind === 'letter'" class="wish-tree__date wish-tree__date--view"
            :datetime="selected.date">{{ stamp(selected.date) }}</time>
          <figure v-if="selected.photo" class="wish-tree__photo">
            <img :src="selected.photo" alt="挂在树上的照片" />
            <figcaption><time :datetime="selected.date">{{ stamp(selected.date) }}</time></figcaption>
          </figure>
          <div v-else-if="selected.hasPhoto" class="wish-tree__seal">
            <time :datetime="selected.date">{{ stamp(selected.date) }}</time>
            <button v-if="sharedPhotos.failed.value.has(selected.id)" type="button"
              :disabled="sharedPhotos.active.value.has(selected.id)" @click="sharedPhotos.retry(selected.id)">重试照片</button>
            <span v-else role="status" class="wish-tree__privacy">正在打开照片…</span>
          </div>
          <p v-else-if="selected.text" class="wish-tree__letter">{{ selected.text }}</p>
          <div v-else class="wish-tree__seal wish-tree__seal--ornament">
            <span class="wish-tree__ornament-medallion wish-tree__ornament-medallion--lg" aria-hidden="true">
              <span :data-ornament="selected.ornament ?? 'star'" class="wish-tree__ornament">{{ ornamentIcon(selected.ornament) }}</span>
            </span>
            <time :datetime="selected.date">{{ stamp(selected.date) }}</time>
          </div>
        </template>
        <div v-if="attachedNotes.length" class="wish-tree__attached" aria-label="夹在旁边的祝福">
          <button v-for="note in attachedNotes" :key="note.id" type="button" @click="openItem(note)">
            {{ itemTitle(note) }} <time :datetime="note.date">{{ stamp(note.date) }}</time>
          </button>
        </div>
        <p v-if="actionError" class="wish-tree__error" role="alert">{{ actionError }}</p>
        <div class="wish-tree__sheet-actions">
          <button type="button"
            :disabled="busy || !canWrite || (shareMode ? selected.sentLight : selected.blessed)" @click="bless">
            {{ (shareMode ? selected.sentLight : selected.blessed) ? "已送出一束光" : "送一束光" }}
          </button>
          <button v-if="selected.kind !== 'card' && canWrite && hanging.length < capacity" type="button"
            :disabled="busy" @click="begin('card', selected)">夹张卡</button>
          <button v-if="selected.canRemove && !confirmingRemove" type="button"
            :disabled="busy" @click="confirmingRemove = true">摘下</button>
          <template v-else-if="selected.canRemove">
            <button class="is-danger" type="button" :disabled="busy" @click="removeItem">确认摘下</button>
            <button type="button" :disabled="busy" @click="confirmingRemove = false">取消</button>
          </template>
        </div>
      </template>
    </dialog>

    <dialog ref="shareDialog" class="wish-tree__paper" aria-label="分享与我的树"
      @close="sharePanelOpen = false" @click="(e) => { if (e.target === shareDialog) shareDialog?.close(); }">
      <button class="wish-tree__close" type="button" aria-label="关闭" @click="shareDialog?.close()">×</button>
      <WishTreeSharePanel v-if="sharePanelOpen" :local-items="localHanging" :share-id="shareId ?? undefined"
        :tree-title="sharedTree?.title" :accepting="sharedTree?.accepting" />
    </dialog>

    <dialog ref="listDialog" class="wish-tree__paper" aria-label="树上挂件"
      @click="(e) => { if (e.target === listDialog) listDialog?.close(); }">
      <button class="wish-tree__close" type="button" aria-label="关闭" @click="listDialog?.close()">×</button>
      <h2>树上挂件</h2>
      <ul class="wish-tree__hanging-list">
        <li v-for="item in hanging" :key="item.id">
          <button type="button" @click="openItem(item)">
            {{ itemTitle(item) }} <time :datetime="item.opens ?? item.date">{{ stamp(item.opens ?? item.date) }}</time>
          </button>
        </li>
      </ul>
    </dialog>
  </main>
</template>

<style src="./WishTreePage.scss" lang="scss"></style>
<style src="./WishTreeOrnaments.scss" lang="scss"></style>
<style src="./WishTreePaper.scss" lang="scss"></style>
<style src="./WishTreeSharing.scss" lang="scss"></style>
