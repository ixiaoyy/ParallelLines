<template>
  <section class="search-weather" aria-label="天气结果" @click.stop>
    <div v-if="loading" role="status">正在查询 {{ request.city }} 的天气…</div>
    <template v-else-if="result?.kind === 'forecast'">
      <div class="weather-heading">
        <strong>{{ result.city.name }} · {{ offsetLabel }}天气</strong>
        <span v-if="cityRegion(result.city)">{{ cityRegion(result.city) }}</span>
        <span>{{ result.day.date }}（当地日期）</span>
      </div>
      <p class="weather-details">
        <span>{{ result.label }}</span>
        <span v-if="result.day.low !== null || result.day.high !== null">
          {{ temperature(result.day.low) }} / {{ temperature(result.day.high) }}
        </span>
        <span v-if="result.day.precipitationProbability !== null">最高降水概率 {{ result.day.precipitationProbability }}%</span>
      </p>
      <div class="weather-attribution">
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>
        <span>获取于 {{ formattedTime }}</span>
      </div>
      <details v-if="result.alternatives?.length" class="weather-alternatives">
        <summary>其他同名地点</summary>
        <ul class="weather-choices">
          <li v-for="city in result.alternatives" :key="city.id">
            <button type="button" @click="run(city)">
              {{ city.name }}<span v-if="cityRegion(city)"> · {{ cityRegion(city) }}</span>
            </button>
          </li>
        </ul>
      </details>
    </template>
    <template v-else-if="result?.kind === 'choices'">
      <div role="status">请确认要查的地点</div>
      <ul class="weather-choices">
        <li v-for="city in result.cities" :key="city.id">
          <button type="button" @click="run(city)">
            {{ city.name }}<span v-if="cityRegion(city)"> · {{ cityRegion(city) }}</span>
          </button>
        </li>
      </ul>
    </template>
    <div v-else-if="result?.kind === 'notFound'" role="status">
      没有找到「{{ request.city }}」，请核对城市名称，或使用原搜索。
    </div>
    <div v-else-if="result?.kind === 'unavailable' || error" role="status">
      {{ error || '该日期没有可用的天气预报。' }}
      <button type="button" class="weather-retry" @click="run(lastCity)">重试</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount } from 'vue'
import { cityRegion, weatherErrorText } from '../WeatherCard/weather'
import type { WeatherCity } from '../WeatherCard/weather'
import { resolveSearchWeather } from './searchWeather'
import type { SearchWeatherQuery, SearchWeatherResult } from './searchWeather'

const props = defineProps<{ request: SearchWeatherQuery }>()
const result = shallowRef<SearchWeatherResult>()
const loading = ref(false)
const error = ref('')
let active: AbortController | undefined
let lastCity: WeatherCity | undefined
const offsetLabel = computed(() => ['今天', '明天', '后天'][props.request.offset])
const formattedTime = computed(() => {
  if (result.value?.kind !== 'forecast') return ''
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hour12: false }).format(result.value.fetchedAt)
})

function temperature(value: number | null) {
  return value === null ? '—' : `${value}°C`
}

async function run(city?: WeatherCity) {
  active?.abort()
  const controller = new AbortController()
  active = controller
  lastCity = city
  loading.value = true
  error.value = ''
  result.value = undefined
  try {
    const value = await resolveSearchWeather(props.request, controller.signal, city)
    if (active === controller && !controller.signal.aborted) result.value = value
  } catch (failure) {
    if (active === controller && !controller.signal.aborted) error.value = weatherErrorText(failure)
  } finally {
    if (active === controller) {
      active = undefined
      loading.value = false
    }
  }
}

watch(() => props.request, () => void run(), { immediate: true })
onBeforeUnmount(() => active?.abort())
</script>

<style scoped>
.search-weather {
  border: 1px solid var(--el-border-color-lighter, #dce1ea);
  background: var(--el-fill-color-blank, #fff);
  color: var(--el-text-color-primary, #273247);
  padding: 10px 12px;
  border-radius: 10px;
  line-height: 1.5;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.weather-heading, .weather-details, .weather-attribution {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 10px;
  row-gap: 2px;
}
.weather-heading span, .weather-attribution {
  color: var(--el-text-color-secondary, #59667b);
  font-size: 12px;
}
.weather-details { margin: 3px 0; }
.weather-attribution a { color: var(--el-color-primary, #2e56ad); }
.weather-alternatives { margin-top: 5px; }
.weather-alternatives summary { cursor: pointer; color: var(--el-color-primary, #2e56ad); }
.weather-choices { list-style: none; margin: 4px 0 0; padding: 0; }
.weather-choices button, .weather-retry {
  display: block;
  min-height: 44px;
  max-width: 100%;
  text-align: left;
  color: var(--el-color-primary, #2e56ad);
  background: none;
  border: 0;
  cursor: pointer;
  padding: 3px 4px;
}
.weather-choices button:hover, .weather-retry:hover { text-decoration: underline; }
</style>
