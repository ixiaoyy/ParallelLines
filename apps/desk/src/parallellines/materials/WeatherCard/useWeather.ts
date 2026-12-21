import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import {
  cityRegion, loadWeatherForecast, searchWeatherCities, weatherCityKey, weatherCondition,
  weatherErrorText, type WeatherCity, type WeatherForecast
} from './weather'

/** 组件独立管理刷新和取消，底层仍合并同城请求。主时钟未定位时不查默认城市。 */
export function useWeatherForecast(city: Readonly<Ref<WeatherCity | undefined>>) {
  const forecast = ref<WeatherForecast>()
  const forecastLoading = ref(false)
  const forecastError = ref('')
  const currentCondition = computed(() => weatherCondition(forecast.value?.code ?? null))
  const upcoming = computed(() =>
    (forecast.value?.upcoming ?? []).map(day => ({ ...day, condition: weatherCondition(day.code) }))
  )

  let forecastRequest: AbortController | undefined
  let refreshTimer: ReturnType<typeof setTimeout> | undefined

  /** 刷新当前城市，切换时取消旧观察，并且只允许当前请求回填卡片。 */
  async function refreshForecast() {
    clearTimeout(refreshTimer)
    forecastRequest?.abort()
    // 账号切换时先清空旧城市的展示，再等待新账号独立解析。
    forecast.value = undefined
    forecastLoading.value = !!city.value
    forecastError.value = ''
    if (!city.value) return
    const controller = new AbortController()
    forecastRequest = controller

    try {
      const result = await loadWeatherForecast(city.value, controller.signal)
      if (controller.signal.aborted) return
      forecast.value = result
      // 前台仅在缓存过期后更新，隐藏期间等页面再次可见再请求。
      refreshTimer = setTimeout(refreshWhenVisible, Math.max(0, result.expiresAt - Date.now()))
    } catch (error) {
      if (!controller.signal.aborted) forecastError.value = weatherErrorText(error)
    } finally {
      if (forecastRequest === controller) {
        forecastRequest = undefined
        forecastLoading.value = false
      }
    }
  }

  /** 重新回到标签页时才刷新已经过期的预报；网络错误由重试按钮处理。 */
  function refreshWhenVisible() {
    if (document.visibilityState !== 'visible' || !forecast.value) return
    if (Date.now() >= forecast.value.expiresAt) {
      void refreshForecast()
    }
  }

  onMounted(() => {
    document.addEventListener('visibilitychange', refreshWhenVisible)
  })

  watch(() => city.value && weatherCityKey(city.value), refreshForecast, { immediate: true })

  onUnmounted(() => {
    forecastRequest?.abort()
    clearTimeout(refreshTimer)
    document.removeEventListener('visibilitychange', refreshWhenVisible)
  })

  return { forecast, forecastLoading, forecastError, currentCondition, upcoming, refreshForecast }
}

/** 供天气卡和主时钟复用的手动搜索状态，选中后的偏好归各入口单独维护。 */
export function useWeatherSearch() {
  const searchQuery = ref('')
  const searchLoading = ref(false)
  const searchError = ref('')
  const searchRetry = ref(false)
  const searchResults = ref<WeatherCity[]>([])
  const searchInput = ref<HTMLInputElement>()
  let searchRequest: AbortController | undefined

  const searchOptions = computed(() => {
    const results = searchResults.value.map(result => ({ result, region: cityRegion(result) }))
    return results.map(item => {
      const { result, region } = item
      // 寻址结果若连地区层级也重复，用坐标区分具体地点。
      const duplicate = results.some(other => other !== item && other.result.name === result.name && other.region === region)
      return duplicate ? { result, region: [region, [result.latitude, result.longitude].join(', ')].filter(Boolean).join(' · ') } : item
    })
  })

  /** 修改输入或关闭搜索时取消旧请求，不重新提交未完成的输入。 */
  function clearSearchResults() {
    searchRequest?.abort()
    searchRequest = undefined
    searchLoading.value = false
    searchError.value = ''
    searchRetry.value = false
    searchResults.value = []
  }

  /** 仅在显式提交或重试时请求地点，不随用户的每次按键调用服务。 */
  async function runSearch() {
    if (searchLoading.value) return
    clearSearchResults()
    const query = searchQuery.value.trim()
    if (Array.from(query).length < 2) {
      searchError.value = '请输入至少两个字符的城市名。'
      searchInput.value?.focus()
      return
    }

    const controller = new AbortController()
    searchRequest = controller
    searchLoading.value = true
    try {
      const results = await searchWeatherCities(query, controller.signal)
      if (controller.signal.aborted) return
      searchResults.value = results
      if (!results.length) {
        searchError.value = '没有找到这个城市，试试完整地名。'
        searchRetry.value = true
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        searchError.value = weatherErrorText(error)
        searchRetry.value = true
      }
    } finally {
      if (searchRequest === controller) {
        searchRequest = undefined
        searchLoading.value = false
      }
    }
  }

  onUnmounted(() => searchRequest?.abort())
  return {
    searchQuery, searchLoading, searchError, searchRetry, searchInput,
    searchOptions, clearSearchResults, runSearch
  }
}

/** 气温统一显示摄氏整数，缺失项保留破折号。 */
export function temperatureText(value: number | null, unit = '°') {
  return value === null ? '—' : String(Math.round(value)).replace(/^-/, '−') + unit
}

/** 格式化城市当地日期，不经过浏览器的本地时区。 */
export function shortDate(date: string) {
  const [, month, day] = date.split('-')
  return Number(month) + '/' + Number(day)
}
