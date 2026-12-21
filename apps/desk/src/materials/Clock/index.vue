<template>
  <div
    class="wrapper material-clock"
    :class="{ 'life-host': canPromote }"
    :style="{
      color: componentSetting.textColor || '#f8fafc',
      padding: (componentSetting.padding ?? 0) + 'px',
      fontFamily: componentSetting.fontFamily,
      ...positionCSS
    }"
  >
    <div class="clock-stack" :class="{ 'with-weather': showWeather }">
      <div class="clock-face">
        <div
          class="clock-digits"
          :style="{
            fontSize: (componentSetting.textFontSize || 82) + 'px',
            textShadow: componentSetting.textShadow,
            ...textHollowStyle
          }"
        >
          {{ now }}
        </div>
        <ClockTimeZone
          v-if="element?.i === 'pl-clock'"
          :epoch="minute"
          :align-end="[3, 6, 9].includes(componentSetting.position)"
        />
      </div>
      <div class="clock-meta">
        <span>{{ dateLabel }}</span>
        <span class="clock-sep" aria-hidden="true">·</span>
        <span>{{ greeting }}</span>
      </div>
      <!-- 只接入首页主时钟；编辑布局或绑定整块动作时保留原有操作。 -->
      <ClockWeather
        v-if="showWeather"
        :class="{
          'align-start': [1, 4, 7].includes(componentSetting.position),
          'align-end': [3, 6, 9].includes(componentSetting.position)
        }"
      />
      <DeskLifePack v-if="canPromote" />
    </div>
  </div>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, onUnmounted, ref, computed, watch } from 'vue'
import { mapPosition } from '@/plugins/position-selector'
import { useStore } from '@/store'
import DeskLifePack from '@/parallellines/components/DeskLifePack.vue'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export default defineComponent({
  name: 'Clock',
  components: {
    DeskLifePack,
    ClockWeather: defineAsyncComponent(() => import('./ClockWeather.vue')),
    ClockTimeZone: defineAsyncComponent(() => import('./ClockTimeZone.vue'))
  },
  props: {
    element: Object,
    componentSetting: {
      type: Object,
      required: true
    }
  },
  setup(props) {
    const store = useStore()
    // 时钟辅助操作避开编辑及整块点击动作；左侧推广只借用居中布局的留白。
    const showWeather = computed(() => props.element?.i === 'pl-clock' && store.isLock
      && props.element?.actionSetting?.actionType !== 1)
    const canPromote = computed(() => showWeather.value && props.componentSetting.position === 5)
    const now = ref('')
    const dateLabel = ref('')
    const greeting = ref('')
    const minute = ref(0)

    function syncTime() {
      const d = new Date()
      // 时差面板共享主时钟的刷新，不另起定时器；到分钟改变时再更新。
      minute.value = Math.floor(d.getTime() / 60_000) * 60_000
      const h = d.getHours()
      const m = d.getMinutes()
      now.value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
      dateLabel.value = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`
      if (h < 6) greeting.value = '夜深了'
      else if (h < 12) greeting.value = '上午好'
      else if (h < 14) greeting.value = '中午好'
      else if (h < 18) greeting.value = '下午好'
      else greeting.value = '晚上好'
    }

    let timer: number
    function init() {
      syncTime()
      timer = window.setInterval(syncTime, props.componentSetting?.duration || 5000)
    }

    init()
    watch(() => props.componentSetting.duration, () => {
      window.clearInterval(timer)
      init()
    })

    onUnmounted(() => {
      window.clearInterval(timer)
    })

    const positionCSS = computed(() => mapPosition(props.componentSetting.position))
    const textHollowStyle = computed(() => props.componentSetting.textHollow ? {
      '-webkit-text-fill-color': props.componentSetting.textHollowBg,
      '-webkit-text-stroke': `${props.componentSetting.textHollowBorder}px ${props.componentSetting.textColor}`
    } : {})

    return {
      canPromote,
      showWeather,
      now,
      minute,
      dateLabel,
      greeting,
      positionCSS,
      textHollowStyle
    }
  }
})
</script>
<style lang="scss" scoped>
.wrapper {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  user-select: none;
}

.life-host {
  container-type: inline-size;
}

.clock-stack {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.clock-face {
  position: relative;
}

// 为天气按钮预留点击空间，避免下一个组件的编辑栏遮住下沿。
.clock-stack.with-weather { margin-bottom: 36px; }
.compact-flow-wrapper .clock-stack.with-weather { margin-bottom: 32px; }

.clock-digits {
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}

.clock-meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: clamp(13px, 1.3vw, 15px);
  font-weight: 500;
  letter-spacing: 0.04em;
  opacity: 0.78;
  text-shadow: 0 2px 12px rgba(15, 23, 42, 0.45);
}

.clock-sep {
  opacity: 0.55;
}
</style>
