<template>
  <button
    ref="trigger" type="button" class="clock-weather" :class="$attrs.class" aria-haspopup="dialog"
    :aria-expanded="opened" title="查看天气预报或切换城市"
    @mousedown.stop @touchstart.stop @click.stop="openPanel"
  >
    <span v-if="city" class="city-name">{{ city.name }}</span>
    <template v-if="forecast">
      <WeatherIcon :kind="currentCondition.icon" />
      <strong>{{ temperatureText(forecast.temperature, '°C') }}</strong>
      {{ currentCondition.label }}
      <span class="range">{{ temperatureText(forecast.today.low) }} / {{ temperatureText(forecast.today.high) }}</span>
    </template>
    <template v-else>{{ summary }}</template>
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="m3 6 5 5 5-5" stroke="currentColor" stroke-width="1.6" />
    </svg>
  </button>

  <Teleport to="body">
    <dialog
      ref="panel" class="weather-panel" aria-label="城市天气" @click.self="dismissOutside"
      @close="afterClose" @keydown.esc.stop="escapePanel"
    >
      <header>
        <h2>{{ choosing ? '切换城市' : city?.name || '城市天气' }}</h2>
        <button v-if="!choosing" ref="switcher" type="button" :disabled="syncBusy" @click="showSearch">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M3 7h17l-4-4M21 17H4l4 4" stroke="currentColor" stroke-width="1.7" />
          </svg>
          切换城市
        </button>
        <button v-else-if="city" type="button" @click="showDetails">返回预报</button>
        <button class="dismiss" type="button" aria-label="关闭天气" @click="panel?.close()">
          <Icon name="close" :size="18" />
        </button>
      </header>

      <form v-if="choosing" @submit.prevent="runSearch">
        <input
          ref="searchInput" v-model="searchQuery" type="search" placeholder="输入城市名，如杭州"
          aria-label="搜索城市" autocomplete="off" maxlength="64" @input="clearSearchResults"
        >
        <button type="submit" :disabled="searchLoading">{{ searchLoading ? '搜索中…' : '搜索' }}</button>
      </form>
      <div class="locate">
        <button type="button" :disabled="locating || syncBusy" @click="relocate(true)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="m3 10 18-7-7 18-2-9-9-2Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
          </svg>
          {{ locating ? '定位中…' : '重新定位' }}
        </button>
        <span>需浏览器授权</span>
        <button v-if="choosing && (fixed || !city)" type="button" :disabled="locating || syncBusy" @click="relocate(false)">
          {{ fixed ? '恢复自动选城' : '重试自动选城' }}
        </button>
      </div>
      <p v-if="locationError" role="alert">{{ locationError }}</p>
      <p v-if="saveWarning" role="status">{{ saveWarning }}</p>

      <template v-if="choosing">
        <p v-if="searchError" role="alert">{{ searchError }}</p>
        <div v-if="searchOptions.length" class="results">
          <button v-for="{ result, region } in searchOptions" :key="result.id" type="button" :disabled="syncBusy" @click="choose(result)">
            {{ result.name }} <small>{{ region }}</small>
          </button>
        </div>
      </template>
      <p v-else-if="forecastLoading" role="status">正在获取天气…</p>
      <div v-else-if="forecastError" class="failure" role="alert">
        {{ forecastError }} <button type="button" @click="refreshForecast">重试</button>
      </div>
      <template v-else-if="forecast">
        <dl class="metrics">
          <div><dt>体感温度</dt><dd>{{ temperatureText(forecast.apparentTemperature, '°C') }}</dd></div>
          <div><dt>相对湿度</dt><dd>{{ percent(forecast.humidity) }}</dd></div>
          <div><dt>今日降水概率</dt><dd>{{ percent(forecast.today.precipitationProbability) }}</dd></div>
        </dl>
        <h3>未来 3 天</h3>
        <div v-for="(day, index) in upcoming" :key="day.date" class="day">
          <span>{{ index ? weekday(day.date) : '明天' }}</span>
          <time :datetime="day.date">{{ shortDate(day.date) }}</time>
          <WeatherIcon :kind="day.condition.icon" />
          <span>{{ day.condition.label }}</span>
          <span class="low">{{ temperatureText(day.low) }}</span>
          <div class="track" aria-hidden="true"><i v-if="day.low !== null && day.high !== null" :style="bar(day.low, day.high)" /></div>
          <span class="high">{{ temperatureText(day.high) }}</span>
        </div>
      </template>
      <section v-if="account || syncBusy || syncError" class="city-sync" aria-label="账号城市偏好">
        <div v-if="syncError" class="sync-row" role="alert">
          <span>{{ syncError }}</span>
          <button type="button" :disabled="syncBusy" @click="reload">重新读取</button>
        </div>
        <div v-if="syncBusy" class="sync-row" role="status">正在同步账号城市…</div>
        <template v-else-if="account">
          <div v-if="confirmClear" class="sync-row">
            <span>清除本机和账号城市？同步将关闭，本机恢复自动选城。</span>
            <button type="button" @click="confirmClear = false">取消</button>
            <button type="button" @click="clearCity">确认清除</button>
          </div>
          <template v-else>
            <div class="sync-row">
              <span>同步城市到账号</span>
              <button v-if="synced || fixed" type="button" class="clear-city" :disabled="locating" @click="confirmClear = true">清除城市</button>
              <button
                type="button" role="switch" class="sync-toggle" aria-label="同步城市到账号"
                :aria-checked="synced" :disabled="locating || (!synced && (!city || !!syncError))"
                @click="saveAccount(synced ? 'off' : 'save')"
              ><i /></button>
            </div>
            <small>{{ synced ? '仅自己可见。关闭会删除账号城市，保留本机选择。' : '跨设备同步天气和本地内容所用的城市，仅自己可见。' }}</small>
          </template>
        </template>
      </section>
      <footer>
        <span v-if="forecast && !choosing">{{ updated }} 更新</span>
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>
        <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </footer>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import WeatherIcon from '@/parallellines/materials/WeatherCard/WeatherIcon.vue'
