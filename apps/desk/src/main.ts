import { createApp } from 'vue'
import VueGridLayout from 'vue-grid-layout'
import { i18n } from '@/lang'
import App from './App.vue'
import store from './store'
import '@/assets/element-modules.scss'
import '@/assets/global.scss'
import '@/parallellines/bonjourr-theme.scss'
import {
  ElRadioGroup,
  ElRadio,
  ElInput,
  ElOption,
  ElSelect,
  ElForm,
  ElFormItem,
  ElInputNumber,
  ElIcon,
  ElSwitch,
  ElTooltip,
  ElAlert,
  ElCheckbox,
  ElImage,
  ElTabs,
  ElTabPane
} from 'element-plus'
import EasyDialog from '@/components/Global/EasyDialog.vue'
import Icon from '@/components/Tools/Icon.vue'

// 非Edge滚动条重置
if (!window.navigator.userAgent.includes('Edg/')) {
  document.body.classList.add('scrollbar1')
}

const init = () => {
  const app = createApp(App)
  app.use(store)
  app.use(i18n)

  const components = [
    ElRadioGroup,
    ElRadio,
    ElInput,
    ElOption,
    ElSelect,
    ElForm,
    ElFormItem,
    ElInputNumber,
    ElIcon,
    ElSwitch,
    ElTooltip,
    ElAlert,
    ElCheckbox,
    ElImage,
    ElTabs,
    ElTabPane,
  ]
  components.forEach((component) => {
    app.use(component)
  })
  app.use(VueGridLayout)
  app.component('EasyDialog', EasyDialog)
  app.component('Icon', Icon)

  const globalLoading = document.querySelector('#globalLoading')
  if (globalLoading) {
    globalLoading.parentNode?.removeChild(globalLoading)
  }
  app.mount('#app')
}

init()

if (import.meta.env.VITE_UMAMI_ANALYTICS_ENABLED === 'true' && location.origin === 'https://pingxingxian.space') {
  const scheduleAnalytics = () => {
    // 只在工作台公开入口加载一次，页面跳转后不向统计域请求脚本。
    if (!/^\/(?:desk\/?)?$/.test(location.pathname) || document.getElementById('pl-umami-loader')) return
    const script = document.createElement('script')
    script.id = 'pl-umami-loader'
    script.dataset.pingxEntry = 'desk'
    script.src = 'https://stats.pingxingxian.space/pingx.js'
    script.async = true
    script.referrerPolicy = 'no-referrer'
    document.head.append(script)
  }
  if (document.readyState === 'complete') scheduleAnalytics()
  else window.addEventListener('load', scheduleAnalytics, { once: true })
}

// 移动端禁用右键菜单与长按选中
if ('ontouchstart' in window) {
  document.documentElement.style.setProperty('--user-select', 'none')
  document.addEventListener('contextmenu', (e) => e.preventDefault())
}
