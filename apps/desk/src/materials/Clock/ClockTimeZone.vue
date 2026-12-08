<template>
  <button
    ref="trigger"
    class="clock-zone-trigger"
    :class="{ 'clock-zone-trigger--before': alignEnd }"
    type="button"
    aria-haspopup="dialog"
    :aria-expanded="opened"
    :title="t('title')"
    @mousedown.stop
    @touchstart.stop
    @click.stop="openConverter"
  >
    <Icon name="earth" :size="15" aria-hidden="true" />
    {{ t('trigger') }}
  </button>

  <Teleport to="body">
    <dialog
      v-if="opened"
      ref="panel"
      class="clock-zone-panel"
      aria-labelledby="clock-zone-title"
      @close="afterClose"
      @click.self="dismissOutside"
    >
      <header class="zone-heading">
        <h2 id="clock-zone-title">{{ t('title') }}</h2>
        <button class="zone-close" type="button" :aria-label="t('close')" @click="panel?.close()">
          <Icon name="close" :size="18" aria-hidden="true" />
        </button>
      </header>

      <div class="zone-mode" role="group" :aria-label="t('mode')">
        <button type="button" :aria-pressed="mode === 'now'" @click="selectMode('now')">{{ t('now') }}</button>
        <button type="button" :aria-pressed="mode === 'custom'" @click="selectMode('custom')">{{ t('custom') }}</button>
      </div>

      <div class="zone-fields">
        <div class="zone-field">
          <label for="desk-zone-source">{{ t('source') }}</label>
          <el-select
            id="desk-zone-source"
            v-model="source"
            :aria-label="t('source')"
            :teleported="false"
            :filter-method="filterSource"
            :no-match-text="t('noOptions')"
            filterable
            @visible-change="resetSourceSearch"
          >
            <el-option v-for="zone in sourceOptions" :key="zone.id" :label="zone.label" :value="zone.id" />
          </el-select>
        </div>
        <div class="zone-field">
          <label for="desk-zone-target">{{ t('target') }}</label>
          <el-select
            id="desk-zone-target"
            v-model="target"
            :aria-label="t('target')"
            :teleported="false"
            :filter-method="filterTarget"
            :no-match-text="t('noOptions')"
            filterable
            @visible-change="resetTargetSearch"
          >
            <el-option v-for="zone in targetOptions" :key="zone.id" :label="zone.label" :value="zone.id" />
          </el-select>
        </div>
        <div v-if="mode === 'custom'" class="zone-date-time">
          <input v-model="date" type="date" :aria-label="t('date')" />
          <input v-model="time" type="time" step="60" :aria-label="t('time')" />
        </div>
      </div>

      <p v-if="resolution?.kind === 'invalid'" class="zone-warning" role="alert">{{ t('invalid') }}</p>
      <p v-if="resolution?.kind === 'missing'" class="zone-warning" role="alert">{{ t('missing') }}</p>
      <fieldset v-if="choices.length > 1" class="zone-occurrence">
        <legend>{{ t('ambiguous') }}</legend>
        <label v-for="(choice, index) in choices" :key="choice">
          <input v-model="selected" type="radio" :value="choice" />
          {{ t(index === 0 ? 'first' : 'second', { offset: zonedTime(choice, source).offset }) }}
        </label>
      </fieldset>

      <div v-if="from && to" class="zone-result" :aria-live="mode === 'custom' ? 'polite' : 'off'">
        <div v-if="mode === 'now'" class="zone-result-source">
          {{ labelOf(source) }} <b>{{ from.time }}</b>
          <span>{{ displayDate(from.date, locale) }} · {{ from.offset }}</span>
        </div>
        <div class="zone-result-main">
          <span>{{ labelOf(target) }}</span>
          <strong>{{ to.time }}</strong>
          <span v-if="days !== 0" class="zone-day-badge">{{ dayLabel }}</span>
        </div>
        <p class="zone-result-date">{{ displayDate(to.date, locale) }} · {{ to.offset }}</p>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  currentMinute, dayDifference, displayDate, localTimeZone, resolveZonedTime,
  timeZoneOptions, zonedTime
} from './timeZone'

const props = defineProps<{ epoch: number, alignEnd: boolean }>()
const { t: translate, locale } = useI18n()
const t = (key: string, values: Record<string, string | number> = {}) =>
  translate(`clockTimeZone.${key}`, values)

