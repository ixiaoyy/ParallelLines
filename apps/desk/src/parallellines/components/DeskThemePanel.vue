<template>
  <section id="desk-theme-panel" class="theme-panel" aria-labelledby="desk-theme-heading" @click.stop @keydown.esc.stop="emit('cancel')">
    <header class="theme-panel-header">
      <h2 id="desk-theme-heading">工作台主题</h2>
      <button class="theme-close" type="button" aria-label="关闭主题" @click="emit('cancel')">×</button>
    </header>
    <div class="theme-switches" role="group" aria-label="主题设置">
      <button type="button" :aria-pressed="view === 'examples'" @click="view = 'examples'">示例主题</button>
      <button type="button" :aria-pressed="view === 'custom'" @click="openCustom">自定义色盘</button>
    </div>

    <div v-if="view === 'examples'" class="theme-content">
      <section v-for="group in groups" :key="group.mode" class="theme-group" :aria-label="group.label">
        <h3>{{ group.label }}</h3>
        <div class="theme-grid">
          <button
            v-for="item in group.presets"
            :key="item.preset"
            type="button"
            class="theme-swatch"
            :aria-pressed="draft?.preset === item.preset"
            @click="selectPreset(item)"
          >
            <span class="theme-swatch-preview" :style="{ background: item.canvas }" aria-hidden="true">
              <span :style="{ background: item.surface, color: item.text }">Aa</span><i :style="{ background: item.accent }" />
            </span>
            <span>{{ item.label }}</span>
          </button>
        </div>
      </section>
    </div>

    <div v-else class="theme-content theme-custom">
      <div
        class="theme-wheel"
        aria-hidden="true"
        @pointerdown="startColorPick"
        @pointermove="moveColorPick"
        @pointerup="finishColorPick"
        @pointercancel="endColorPick"
        @lostpointercapture="endColorPick"
      >
        <div class="theme-wheel-shade" :style="{ opacity: 1 - hsv.v }" />
        <span class="theme-wheel-thumb" :style="wheelThumb" />
      </div>
      <div class="theme-adjustments">
        <div class="theme-switches" role="group" aria-label="主题明暗">
          <button type="button" :aria-pressed="draft?.mode === 'light'" @click="setMode('light')">浅色</button>
          <button type="button" :aria-pressed="draft?.mode === 'dark'" @click="setMode('dark')">深色</button>
        </div>
        <label class="theme-field">
          <span>色盘明度</span>
          <input type="range" min="0" max="100" :value="Math.round(hsv.v * 100)" @input="setBrightness">
        </label>
        <label class="theme-field">
          <span>颜色值</span>
          <input
            class="theme-hex"
            type="text"
            spellcheck="false"
            maxlength="7"
            :aria-invalid="invalidHex || undefined"
            :aria-describedby="invalidHex ? 'desk-theme-color-error' : undefined"
            :value="colorText"
            @input="enterColor"
          >
        </label>
      </div>
      <p v-if="invalidHex" id="desk-theme-color-error" class="theme-error">请输入 6 位十六进制颜色，例如 #8E79CD。</p>
    </div>
    <footer class="theme-panel-footer">
      <button class="theme-original" type="button" :aria-pressed="draft === null" @click="useOriginal">原背景</button>
      <button class="theme-cancel" type="button" @click="emit('cancel')">取消</button>
      <button class="theme-apply" type="button" :disabled="view === 'custom' && invalidHex" @click="emit('apply', draft)">应用</button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  DEFAULT_DESK_THEME, DESK_THEME_PRESETS, deskColorToHsv, deskHsvToColor, normalizeDeskColor,
  type DeskHsv, type DeskThemeMode, type DeskThemeSetting
} from '../deskTheme'

