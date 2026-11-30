<template>
  <div
    class="slack-countdown-wrapper"
    :style="{
      color: componentSetting.textColor || '#f8fafc',
      '--slack-padding': (componentSetting.padding ?? 18) + 'px',
      fontFamily: componentSetting.fontFamily || 'inherit'
    }"
  >
    <div class="slack-main" :class="{ 'is-illustrated': illustratedStatus }">
      <div class="slack-header">
        <span v-if="!illustratedStatus" class="slack-title">下班倒计时</span>
        <div class="slack-header-right">
          <button
            ref="timePill"
            type="button"
            class="slack-edit"
            aria-haspopup="dialog"
            :aria-label="illustratedStatus ? `修改下班时间（${currentWorkEnd}）` : undefined"
            title="修改下班时间"
            @click.stop="openEditor('workEnd')"
            @pointerdown.stop
            @mousedown.stop
            @touchstart.stop
          >
            <svg v-if="illustratedStatus" width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
              <path d="m4 20 1.3-5 11-11a2 2 0 0 1 2.8 0l.9.9a2 2 0 0 1 0 2.8l-11 11L4 20Zm10.6-14.2 3.7 3.7M5.3 15l3.7 3.7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <template v-else><span>下班 {{ currentWorkEnd }}</span><span aria-hidden="true">✎</span></template>
          </button>

        </div>
      </div>
      <div v-if="illustratedStatus" class="slack-hero">
        <div class="slack-hero-copy">
          <div class="slack-time-value">{{ heroHeadline }}</div>
          <div v-if="heroDetail" class="slack-hero-detail">{{ heroDetail }}</div>
        </div>
        <WorkdayCat :pose="illustratedStatus" />
      </div>
      <template v-else>
        <div class="slack-state-line">
          <div class="slack-time-value">{{ offWork.headline }}</div>
        </div>
        <div v-if="offWork.subtext" class="slack-subtext">
          <span class="slack-status">{{ offWork.badge }}</span><span>{{ offWork.subtext }}</span>
        </div>
      </template>
      <div v-if="offWork.status === 'working'" class="slack-progress-track">
        <div
          class="slack-progress-bar"
          :style="{ width: `${offWork.progress}%` }"
        />
      </div>
    </div>

    <div class="slack-metrics">
      <div class="metric-card">
        <div class="metric-label">
          {{ payday.isToday ? '发薪日' : '距发薪日' }}

        </div>
        <div class="metric-value">
          <template v-if="payday.isToday">
            今天发薪
          </template>
          <template v-else>
            {{ payday.daysLeft }}<span class="metric-unit">天</span>
          </template>
        </div>
        <div class="metric-foot">
          {{ payday.dateText }}
          <span v-if="payday.adjustedNote" class="metric-tag"> · {{ payday.adjustedNote }}</span>
        </div>
        <button
          ref="paydayButton"
          type="button"
          class="slack-edit payday-edit"
          aria-label="修改发薪日"
          aria-haspopup="dialog"
          @click.stop="openEditor('paydayDay')"
          @pointerdown.stop
          @mousedown.stop
          @touchstart.stop
        ><span>每月 {{ currentPayday }} 日</span><span aria-hidden="true">✎</span></button>
      </div>

      <div class="metric-card">
        <div class="metric-label">
          {{ holiday.covered ? (holiday.inHoliday ? holiday.name : `距${holiday.name}假期`) : '下个假期' }}
        </div>
        <div class="metric-value" :class="{ 'is-notice': !holiday.covered }">
          <template v-if="!holiday.covered">
            待更新
          </template>
          <template v-else-if="holiday.inHoliday">
            放假中
          </template>
          <template v-else>
            {{ holiday.daysLeft }}<span class="metric-unit">天</span>
          </template>
        </div>
        <div class="metric-foot">
          {{ holiday.covered ? `${holiday.dateText} · ${holiday.notice}` : holiday.notice }}
        </div>
      </div>
    </div>

    <Teleport to="body">
      <dialog ref="editor" class="work-end-editor" :aria-label="editorKind === 'workEnd' ? '编辑下班时间' : '编辑发薪日'" @close="restoreEditorFocus">
        <form class="work-end-form" @submit.prevent="saveEditor">
          <label v-if="editorKind === 'workEnd'">
            <span>下班时间</span>
            <input v-model="draftWorkEnd" type="time" step="60" required autofocus>
          </label>
          <label v-else>
            <span>每月发薪日</span>
            <input v-model="draftPayday" type="number" aria-label="每月发薪日" min="1" max="31" step="1" inputmode="numeric" required autofocus>
          </label>
          <small v-if="editorKind === 'paydayDay'">输入 1–31；当月没有这一天时按月末计算。</small>
          <div class="work-end-actions">
            <button type="button" class="btn" @click="editor?.close()">取消</button>
            <button type="submit" class="btn btn-primary">保存</button>
          </div>
        </form>
      </dialog>
    </Teleport>
  </div>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useStore } from '@/store'