const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDialogElement>()
const opened = ref(false)
const local = localTimeZone()
const source = ref(local)
const target = ref('UTC')
const mode = ref<'now' | 'custom'>('now')
const date = ref('')
const time = ref('')
const selected = ref<number | null>(null)
const sourceSearch = ref('')
const targetSearch = ref('')
const zones = computed(() => timeZoneOptions(locale.value, local))
const sourceOptions = computed(() => zones.value.filter((zone) => zone.search.includes(sourceSearch.value)))
const targetOptions = computed(() => zones.value.filter((zone) => zone.search.includes(targetSearch.value)))
const labelOf = (id: string) => zones.value.find((zone) => zone.id === id)!.label
const filterSource = (query: string) => { sourceSearch.value = query.trim().toLowerCase() }
const filterTarget = (query: string) => { targetSearch.value = query.trim().toLowerCase() }
const resetSourceSearch = (visible: boolean) => { if (!visible) sourceSearch.value = '' }
const resetTargetSearch = (visible: boolean) => { if (!visible) targetSearch.value = '' }

/** 改了来源时刻后，旧的夏令时选择不再适用；改变目标不影响同一时刻。 */
watch([source, date, time], () => { selected.value = null }, { flush: 'sync' })

const resolution = computed(() =>
  opened.value && mode.value === 'custom' ? resolveZonedTime(date.value, time.value, source.value) : null
)
const choices = computed(() => resolution.value?.kind === 'valid' ? resolution.value.instants : [])
const instant = computed(() => {
  if (!opened.value) return null
  if (mode.value === 'now') return props.epoch
  return choices.value.length === 1 ? choices.value[0] : selected.value
})
const from = computed(() => instant.value === null ? null : zonedTime(instant.value, source.value))
const to = computed(() => instant.value === null ? null : zonedTime(instant.value, target.value))
const days = computed(() => from.value && to.value ? dayDifference(from.value.date, to.value.date) : 0)
const dayLabel = computed(() => days.value === 1 ? t('nextDay') : days.value === -1 ? t('previousDay')
  : days.value > 1 ? t('daysLater', { count: days.value }) : t('daysEarlier', { count: -days.value }))

/** 第一次改为指定时间时，用来源时区的当前时间预填编辑内容。 */
function selectMode(next: 'now' | 'custom') {
  if (next === 'custom' && !date.value && !time.value) {
    const draft = zonedTime(currentMinute(), source.value)
    date.value = draft.date
    time.value = draft.time
  }
  mode.value = next
}

/** 桌面浮层贴时差入口；留边距并按视口调整，不推动桌面组件。 */
function positionPanel() {
  const dialog = panel.value
  if (!dialog?.open || !trigger.value) return
  const anchor = trigger.value.getBoundingClientRect()
  const { width, height } = dialog.getBoundingClientRect()
  const viewport = document.documentElement
  const placeRight = viewport.clientWidth - anchor.right - 24 >= width
    || anchor.left < width + 24
  const desiredLeft = placeRight ? anchor.right + 10 : anchor.left - width - 10
  const center = anchor.top + anchor.height / 2
  // 时钟靠上时也把桌面浮层留在顶部工具栏下方；小视口优先保住关闭按钮。
  const top = Math.max(12, Math.min(Math.max(64, center - height * 0.4), viewport.clientHeight - height - 12))
  dialog.style.setProperty('--zone-left', `${Math.max(12, Math.min(desiredLeft, viewport.clientWidth - width - 12))}px`)
  dialog.style.setProperty('--zone-top', `${top}px`)
  dialog.style.setProperty('--zone-arrow', `${Math.max(12, Math.min(center - top, height - 12))}px`)
  dialog.dataset.side = placeRight ? 'right' : 'left'
}

/** 只在用户点击时挂载工具，默认桌面不计算时区结果。 */
async function openConverter() {
  if (opened.value) return
  opened.value = true
  await nextTick()
  panel.value?.showModal()
  positionPanel()
}

function afterClose() {
  opened.value = false
  trigger.value?.focus()
}

/** 不把表单内的空白当成点到弹层外部。 */
function dismissOutside(event: MouseEvent) {
  const bounds = panel.value?.getBoundingClientRect()
  if (bounds && (event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom)) {
    panel.value?.close()
  }
}

watch([mode, resolution, selected], positionPanel, { flush: 'post' })
onMounted(() => window.addEventListener('resize', positionPanel))
onUnmounted(() => window.removeEventListener('resize', positionPanel))
</script>

<style lang="scss" scoped>
.clock-zone-trigger {
  position: absolute;
  left: calc(100% + 18px);
  top: 68%;
  z-index: 1;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  padding: 4px 9px;
  border: 1px solid rgba(203, 213, 225, 0.46);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.42);
  color: #f8fafc;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
}

.clock-zone-trigger--before {
  left: auto;
  right: calc(100% + 18px);
}

.clock-zone-trigger:hover,
.clock-zone-trigger[aria-expanded='true'] {
  border-color: #93c5fd;
  background: #253851;
}

.clock-zone-trigger:focus-visible,
.clock-zone-panel :is(button, input):focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: 2px;
}