const props = defineProps<{ activeTheme?: DeskThemeSetting }>()
const emit = defineEmits<{
  (event: 'preview', setting: DeskThemeSetting | null): void
  (event: 'apply', setting: DeskThemeSetting | null): void
  (event: 'cancel'): void
}>()
const groups = [
  { mode: 'light', label: '浅色', presets: DESK_THEME_PRESETS.filter(item => item.mode === 'light') },
  { mode: 'dark', label: '深色', presets: DESK_THEME_PRESETS.filter(item => item.mode === 'dark') }
]
const view = ref<'examples' | 'custom'>('examples')
const draft = ref<DeskThemeSetting | null>(props.activeTheme ?? null)
const colorText = ref((draft.value ?? DEFAULT_DESK_THEME).color)
const hsv = ref(deskColorToHsv(colorText.value))
const invalidHex = computed(() => !normalizeDeskColor(colorText.value))
const wheelThumb = computed(() => {
  const angle = hsv.value.h * Math.PI / 180
  const r = hsv.value.s * 50
  return { left: `${50 + Math.cos(angle) * r}%`, top: `${50 + Math.sin(angle) * r}%`, background: deskHsvToColor(hsv.value) }
})
let wheelPointer: number | undefined

/** 所有选色只调整当前草稿；应用前不写本地设置，也不触发云同步。 */
function preview(setting: DeskThemeSetting | null) {
  draft.value = setting
  emit('preview', setting)
}

function selectPreset(item: DeskThemeSetting) {
  const { mode, color, preset } = item
  hsv.value = deskColorToHsv(color)
  colorText.value = color
  preview({ mode, color, preset })
}

function openCustom() {
  view.value = 'custom'
  if (!draft.value) selectPreset(DEFAULT_DESK_THEME)
}

function useOriginal() {
  view.value = 'examples'
  preview(null)
}

function setMode(mode: DeskThemeMode) {
  if (draft.value?.mode === mode) return
  const color = deskHsvToColor(hsv.value)
  colorText.value = color
  preview({ mode, color })
}

function enterColor(event: Event) {
  colorText.value = (event.target as HTMLInputElement).value
  const color = normalizeDeskColor(colorText.value)
  if (!color) return
  hsv.value = deskColorToHsv(color)
  preview({ mode: draft.value?.mode ?? 'light', color })
}

function pickHsv(value: DeskHsv) {
  hsv.value = value
  const color = deskHsvToColor(value)
  colorText.value = color
  preview({ mode: draft.value?.mode ?? 'light', color })
}

function setBrightness(event: Event) {
  const v = Number((event.target as HTMLInputElement).value) / 100
  pickHsv({ ...hsv.value, v })
}