import WorkdayCat from './WorkdayCat.vue'
import {
  calcNextHoliday,
  calcOffWorkState,
  calcPaydayCountdown,
  type RestMode
} from './holidays'

const WORK_ACTIVITY_LABELS = {
  morning: '开工啦',
  afternoon: '伸个懒腰',
  wrapup: '快下班啦'
} as const

export default defineComponent({
  name: 'SlackCountdown',
  components: { WorkdayCat },
  props: {
    element: {
      type: Object,
      default: () => ({})
    },
    componentSetting: {
      type: Object,
      required: true
    }
  },
  setup(props) {
    const store = useStore()
    const now = ref(new Date())
    let timer: number | undefined

    onMounted(() => {
      timer = window.setInterval(() => {
        now.value = new Date()
      }, 1000)
    })

    onUnmounted(() => {
      if (timer) window.clearInterval(timer)
    })

    const currentWorkEnd = computed(() => props.componentSetting.workEnd || '18:00')
    const currentPayday = computed(() => {
      const value = Number(props.componentSetting.paydayDay) || 15
      return Math.min(31, Math.max(1, Math.floor(value)))
    })
    const timePill = ref<HTMLButtonElement>()
    const paydayButton = ref<HTMLButtonElement>()
    const editor = ref<HTMLDialogElement>()
    const editorKind = ref<'workEnd' | 'paydayDay'>('workEnd')
    const draftWorkEnd = ref('')
    const draftPayday = ref<number | string>('')

    const openEditor = async (kind: 'workEnd' | 'paydayDay') => {
      if (!props.element?.i || !editor.value || editor.value.open) return
      editorKind.value = kind
      draftWorkEnd.value = currentWorkEnd.value
      draftPayday.value = currentPayday.value
      await nextTick()
      if (editor.value && !editor.value.open) editor.value.showModal()
    }

    const restoreEditorFocus = () => {
      const trigger = editorKind.value === 'workEnd' ? timePill.value : paydayButton.value
      trigger?.focus()
    }

    const saveEditor = () => {
      if (!props.element?.i) return
      const kind = editorKind.value
      const paydayValue = Number(draftPayday.value)
      const value = kind === 'workEnd' ? draftWorkEnd.value : paydayValue
      if (kind === 'workEnd' && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draftWorkEnd.value)) return
      if (kind === 'paydayDay' && (!Number.isInteger(paydayValue) || paydayValue < 1 || paydayValue > 31)) return
      const nextElement = JSON.parse(JSON.stringify(props.element))
      nextElement.componentSetting = { ...nextElement.componentSetting, [kind]: value }
      store.editComponent(nextElement)
      editor.value?.close()
    }

    const restMode = computed<RestMode>(() =>
      props.componentSetting.restMode === 'single' ? 'single' : 'double'
    )

    const offWork = computed(() =>
      calcOffWorkState(
        now.value,
        props.componentSetting.workStart || '09:00',
        currentWorkEnd.value,
        restMode.value
      )
    )

    const illustratedStatus = computed(() => {
      const { status, activity } = offWork.value
      if (activity) return activity
      return status === 'before' || status === 'commute' || status === 'done' ? status : null
    })
    const heroHeadline = computed(() => {
      const { activity, headline } = offWork.value
      return activity ? WORK_ACTIVITY_LABELS[activity] : headline
    })
    const heroDetail = computed(() =>
      offWork.value.activity ? offWork.value.headline : offWork.value.subtext
    )

    const payday = computed(() =>
      calcPaydayCountdown(
        now.value,
        currentPayday.value,
        props.componentSetting.advanceOnRest !== false,
        restMode.value
      )
    )

    const holiday = computed(() => calcNextHoliday(now.value))

    return {
      currentWorkEnd,
      currentPayday,
      timePill,
      paydayButton,
      editor,
      editorKind,
      draftWorkEnd,
      draftPayday,
      openEditor,
      restoreEditorFocus,
      saveEditor,
      offWork,
      illustratedStatus,
      heroHeadline,
      heroDetail,
      payday,
      holiday
    }
  }
})
</script>

