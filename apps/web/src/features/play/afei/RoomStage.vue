<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, nextTick, watch } from "vue";
import { FontAwesomeIcon as Icon } from "@fortawesome/vue-fontawesome";
import { faExpand, faMinus, faPlus } from "@fortawesome/free-solid-svg-icons";
import type { Action } from "./life";
import type { PropKey } from "./useAfeiWorld";
import type { RoomProps, RoomView, Thing } from "./room3d/scene";
import night from "./night.webp";
import day from "./day.webp";

const props = defineProps<RoomProps>();
const emit = defineEmits<{
  act: [action: Action | "diary"];
  inspect: [key: PropKey];
  dismissHints: [];
}>();
const canvas = ref<HTMLCanvasElement>();
const loading = ref(true);
const failed = ref(false);
const hover = ref<Thing>();
const drawer = ref(false);
const labels = new Map<Thing, HTMLElement>();
let scene: RoomView | undefined;
let quiet = 0;
const view = ref<HTMLDivElement>();
const room = ref<HTMLDivElement>();
// 交互区以原画百分比定位，手机平移时和家具一起移动。
const furniture = [
  ["床", "nap", 1, 48, 30, 23], ["冰箱", "meal", 90, 47, 10, 33],
  ["窗台的小橘", "cat", 26, 29, 11, 14], ["书架", "read", 91, 16, 9, 15],
  ["电脑", "work", 74, 38, 10, 15], ["纸箱", "box", 3, 72, 16, 10],
  ["风扇", "fan", 82, 9, 9, 15], ["盆栽", "plant", 0, 11, 9, 32],
  ["台灯", "lamp", 81, 26, 9, 11], ["椅子", "play", 68, 54, 14, 22],
  ["地毯", "sport", 31, 74, 38, 13], ["日历", "diary", 16, 20, 8, 19],
] as const;
const spots = [...furniture, ["摸摸阿废", "touch"], ["床头灯", "bedlight"], ["抽屉", "drawer"]] as const;

/** 共享原有家具名称与动作，未初遇时窗台不提前透露小橘。 */
function label(name: string, id: Thing) {
  return id === "cat" && props.hideCat ? "窗台" : name;
}

/** 注册交互按钮，跟随场景内的模型投影。 */
function bind(id: Thing, el: unknown) {
  if (el instanceof HTMLElement) labels.set(id, el);
  else labels.delete(id);
}

/** 抽屉被发现时的短对白不写入任何存档。 */
function secret() {
  emit("dismissHints");
  drawer.value = true;
  clearTimeout(quiet);
  quiet = window.setTimeout(() => { drawer.value = false; }, 2700);
}
// 仅兼容模式使用原画脚底位置。
const feet = [278,279,279,260,287,290,290,286,281,267,279,273,279,278,274,280];
const sprite = computed(() => ({
  backgroundPosition: `${props.pose % 4 * 100 / 3}% ${Math.floor(props.pose / 4) * 100 / 3}%`,
  top: (280 - feet[props.pose]) / 3.135 + "%",
}));

const propSpots: Record<PropKey, { left: number; top: number; labels: Record<string, string> }> = {
  desk: { left: 77, top: 53, labels: { wobbly: "晃动的书桌", shimmed: "垫稳的书桌" } },
  bookshelf: { left: 93, top: 23, labels: { few: "添了新书", stacked: "堆满的书架" } },
  badge: { left: 60, top: 27, labels: { hanging: "墙上工牌", stored: "收起的工牌" } },
  cat_box: { left: 11, top: 76, labels: { box: "铺好的纸箱", cozy: "小橘的小窝", blanket: "铺了毛毯的猫窝" } },
  pot: { left: 86, top: 75, labels: { active: "面摊汤锅", dusty: "落灰的汤锅" } },
  rent_notice: { left: 45, top: 30, labels: { posted: "欠租催缴条" } },
  chair: { left: 74, top: 64, labels: { secondhand: "二手椅子" } },
  parcel: { left: 44, top: 73, labels: { doorstep: "门口纸箱" } },
  plant: { left: 22, top: 38, labels: { window: "窗边的绿萝", wilted: "蔫了的绿萝" } },
};
const activeProps = computed(() => {
  const map = props.roomProps;
  if (!map) return [];
  const items: { key: PropKey; text: string; state: string; left: number; top: number }[] = [];
  for (const key of Object.keys(propSpots) as PropKey[]) {
    const entry = map[key];
    if (!entry) continue;
    const spot = propSpots[key];
    const text = spot.labels[entry.state];
    if (!text) continue;
    items.push({ key, text, state: entry.state, left: spot.left, top: spot.top });
  }
  return items;
});
/** 竖屏开局和操作后让角色回到可视区，平时可自由滑动探索。 */
function center(smooth = true, targetX = props.x) {
  const box = view.value;
  if (box && room.value) {
    box.scrollTo({ left: room.value.offsetWidth * targetX / 100 - box.clientWidth / 2, behavior: smooth ? "smooth" : "instant" });
  }
}