/** 拖到色盘之外时钳在外圈；只追踪开始取色的那一根手指或鼠标。 */
function sampleWheel(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const radius = box.width / 2
  if (!radius) return
  const x = (event.clientX - box.left - radius) / radius
  const y = (event.clientY - box.top - radius) / radius
  const s = Math.min(1, Math.hypot(x, y))
  pickHsv({ ...hsv.value, h: s ? (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 : hsv.value.h, s })
}

function startColorPick(event: PointerEvent) {
  if (event.button !== 0 || wheelPointer !== undefined) return
  wheelPointer = event.pointerId
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  sampleWheel(event)
}

function moveColorPick(event: PointerEvent) {
  if (event.pointerId === wheelPointer) sampleWheel(event)
}

function finishColorPick(event: PointerEvent) {
  moveColorPick(event)
  endColorPick(event)
}

function endColorPick(event: PointerEvent) {
  if (event.pointerId === wheelPointer) wheelPointer = undefined
}
</script>

<style scoped lang="scss">
.theme-panel {
  position: fixed;
  top: 56px;
  right: 14px;
  z-index: 1100;
  width: min(368px, calc(100vw - 28px));
  max-height: calc(100dvh - 70px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 17px;
  background: var(--desk-theme-surface, #202838);
  border: 1px solid var(--desk-theme-line, #566174);
  box-shadow: 0 14px 42px rgb(0 0 0 / .22);
  color: var(--desk-theme-text, #F8FAFC);
}

.theme-panel-header, .theme-panel-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}

h2 { margin: 0; font-size: 16px; font-weight: 700; flex: 1; }
h3 { margin: 0 0 6px; font-size: 12px; }

button {
  font: inherit;
  color: inherit;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: pointer;

  &:hover { background: color-mix(in srgb, currentColor 9%, transparent); }
  &:focus-visible { outline: 2px solid var(--desk-theme-accent, #93C5FD); outline-offset: 2px; }
}

.theme-close { width: 34px; height: 34px; font-size: 22px; flex: none; }
.theme-switches {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  padding: 3px;
  border: 1px solid var(--desk-theme-line, #566174);
  border-radius: 10px;
  font-size: 13px;

  button {
    min-height: 30px;
    &[aria-pressed='true'] {
      color: var(--desk-theme-accent, #BFDBFE);
      background: color-mix(in srgb, currentColor 12%, transparent);
      font-weight: 700;
    }
  }
}

.theme-content { overflow: auto; padding: 2px; }
.theme-group + .theme-group { margin-top: 12px; }
.theme-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.theme-swatch {
  min-width: 0;
  border-color: var(--desk-theme-line, #566174);
  display: grid;
  gap: 4px;
  padding: 4px 4px 5px;
  font-size: 11px;

  &[aria-pressed='true'] { box-shadow: inset 0 0 0 1px var(--desk-theme-accent, #93C5FD); border-color: var(--desk-theme-accent, #93C5FD); }
}
.theme-swatch-preview {
  position: relative;
  display: grid;
  place-items: center;
  height: 28px;
  border-radius: 5px;

  span { border-radius: 3px; padding: 1px 8px; font-size: 12px; font-weight: 700; }
  i { position: absolute; bottom: 3px; right: 4px; width: 6px; height: 6px; border-radius: 50%; }
}

.theme-custom {
  display: grid;
  grid-template-columns: minmax(92px, 122px) minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.theme-wheel {
  position: relative;
  border-radius: 50%;
  aspect-ratio: 1;
  touch-action: none;
  cursor: crosshair;
  background: radial-gradient(circle closest-side, #fff, transparent), conic-gradient(from 90deg, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
}
.theme-wheel-shade { position: absolute; inset: 0; border-radius: inherit; background: #000; pointer-events: none; }
.theme-wheel-thumb { position: absolute; width: 11px; height: 11px; border: 2px solid white; border-radius: 50%; box-shadow: 0 0 0 1px #25232A; transform: translate(-50%, -50%); pointer-events: none; }
.theme-adjustments { display: grid; gap: 8px; }
.theme-field {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 7px;
  font-size: 12px;
}
.theme-field input { width: 100%; min-width: 0; accent-color: var(--desk-theme-accent, #93C5FD); }
.theme-hex {
  box-sizing: border-box;
  border-radius: 6px;
  border: 1px solid var(--desk-theme-line, #566174);
  background: transparent;
  color: inherit;
  padding: 5px 6px;
  font-family: monospace;
}
.theme-error { grid-column: 1 / -1; font-size: 12px; margin: 0; }
.theme-panel-footer {
  padding-top: 8px;
  border-top: 1px solid var(--desk-theme-line, #566174);
  font-size: 13px;

  button { min-height: 34px; padding: 4px 11px; }
}
.theme-original { margin-right: auto; }
.theme-original[aria-pressed='true'] { text-decoration: underline; text-underline-offset: 3px; }
.theme-cancel { border-color: var(--desk-theme-line, #566174); }
.theme-panel-footer .theme-apply {
  background: var(--desk-theme-accent, #93C5FD);
  color: var(--desk-theme-on-accent, #17233A);
  font-weight: 700;

  &:hover { filter: brightness(.94); }
  &:disabled { opacity: .55; cursor: default; }
}

@media (max-width: 560px) {
  .theme-panel { top: auto; bottom: 10px; right: 10px; width: calc(100vw - 20px); max-height: min(510px, calc(100dvh - 80px)); }
}
</style>