<style lang="scss" scoped>
.slack-countdown-wrapper {
  position: relative;
  width: 100%;
  height: 100%;
  padding: var(--slack-padding, 18px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  overflow: auto;
}

.slack-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}

.slack-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.slack-title {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.03em;
  opacity: 0.9;
  white-space: nowrap;
  flex-shrink: 0;
}

.slack-edit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 32px;
  padding: 3px 6px;
  border: 0;
  border-bottom: 1px solid currentColor;
  border-radius: 4px 4px 0 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  white-space: nowrap;

  &:hover { background: color-mix(in srgb, currentColor 14%, transparent); }
  &:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
}

.payday-edit { margin-top: 4px; min-height: 38px; padding-inline: 2px; }
@media (pointer: coarse) { .slack-edit { min-height: 44px; } }

.work-end-editor {
  box-sizing: border-box;
  width: min(320px, calc(100vw - 32px));
  padding: 20px;
  color: #0f172a;
  background: #fff;
  border: 1px solid #dbe4ef;
  border-radius: 14px;

  &::backdrop { background: rgba(15, 23, 42, 0.48); }
}

.work-end-form label {
  display: grid;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;

  input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 6px 10px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #fff;
    color: #0f172a;
    font: inherit;
    font-size: 16px;
  }
}

.work-end-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;

  .btn { min-height: 44px; }
}

.slack-status { font-weight: 600; }

.slack-state-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  margin-top: 6px;
}

.slack-time-value {
  font-size: clamp(24px, 2.6vw, 32px);
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  overflow-wrap: anywhere;
}

.slack-main.is-illustrated {
  position: relative;

  .slack-header {
    position: absolute;
    inset: 0 0 auto auto;
    z-index: 1;
  }

  .slack-hero {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
    align-items: center;
    gap: 8px;
    min-height: 96px;
    padding-inline-end: 42px;
  }

  .slack-time-value {
    font-size: clamp(22px, 3.3vw, 42px);
    font-weight: 800;
  }

  .slack-hero-detail {
    margin-top: 5px;
    font-size: clamp(14px, 1.55vw, 21px);
    font-variant-numeric: tabular-nums;
    opacity: .88;
  }

  .slack-workday-cat {
    width: 100%;
    height: clamp(82px, 8vw, 106px);
    background: radial-gradient(ellipse at 54% 56%, rgba(247, 206, 147, .14), transparent 72%);
  }

  .slack-edit {
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    border: 1px solid color-mix(in srgb, currentColor 23%, transparent);
    border-radius: 50%;
    font-size: 14px;
    line-height: 1;
  }
}

.slack-subtext {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 8px;
  margin-top: 6px;
  font-size: 12px;
  opacity: 0.85;
}

.slack-progress-track {
  margin-top: 12px;
  width: 100%;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.12);
  overflow: hidden;
}

.slack-progress-bar {
  height: 100%;
  border-radius: 999px;
  background: #7dd3fc;
  transition: width 0.6s ease;
}

.slack-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, currentColor 26%, transparent);
}

.metric-card {
  min-width: 0;
  padding-inline-end: 8px;
}

.metric-card + .metric-card {
  padding-inline: 12px 0;
  border-inline-start: 1px solid color-mix(in srgb, currentColor 26%, transparent);
}

.metric-label {
  font-size: 12px;
  opacity: 0.84;
}

.metric-tag { font-size: inherit; }

.metric-value {
  margin-top: 4px;
  font-size: 19px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  white-space: nowrap;

  &.is-notice {
    font-size: 15px;
    opacity: 0.9;
  }
}

.metric-unit {
  font-size: 12px;
  font-weight: 500;
  margin-left: 3px;
  opacity: 0.8;
}

.metric-foot {
  margin-top: 3px;
  font-size: 11px;
  opacity: 0.72;
  overflow-wrap: anywhere;
}
@media (prefers-reduced-motion: reduce) { .slack-progress-bar { transition: none; } }
</style>
