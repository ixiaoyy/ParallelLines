<template>
  <section class="office-pet" :aria-label="isAfei ? '阿废桌宠' : '打工小人'" @contextmenu.stop>
    <div ref="card" class="office-pet-card">
      <div class="office-pet-head">
        <div class="pet-switch" role="group" aria-label="选择桌宠">
          <button type="button" :aria-pressed="!isAfei" @click="choose(false)">打工小人</button>
          <button type="button" :aria-pressed="isAfei" @click="choose(true)">
            <svg aria-hidden="true" viewBox="0 0 12 12" shape-rendering="crispEdges">
              <path fill="#9ed98d" d="M4 0h4v1h1v3h2v1h1v3h-1v1H8v2H7v1H4v-1H3V8H1V7H0V4h1V3h3z" />
              <path fill="#fff4a6" d="M5 4h2v1h1v2H7v1H5V7H4V5h1z" />
            </svg>
            阿废
          </button>
        </div>
        <button type="button" class="pet-close" aria-label="隐藏桌宠" title="隐藏桌宠" @click="$emit('hide')">×</button>
      </div>
      <div class="pet-scene" :class="{ quiet: !canRoam }">
        <div ref="mount" class="office-pet-mount" :aria-busy="!engine && !engineFailed" />
        <!-- 门与可拖拽画布是同级元素；保留浏览器原生开新标签行为，绝不把拖放当成进门。 -->
        <a v-if="isAfei" class="room-door" href="https://games.pingxingxian.space/play/afei"
          target="_blank" rel="noopener noreferrer" title="进入阿废的出租屋（新标签页）">
          <span>进房间</span>
          <svg aria-hidden="true" viewBox="0 0 26 34" shape-rendering="crispEdges">
            <path fill="#42283a" d="M2 0h22v32h2v2H0v-2h2z" />
            <path fill="#9d6044" d="M3 1h20v31H3z" />
            <path fill="#ffdb83" d="M5 3h16v28H5z" />
            <path fill="#fff7bf" d="M5 3h16v18H5z" />
            <path fill="#ecaa59" d="M5 26h16v1H5zm0 3h16v1H5z" />
            <g class="door-leaf">
              <path fill="#603741" d="M4 2h18v29H4z" />
              <path fill="#bb7545" d="M5 3h16v27H5z" />
              <path fill="#f0b56d" d="M5 3h16v1H5zm0 1h1v25H5z" />
              <path fill="#844838" d="M7 6h12v10H7zm0 13h10v9H7z" />
              <path fill="#ffffc4" d="M8 7h4v3H8zm6 0h4v3h-4zM8 12h4v3H8zm6 0h4v3h-4z" />
              <path fill="#ad653c" d="M8 20h8v7H8z" />
              <path fill="#57303a" d="M17 17h4v4h-4z" />
              <path fill="#ffda73" d="M18 17h2v2h-2z" />
            </g>
            <path fill="#db9d62" d="M1 32h24v1H1z" />
          </svg>
        </a>
      </div>
      <div class="pet-info">
        <p v-if="engineFailed" role="status">桌宠暂时加载不了，请关闭后重开。</p>
        <template v-else>
          <template v-if="isAfei">
            <button v-if="syncFailed" type="button" class="retry" :disabled="busy" @click="retry">
              {{ moment ? '同步中断，显示上次状态' : '暂时连不上出租屋' }} · {{ busy ? '重试中' : '重试' }}
            </button>
            <template v-if="moment">
              <button type="button" class="activity" :aria-expanded="expanded" aria-controls="afei-pet-stats"
                @click="toggleStats">
                <strong>{{ moment.label }}<small v-if="moment.recovering"> · 正在补记</small></strong>
                <span>近况 <i aria-hidden="true" /></span>
              </button>
              <p class="pet-line" aria-live="polite">{{ moment.line }}</p>
              <dl v-show="expanded" id="afei-pet-stats">
                <div v-for="(value, label) in moment.stats" :key="label">
                  <dt>{{ label }}</dt><dd>{{ value }}</dd>
                </div>
              </dl>
            </template>
            <p v-else-if="!syncFailed" role="status">正在接通出租屋…</p>
          </template>
          <p v-else>它偶尔会溜号，拎回来就接着打字。</p>
          <div v-if="canRoam" class="office-pet-actions">
            <button type="button" :disabled="!engine" @click="controller?.wanderOut(true)">放个风</button>
            <button type="button" :disabled="!engine" @click="controller?.returnToDesk()">叫它回来</button>
          </div>
        </template>
        <p v-if="notSaved" role="status">浏览器未保存这次角色选择。</p>
      </div>
    </div>
  </section>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { findOfficePetHideout } from './officePetHideout.mjs'