/** 等父级切换动作后按新位置跟随。 */
function follow() { void nextTick(() => scene ? scene.follow() : center()); }
function focusProp(key: PropKey) {
  if (scene) {
    scene.home();
    return;
  }
  const spot = propSpots[key];
  if (spot) void nextTick(() => center(true, spot.left));
}
function resize() { center(false); }
defineExpose({ follow, focusProp });

// 桌面提示贴在家具上，先恢复全景避免被近景裁掉；竖屏提示使用可直达的菜单。
watch(() => props.hints, visible => {
  if (visible && window.matchMedia("(min-aspect-ratio: 4/3)").matches) scene?.home();
});

/** 只在设备无法绘制或资源失败时启用原画，保留现有动作与时钟。 */
function fallback(error: unknown) {
  if (!canvas.value) return;
  console.warn("阿废 3D 房间不可用", error);
  scene?.dispose();
  scene = undefined;
  failed.value = true;
  void nextTick(resize);
  window.addEventListener("resize", resize);
}
onMounted(async () => {
  try {
    const { mountRoom } = await import("./room3d/scene");
    if (!canvas.value) return;
    scene = mountRoom(canvas.value, props, labels, onAction, id => { hover.value = id; }, secret, fallback);
    loading.value = false;
  } catch (error) {
    fallback(error);
  }
});
/** 选择热区后先收起标签，避免手机上的菜单遮住演出。 */
function onAction(id: Action | "diary") {
  emit("dismissHints");
  emit("act", id);
}

onBeforeUnmount(() => {
  clearTimeout(quiet);
  scene?.dispose();
  window.removeEventListener("resize", resize);
});
</script>

<template>
  <div v-if="!failed" class="view world">
    <canvas ref="canvas" tabindex="0" aria-label="阿废的出租屋，方向键转动视角，加减键缩放，Home 键回到全景" />
    <div v-if="loading" class="loading" role="status">正在打开阿废的房门…</div>
    <div class="points" :class="{ hints }">
      <button v-for="[name, id] in spots" :key="id" :ref="el => bind(id, el)"
        class="target" :class="{ hover: hover === id }" :aria-label="label(name, id)"
        @click="scene?.activate(id)">
        <span>{{ label(name, id) }}</span>
      </button>
    </div>
    <div v-if="!loading && activeProps.length" class="prop-tray" aria-label="房间生活痕迹">
      <button v-for="item in activeProps" :key="item.key"
        class="prop-chip" :class="[item.state, { focused: focusedProp === item.key }]"
        @click="emit('inspect', item.key)">
        {{ item.text }}
      </button>
    </div>
    <div v-if="!loading" class="camera">
      <button aria-label="拉近" title="拉近" @click="scene?.scale(1.22)"><Icon :icon="faPlus" /></button>
      <button aria-label="回到全景" title="回到全景" @click="scene?.home"><Icon :icon="faExpand" /></button>
      <button aria-label="拉远" title="拉远" @click="scene?.scale(.82)"><Icon :icon="faMinus" /></button>
    </div>
    <div v-if="drawer" role="status" class="secret">你今天是不是也没上班？</div>
  </div>
  <div v-else ref="view" class="view">
    <div ref="room" class="room" :class="{ hints }">
      <img :src="isDay ? day : night" alt="阿废的出租屋" draggable="false">
      <!-- 初遇前和抱猫时复用同一扇窗右侧的玻璃；单机版保留原行为。 -->
      <div v-if="hideCat || pose === 15" class="pane" :style="{ backgroundImage: 'url(' + (isDay ? day : night) + ')' }" />
      <button v-for="[name, action, left, top, width, height] in furniture" :key="name"
        class="spot" :aria-label="label(name, action)" :style="{ left:left+'%', top:top+'%', width:width+'%', height:height+'%' }"
        @click="emit('act', action)">
        <span>{{ label(name, action) }}</span>
      </button>
      <button v-for="item in activeProps" :key="item.key"
        class="prop-pin" :class="[item.state, { focused: focusedProp === item.key }]"
        :style="{ left: item.left + '%', top: item.top + '%' }"
        :aria-label="'查看' + item.text + '的经历'"
        @click="emit('inspect', item.key)">
        <span>{{ item.text }}</span>
      </button>
      <button class="actor" :class="{ bed: sleeping }" :style="{ left: x+'%' }" aria-label="摸摸阿废" @click="emit('act', 'touch')">
        <span :key="pose" :class="'p'+pose" :style="sprite" />
      </button>
    </div>
  </div>
  <div v-if="failed" class="fallback" role="status">3D 暂时不可用，已打开原画房间</div>
  <div v-if="!loading || failed" class="pan-tip">
    {{ failed ? "左右滑动探索房间 · 点家具互动" : "拖动探索 · 双指缩放 · 点家具互动" }}
  </div>
</template>

<style scoped lang="scss" src="./stage.scss"></style>