.clock-zone-panel {
  position: fixed;
  inset: auto;
  left: var(--zone-left, 12px);
  top: var(--zone-top, 12px);
  box-sizing: border-box;
  margin: 0;
  padding: 14px;
  width: min(320px, calc(100vw - 24px));
  max-height: calc(100dvh - 24px);
  border: 1px solid #6282b4;
  border-radius: 15px;
  overflow: visible;
  color: #f1f5f9;
  background: #1d293e;
  box-shadow: 0 18px 40px rgba(3, 9, 22, 0.42);
  color-scheme: dark;
  font-size: 13px;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  --zone-border: #56657e;
  --zone-muted: #c4cfdf;
  --el-fill-color-blank: #202d44;
  --el-fill-color-light: #2a3953;
  --el-bg-color-overlay: #202d44;
  --el-bg-color: #202d44;
  --el-border-color: var(--zone-border);
  --el-border-color-light: var(--zone-border);
  --el-text-color-regular: #f1f5f9;
  --el-text-color-placeholder: #aebdd1;
  --el-color-primary: #93c5fd;
}

.clock-zone-panel::backdrop {
  background: transparent;
}

.clock-zone-panel[data-side]::before {
  content: '';
  position: absolute;
  top: calc(var(--zone-arrow) - 6px);
  width: 12px;
  height: 12px;
  background: inherit;
  border-bottom: 1px solid #6282b4;
  border-left: 1px solid #6282b4;
  pointer-events: none;
}

.clock-zone-panel[data-side='right']::before {
  left: -7px;
  transform: rotate(45deg);
}

.clock-zone-panel[data-side='left']::before {
  right: -7px;
  transform: rotate(225deg);
}

.zone-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;

  h2 { margin: 0; font-size: 16px; font-weight: 650; }
}

.zone-close,
.zone-mode button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: inherit;
  font: inherit;
  border: 0;
  background: transparent;
}

.zone-close {
  border-radius: 6px;
  width: 28px;
  height: 28px;
}

.zone-close:hover { background: #31425b; }

.zone-mode {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  margin-bottom: 12px;
  background: #24334b;
  border: 1px solid var(--zone-border);
  border-radius: 9px;

  button { min-height: 29px; padding: 3px 11px; border-radius: 6px; }
  button[aria-pressed='true'] { background: #2563eb; color: #fff; }
}

.zone-fields { display: grid; gap: 8px; }

.zone-field {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  color: var(--zone-muted);

  :deep(.el-select) { width: 100%; }

  // 仅覆盖时差面板中的选择框：工作台原有 Element Plus 变量默认为浅色。
  :deep(.el-input__wrapper) {
    padding: 0 9px;
    background-color: #202d44;
    border-radius: 7px;
    box-shadow: 0 0 0 1px var(--zone-border) inset;
  }

  :deep(.el-input__wrapper.is-focus) { box-shadow: 0 0 0 1px #93c5fd inset; }
  :deep(.el-input__inner) { color: #f1f5f9; background: transparent; }
  :deep(.el-select__popper) { border-radius: 8px; }
}

.zone-date-time {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 8px;

  input {
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    height: 33px;
    border: 1px solid var(--zone-border);
    border-radius: 7px;
    padding: 3px 7px;
    color: #f1f5f9;
    background: #202d44;
    font: inherit;
  }
}

.zone-warning,
.zone-occurrence {
  color: #fde68a;
  margin: 10px 0 0;
}

.zone-occurrence {
  display: grid;
  gap: 6px;
  padding: 4px 9px 7px;
  border: 1px solid var(--zone-border);
  border-radius: 7px;

  label { display: flex; gap: 6px; align-items: center; }
}

.zone-result {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--zone-border);
}

.zone-result-source {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 5px;

  span { color: var(--zone-muted); font-size: 12px; }
}

.zone-result-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  strong { font-size: 30px; line-height: 1.15; }
}

.zone-result-date {
  color: var(--zone-muted);
  margin: 3px 0 0;
}

.zone-day-badge {
  border-radius: 999px;
  padding: 1px 8px;
  background: #2563eb;
  color: white;
  white-space: nowrap;
}

@media (max-width: 760px) {
  .clock-zone-trigger { left: calc(100% + 6px); gap: 3px; min-height: 36px; padding-inline: 6px; }
  .clock-zone-trigger--before { left: auto; right: calc(100% + 6px); }
  .clock-zone-trigger svg { display: none; }
  .clock-zone-panel {
    inset: auto 0 0;
    margin: 0 auto;
    padding: 16px 16px max(16px, env(safe-area-inset-bottom));
    width: min(100%, 500px);
    border-radius: 16px 16px 0 0;
    max-height: calc(100dvh - 16px);
  }
  .clock-zone-panel[data-side]::before { display: none; }
  .clock-zone-panel::backdrop { background: rgba(3, 9, 22, 0.36); }
}

@media (max-height: 460px) {
  .clock-zone-panel { overflow: auto; }
}
</style>