import { afeiSkin } from './afeiSkin'
import { useAfeiPet } from './useAfeiPet'

defineEmits<{ (event: 'hide'): void }>()
const card = ref<HTMLElement>()
const mount = ref<HTMLElement>()
const engine = shallowRef<typeof import('../vendor/desksprite/engine.js').default>()
const engineFailed = ref(false)
const isAfei = ref(false)
const expanded = ref(false)
const notSaved = ref(false)
let controller: { wanderOut(preferHideout?: boolean): void; returnToDesk(): void } | undefined

// 独立于原有的桌宠开关，旧用户未选择阿废前继续使用本地小人，不请求房间。
const characterKey = 'pl_desk_office_pet_character'
try {
  isAfei.value = localStorage.getItem(characterKey) === 'afei'
} catch {
  // 禁止存储时仍可在当前组件内切换，用户做出选择后提示保存结果。
}
const { moment, busy, failed: syncFailed, retry } = useAfeiPet(
  computed(() => isAfei.value && !!engine.value && !engineFailed.value)
)
const activity = computed(() => isAfei.value ? moment.value?.activity : 'blue-boy')
const canRoam = computed(() => !!activity.value && activity.value !== 'sleep' && activity.value !== 'rest')

/** 切换桌宠只保存浏览器偏好，不碰工作台布局和账号云同步。 */
function choose(afei: boolean) {
  if (isAfei.value === afei) return
  if (engine.value) engineFailed.value = false
  isAfei.value = afei
  expanded.value = false
  try {
    if (afei) localStorage.setItem(characterKey, 'afei')
    else localStorage.removeItem(characterKey)
    notSaved.value = false
  } catch {
    notSaved.value = true
  }
}

/** 点到出门的阿废也能看到近况；不触发干预、扣点或聊天。 */
async function toggleStats() {
  if (!moment.value) return
  expanded.value = !expanded.value
  if (expanded.value) {
    await nextTick()
    card.value?.scrollIntoView({ block: 'nearest' })
  }
}

onMounted(async () => {
  try {
    const { default: DeskSprite } = await import('../vendor/desksprite/engine.js')
    if (mount.value) engine.value = DeskSprite
  } catch {
    engineFailed.value = true
  }
})

// 仅换角色或动作时重建，台词和属性更新不会打断拖拽。切换、休息和卸载均回收旧画布。
watch([engine, activity], ([sprite, action], _, cleanup) => {
  if (!sprite || !mount.value || engineFailed.value) return
  const worker = action === 'blue-boy'
  const typing = worker || action === 'shift' || action === 'work' || action === 'interview' || action === 'startup'
  try {
    const pet = sprite.start({
      mount: mount.value,
      skin: worker ? 'blue-boy' : afeiSkin(action),
      status: typing ? 'working' : 'idle',
      desk: true,
      roam: canRoam.value,
      autoWander: worker || action === 'idle' || action === 'play' || action === 'exercise',
      clock: false,
      lunch: false,
      findHideout: findOfficePetHideout,
      onTap: worker ? undefined : toggleStats,
      messages: { working: '', done: '', error: '', seat: worker ? '咳，接着干活。' : '我刚才在找文件啊！' }
    })
    controller = pet
    cleanup(() => {
      pet.destroy()
      controller = undefined
    })
  } catch {
    engineFailed.value = true
  }
}, { flush: 'post' })
</script>