import type { WeatherCity } from '@/parallellines/materials/WeatherCard/weather'
import { shortDate, temperatureText, useWeatherForecast, useWeatherSearch } from '@/parallellines/materials/WeatherCard/useWeather'
import { useClockCity } from './useClockCity'

defineOptions({ inheritAttrs: false })

const {
  city, fixed, locating, locationError, saveWarning, selectCity, locate, cancelLocation,
  account, synced, syncBusy, syncError, reload, saveAccount, sessionVersion
} = useClockCity()
const { forecast, forecastLoading, forecastError, currentCondition, upcoming, refreshForecast } = useWeatherForecast(city)
const { searchInput, searchQuery, searchLoading, searchError, searchOptions, runSearch, clearSearchResults } = useWeatherSearch()
const trigger = ref<HTMLButtonElement>()
const panel = ref<HTMLDialogElement>()
const switcher = ref<HTMLButtonElement>()
const opened = ref(false)
const choosing = ref(false)
const confirmClear = ref(false)
// 不把上一账号的搜索输入或确认状态留给下一账号。
watch(sessionVersion, () => panel.value?.close(), { flush: 'sync' })
const summary = computed(() => {
  if (forecastError.value) return '天气暂不可用'
  if (!city.value && account.value?.city && syncError.value) return account.value.city.city_name + ' · 暂时无法读取'
  if (city.value) return '正在获取天气…'
  return locating.value || syncBusy.value ? '正在定位…' : '选择城市查看天气'
})
const updated = computed(() => forecast.value && new Date(forecast.value.fetchedAt)
  .toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }))

/** 百分数保留真实的 0；上游缺项不显示为零。 */
function percent(value: number | null) {
  return value === null ? '—' : Math.round(value) + '%'
}

/** 日期已按目标城市换日，直接取日历上的星期。 */
function weekday(date: string) {
  return '周' + '日一二三四五六'[new Date(date).getUTCDay()]
}

