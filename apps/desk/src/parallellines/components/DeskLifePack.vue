<template>
  <div v-if="!dismissed" class="life-slot" @mousedown.stop @touchstart.stop @click.stop>
    <div class="life-promo">
      <a :href="parallelLifeUrl" target="_blank" rel="noopener noreferrer" aria-label="平行人生 · 探索照片闪卡"
        title="这包好像有点不一样……拆开看看另一个世界的你。">
        <span class="pack" aria-hidden="true">
          <span class="paw"><i /></span>
          <img src="@/assets/life-pack.webp" width="52" height="78" alt="" decoding="async" />
        </span>
        <span class="caption">
          <strong>平行人生 <span aria-hidden="true">↗</span></strong>
          <span class="hook">{{ prompts[index] }}</span>
          <span class="invitation">这包好像有点不一样……<br />拆开看看另一个世界的你。</span>
        </span>
      </a>
      <button type="button" aria-label="关闭平行人生推广" title="关闭推广，保留顶部闪卡入口" @click="dismiss">×</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { parallelLifeUrl } from '../shortcutCatalog'

const hideKey = 'pl:desk:life-promo-dismissed'
const prompts = ['如果你变成猫，会是什么样子？', '你见过 80 岁的自己吗？', '如果你家猫变成人呢？', '和小时候的自己拍张合照吧。', '今天，你会抽到隐藏款吗？']
const index = ref(0)
const dismissed = ref(false)
let timer: number | undefined

// 关闭偏好仅留在此浏览器，不写入用户组件、书签或云同步数据。
function dismiss() {
  dismissed.value = true
  window.clearInterval(timer)
  try {
    localStorage.setItem(hideKey, '1')
  } catch {
    // 浏览器禁止持久化时仍允许本次关闭。
  }
}

onMounted(() => {
  try {
    dismissed.value = localStorage.getItem(hideKey) === '1'
  } catch {
    // 存储不可用不阻断时钟和工具栏。
  }
  if (dismissed.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // 只轮播一轮，不长期占用工作台的定时器。
  timer = window.setInterval(() => {
    index.value++
    if (index.value === prompts.length - 1) window.clearInterval(timer)
  }, 9000)
})
onUnmounted(() => window.clearInterval(timer))
</script>

<style scoped lang="scss">
/* 主时钟容器一半宽度减去时钟自身一半宽度，只在实有留白中展示。 */
.life-slot {
  position: absolute;
  inset: 0 calc(100% + 6px) 0 auto;
  width: max(0px, calc(50cqw - 50% - 6px));
  container: life-slot / size;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.life-promo {
  display: none;
  position: relative;
  font: 500 13px/1.4 system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  letter-spacing: normal;
  color: inherit;
  pointer-events: auto;
  a { display: flex; align-items: center; color: inherit; text-decoration: none; gap: 15px; border-radius: 12px; }
  button {
    font: 18px/1 system-ui;
    text-align: center;
    padding: 0;
    background: transparent;
    color: inherit;
    border: 0;
    cursor: pointer;
    border-radius: 50%;
    width: 32px;
    height: 32px;
    opacity: .78;
    &:hover { opacity: 1; background: color-mix(in srgb, currentColor 10%, transparent); }
  }
  :focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
}
.caption {
  display: grid;
  gap: 4px;
  strong { font-size: 16px; font-weight: 680; }
  strong span { font-size: 14px; }
  .hook, .invitation { opacity: .9; width: 194px; }
  .invitation { display: none; }
}
.pack {
  position: relative;
  display: block;
  width: 52px;
  transform: rotate(-9deg);
  filter: drop-shadow(1px 5px 5px #36112d38);
  img { display: block; width: 100%; height: auto; border-radius: 4%; }
  &::before, &::after {
    content: '';
    position: absolute;
    left: -1%;
    width: 102%;
    height: 7%;
    background: repeating-linear-gradient(90deg,#8cb8de77 0 1px,#ffffff44 1px 2px),
      linear-gradient(105deg,#9af,#fffbd5,#ffc3e2,#bbfff3,#b4b2ff);
    bottom: -3%;
  }
  &::before { top: -3%; bottom: auto; }
}
.paw {
  position: absolute;
  top: 20%;
  right: 4%;
  width: 40%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: #fff8e9;
  z-index: -1;
  transform: rotate(62deg);
  i, i::before {
    position: absolute;
    width: 42%; height: 31%; left: 29%; top: 44%;
    border-radius: 60% 60% 40% 40%;
    background: #ff96ad;
  }
  i::before { content: ''; border-radius: 50%; width: 48%; height: 66%; left: 25%; top: -85%; box-shadow: -5px 2px #ff96ad, 5px 2px #ff96ad; }
}
@container life-slot (min-width: 60px) and (min-height: 69px) {
  .life-promo { display: flex; align-items: center; }
}
@container life-slot (min-width: 320px) and (min-height: 94px) {
  a:is(:hover,:focus-visible) .hook { display: none; }
  a:is(:hover,:focus-visible) .invitation { display: block; }
}
@container life-slot (width < 320px) or (height < 94px) {
  .life-promo {
    width: 60px;
    a { flex-direction: column; gap: 5px; }
    button { position: absolute; top: -12px; right: -5px; font-size: 15px; width: 24px; height: 24px; }
    .caption strong { font-size: 12px; }
    .hook, .caption strong span { display: none; }
    .pack { width: 30px; }
  }
}
@container life-slot (min-width: 148px) and (width < 320px) and (min-height: 84px) {
  .life-promo {
    width: auto;
    a { gap: 10px; flex-direction: row; }
    button { position: static; width: 28px; height: 28px; }
    .pack { width: 40px; }
    .caption strong { font-size: 14px; }
  }
}
@media (prefers-reduced-motion: no-preference) {
  .pack { animation: wiggle 6s ease-in-out 6; }
  .pack::before { animation: gleam 6s ease-in-out 6; }
  .paw { animation: peek 6s ease-in-out 6; }
  .life-promo a:is(:hover,:focus-visible) .pack { animation-play-state: paused; scale: 1.06; }
}
@keyframes wiggle {
  0%, 62%, 87%, 100% { transform: rotate(-9deg); }
  66% { transform: translateY(2px) rotate(-14deg); }
  70% { transform: translateY(-5px) rotate(6deg); }
  74% { transform: rotate(-13deg); }
  80% { transform: translateY(-2px) rotate(-4deg); }
}
@keyframes gleam {
  0%, 62%, 87%, 100% { box-shadow: none; }
  72% { box-shadow: 0 -2px 6px #ffedb5, -7px -4px 9px #ffc1ee, 6px -4px 9px #85fffc; }
}
@keyframes peek {
  0%, 65%, 86%, 100% { translate: 0; }
  73%, 80% { translate: 85% -25%; }
}
</style>