<style scoped>
.office-pet {
  position: relative;
  z-index: 6;
  pointer-events: none;
  display: flex;
  justify-content: center;
  padding: 64px 10px 4px;
}
.office-pet-card {
  pointer-events: auto;
  box-sizing: border-box;
  width: min(100%, 248px);
  padding: 9px;
  border-radius: 16px;
  background: #141e2d;
  color: #f5f7fb;
  border: 1px solid #384861;
  box-shadow: 0 10px 28px rgb(3 10 24 / 22%);
  scroll-margin-top: 64px;
  font-size: 13px;
}
.office-pet-head, .pet-switch, .office-pet-actions, .activity, .room-door {
  display: flex;
  align-items: center;
}
.office-pet-head { justify-content: space-between; margin-bottom: 6px; }
.office-pet button {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  padding: 0 9px;
  min-height: 44px;
}
.pet-switch { gap: 3px; }
.pet-switch button { color: #cbd6e6; gap: 5px; padding-inline: 12px; }
.pet-switch button[aria-pressed="true"] {
  background: #304563;
  color: white;
  font-weight: 600;
}
.pet-switch svg { width: 14px; height: 14px; }
.office-pet .pet-close { width: 44px; font-size: 21px; color: #b8c6d7; margin-right: -5px; }
.pet-scene { position: relative; }
.office-pet-mount:empty { aspect-ratio: 228 / 158; border-radius: 10px; background: #101823; }
.office-pet-mount :deep(.desksprite-desk) {
  display: block;
  box-shadow: none;
  padding: 3px;
}
.quiet :deep(.desksprite-screen) { cursor: pointer; }
.pet-scene:has(.room-door) :deep(.desksprite-scan) { opacity: .48; }

/* 只占显示器上方的墙面，门牌和门共用一个触控区域。 */
.room-door {
  position: absolute;
  top: 5%;
  right: 6%;
  height: 33%;
  min-height: 44px;
  gap: 3px;
  text-decoration: none;
  color: #fff5d9;
}
.room-door span {
  font-size: 12px;
  font-weight: 600;
  line-height: 22px;
  letter-spacing: 1px;
  padding: 0 6px;
  border: 2px solid #523235;
  box-shadow: inset 0 2px #bc8559, 0 2px #846447;
  background: #814735;
}
.room-door svg { height: 100%; width: auto; }
.door-leaf {
  transform-origin: 4px center;
  transition: transform 180ms ease-out;
}
.room-door:is(:hover, :focus-visible, :active) .door-leaf { transform: scaleX(.24); }
.room-door:is(:hover, :focus-visible, :active) span { background: #633823; }
.office-pet-card p { margin: 10px 4px; line-height: 1.55; color: #d5dfec; overflow-wrap: anywhere; }
.office-pet .activity, .office-pet .retry { width: 100%; margin-top: 4px; padding-inline: 5px; }
.office-pet .activity { justify-content: space-between; }
.activity strong { color: #ffdbab; font-size: 14px; }
.activity span { color: #b6dafa; }
.activity i {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid;
  border-bottom: 1.5px solid;
  transform: rotate(45deg);
  margin: 0 3px 3px 4px;
}
.activity[aria-expanded="true"] i { transform: rotate(225deg); margin-bottom: 0; }
.office-pet .retry { color: #ffcbab; }
.office-pet .pet-line { margin-top: 0; }
.office-pet dl { display: flex; margin: 0 0 12px; }
.office-pet dl div { flex: 1; text-align: center; }
.office-pet dl div + div { border-left: 1px solid #334158; }
.office-pet dt { color: #b5c6db; font-size: 12px; }
.office-pet dd { margin: 2px 0 0; font-weight: bold; font-variant-numeric: tabular-nums; }
.office-pet-actions { gap: 8px; }
.office-pet-actions button { flex: 1; background: #26354b; }
.office-pet button:hover { background: #364762; }
.office-pet :focus-visible { outline: 2px solid #8bc8ff; outline-offset: 2px; }
.office-pet button:disabled { opacity: .55; cursor: default; }
@media (prefers-reduced-motion: reduce) {
  .door-leaf { transition: none; }
}
/* 宽屏将画面和操作并排放进原有文档流，不覆盖用户的组件和编辑按钮。 */
@media (min-width: 600px) {
  .office-pet-card {
    display: grid;
    width: min(100%, 568px);
    grid-template-columns: 300px 1fr;
    grid-template-rows: auto 1fr;
    column-gap: 16px;
    padding-right: 13px;
  }
  .pet-scene { grid-area: 1 / 1 / 3 / 2; align-self: center; }
  .office-pet-head { margin-bottom: 0; }
  .pet-info { display: flex; flex-direction: column; justify-content: center; }
  .office-pet .activity { margin: 0; }
  .office-pet .pet-line { text-wrap: balance; }
  .office-pet-actions { margin-top: auto; }
  .room-door { gap: 6px; }
  .room-door span { padding-inline: 8px; font-size: 14px; line-height: 25px; }
}
</style>