/** 三天使用同一温度标尺，缺失的区间不画，等温用短线。 */
function bar(low: number, high: number) {
  const points = upcoming.value.flatMap(day => [day.low, day.high]).filter((n): n is number => n !== null)
  const start = Math.min(...points) - 1
  const span = Math.max(...points) + 1 - start
  return { marginLeft: (low - start) / span * 100 + '%', width: Math.max(0, high - low) / span * 100 + '%' }
}

/** 搜索与授权互斥，防止迟到的结果覆盖用户输入。 */
async function showSearch() {
  cancelLocation()
  choosing.value = true
  await nextTick()
  searchInput.value?.focus()
}

/** 取消搜索并回到当前城市；仅保留已确认的选择。 */
async function showDetails() {
  cancelLocation()
  clearSearchResults()
  searchQuery.value = ''
  choosing.value = false
  await nextTick()
  switcher.value?.focus()
}

/** 手选结果覆盖当前请求，偏好只写本机。 */
function choose(result: WeatherCity) {
  selectCity(result)
  void showDetails()
}

/** 清除是单独确认的操作；成功后按未固定城市的方式展示天气。 */
async function clearCity() {
  confirmClear.value = false
  await saveAccount('clear')
  if (opened.value && !syncError.value && !synced.value) panel.value?.close()
}

/** 重新定位失败时保留上次城市和可用预报。 */
async function relocate(browser: boolean) {
  const matched = await locate(browser)
  if (matched && opened.value && choosing.value) void showDetails()
}

/** 以摘要下沿为锚点，上下空间不足时限制高度，在面板内滚动。 */
function positionPanel() {
  const dialog = panel.value
  if (!trigger.value || !dialog?.open) return
  const box = trigger.value.getBoundingClientRect()
  const left = box.left + (box.width - dialog.offsetWidth) / 2
  dialog.style.left = Math.max(12, Math.min(left, document.documentElement.clientWidth - dialog.offsetWidth - 12)) + 'px'
  const top = Math.max(12, Math.min(box.bottom + 4, innerHeight - dialog.offsetHeight - 12))
  dialog.style.top = top + 'px'
  // 高度不够时面板会上移，淡化整个摘要而非只遮挡文字的下半行。
  dialog.style.setProperty('--weather-anchor', (top < box.bottom ? box.top - 45 : box.bottom) + 'px')
}

let observer: ResizeObserver | undefined

/** 复用时差工具的原生对话框交互，只有展开时才监听布局变化。 */
async function openPanel() {
  if (opened.value || !panel.value) return
  opened.value = true
  choosing.value = !city.value && !locating.value && !syncBusy.value
  await nextTick()
  if (!panel.value) return
  panel.value.showModal()
  positionPanel()
  observer = new ResizeObserver(positionPanel)
  observer.observe(panel.value)
  window.addEventListener('resize', positionPanel)
  if (choosing.value) searchInput.value?.focus()
}

/** 点击面板空白不关闭；仅在实际边界外收起。 */
function dismissOutside(event: MouseEvent) {
  const box = panel.value?.getBoundingClientRect()
  if (box && (event.clientX < box.left || event.clientX > box.right ||
    event.clientY < box.top || event.clientY > box.bottom)) panel.value?.close()
}

/** 搜索框有内容时浏览器会先清空输入；统一用 Escape 收起，输入法选词时除外。 */
function escapePanel(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  panel.value?.close()
}

/** 关闭及卸载时均解绑浮层布局监听。 */
function stopObserving() {
  observer?.disconnect()
  window.removeEventListener('resize', positionPanel)
}

/** 关窗后不接受本次选城的迟到结果，焦点回到摘要。 */
function afterClose() {
  stopObserving()
  opened.value = false
  confirmClear.value = false
  if (city.value || choosing.value) cancelLocation()
  clearSearchResults()
  searchQuery.value = ''
  trigger.value?.focus()
}

onUnmounted(stopObserving)
</script>

<style scoped lang="scss" src="./ClockWeather.scss"></style>
