<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import type { Work } from "./plays";
import type { Phase } from "./foil/stage";

const props = defineProps<{ work: Work }>();
const emit = defineEmits<{ done: []; failed: [] }>();
const root = ref<HTMLElement>();
const phase = ref<Phase>("loading");
const session = new AbortController();

// 动态加载仅在已有成片后触发；资源不可用时直接交还原图，不自动重发生成。
onMounted(async () => {
  try {
    const { mountFoil } = await import("./foil/stage.js");
    if (session.signal.aborted || !root.value) return;
    await mountFoil(root.value, props.work, next => {
      if (session.signal.aborted) return;
      phase.value = next;
      if (next === "failed") emit("failed");
    }, session.signal);
  } catch {
    if (!session.signal.aborted) emit("failed");
  }
});
onUnmounted(() => session.abort());
</script>

<template>
  <div ref="root" class="life-foil" :data-group="work.mode">
    <header>
      <button class="foil-sound">关闭音效</button>
      <div>
        <strong class="foil-title" id="life-title" aria-live="polite">正在装入成片…</strong>
        <small class="foil-hint"></small>
      </div>
      <button @click="emit('done')">{{ phase === 'card' ? '查看作品' : '直接看图' }}</button>
    </header>
    <div class="foil-stage" role="img" aria-label="立体卡包与闪卡"></div>
    <div class="foil-shade"></div>
    <div class="foil-flash"></div>
    <footer>
      <button v-show="phase === 'pack'" class="foil-open"><b aria-hidden="true">🐾</b><span>向右撕开</span>  〉</button>
      <button v-show="phase === 'opening'" class="foil-skip">跳过动画</button>
      <button v-show="phase === 'card'" class="foil-flip">翻面</button>
      <button v-show="phase === 'card'" class="foil-zoom">放大</button>
      <button v-show="phase === 'card'" class="life-primary" @click="emit('done')">收藏与分享</button>
    </footer>
  </div>
</template>

<style scoped lang="scss">
.life-foil {
  position:relative; display:grid; grid-template-rows: auto 1fr 74px;
  height:min(90dvh,850px); width:100%; overflow:hidden; color:#793245;
  background:#ffe0e9 url("./foil/room.webp") center / 100% 100% no-repeat;
  @media (max-width:600px) { background-image:url("./foil/portrait.webp"); }
  &:not([data-group="cat"],[data-group="dog"],[data-group="animal"],[data-group="plush"],[data-group="brick"],[data-group="spirit"],[data-group="elf"],[data-group="android"]) {
    background:radial-gradient(ellipse at 50% 42%, #2c2358 0%, #15122e 58%, #0a0818 100%); color:#f2edff;
    header small { color:#c7bee6; }
    button:not(.life-primary):not(.foil-open) {
      background:rgba(255,255,255,.12); color:#f5f2ff; border:1px solid rgba(255,255,255,.22);
      backdrop-filter:blur(10px); box-shadow:0 6px 18px rgba(4,3,14,.35);
      &:hover:not(:disabled) { background:rgba(255,255,255,.2); color:#fff; }
    }
    .foil-shade { background:radial-gradient(ellipse,rgba(148,118,255,.35),transparent 70%); }
  }
  header,footer {z-index:2; display:flex; align-items:center; gap:10px; justify-content:center;}
  header {justify-content:space-between; padding:16px; text-align:center;}
  header button {font-size:13px;}
  header strong {font-size:20px; font-weight:800; display:block;}
  header small {color:inherit;}
  button:not(.life-primary) {
    min-height:44px; border-radius:32px; padding:0 14px;
    background:#fff9f4ea; border:1px solid white; box-shadow:0 4px 10px #75443618;
  }
  button.foil-open {
    width:min(285px,83vw); background:#db3957; color:white; font-weight:700; height:54px;
    position:relative; touch-action:none; cursor:grab; box-shadow:0 4px #991a43;
    b {position:absolute;left:5px;display:grid;place-items:center;border-radius:50%;
       width:42px;height:42px;background:#fff4e4;transform:translateX(var(--travel,0));z-index:1;}
  }
  .foil-stage {position:relative;z-index:1;min-height:0;touch-action:none;cursor:grab;}
  .foil-stage:active {cursor:grabbing;}
  .foil-stage :deep(canvas) {display:block;width:100%;height:100%;}
  .foil-shade {position:absolute; bottom:13%; left:30%;width:40%;height:18px;background:radial-gradient(ellipse,#64314f40,transparent 69%);}
  .foil-flash {position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0;background:radial-gradient(ellipse,#fff,#fff5b5cf 24%,transparent 70%);}
  @media (max-width:520px) {
    header {padding:12px 7px;gap:4px;}
    header strong {font-size:16px;}
    header small {font-size:12px;}
    header button:not(.life-primary) {padding:0 7px;font-size:12px;}
  }
  @media (max-height:500px) {height:91dvh;grid-template-rows:auto 1fr 54px;header{padding:4px 12px;}}
}
</style>
