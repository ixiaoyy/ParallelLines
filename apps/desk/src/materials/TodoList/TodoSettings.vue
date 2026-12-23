<template>
  <TodoLayer title="提醒设置" @close="$emit('close')">
    <h4 class="td-label">工作台打开时</h4>
    <div class="td-group">
      <TodoSettingRow label="系统通知" icon="bell" :hint="systemHint"
        :checked="systemEnabled" :disabled="!systemEnabled && permission !== 'allowed'"
        :loading="busy === 'system'" @change="toggle('system')" />
      <TodoSettingRow label="本页提示音" icon="sound" :checked="soundEnabled"
        :hint="hasAudio ? '仅在当前页面播放，刷新后需重新开启。' : '当前浏览器不支持提示音。'"
        :loading="busy === 'sound'" :disabled="!hasAudio" @change="toggle('sound')" />
    </div>
    <p v-if="hint" role="status" class="td-warn">{{ hint }}</p>
    <p class="td-sub catch-up">回到工作台后，补提醒最近一小时错过的事项。</p>
    <CloudSettings v-if="cardId" :card-id="cardId" :local="local" />
  </TodoLayer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import TodoLayer from './TodoLayer.vue'
import TodoSettingRow from './TodoSettingRow.vue'
import CloudSettings from './CloudSettings.vue'
import { systemEnabled, soundEnabled, toggleSound, toggleSystem, hint } from './reminders'
import type { TodoMap } from './schedule'

defineProps<{ cardId?: string; local: TodoMap }>()
defineEmits<{ close: [] }>()
const busy = ref('')
const hasAudio = typeof window.AudioContext === 'function'
const permission = ref(readPermission())
const systemHint = computed(() => ({
  unavailable: '当前环境不支持系统通知。',
  denied: '通知权限已被阻止，请在浏览器站点设置中允许。',
  allowed: '在本设备上显示待办通知，需浏览器授权。',
})[permission.value])

/** 读取设备能力不会弹出授权请求。 */
function readPermission() {
  if (!window.isSecureContext || typeof window.Notification !== 'function') return 'unavailable'
  return window.Notification.permission === 'denied' ? 'denied' : 'allowed'
}

/** 开关以真实权限结果为准；等待浏览器授权期间不重复发起。 */
async function toggle(which: 'system' | 'sound') {
  if (busy.value) return
  busy.value = which
  try {
    if (which === 'system') await toggleSystem()
    else await toggleSound()
  } finally {
    busy.value = ''
    permission.value = readPermission()
  }
}
</script>

<style scoped>
.catch-up { margin: 8px 2px 0; font-size: 12px; }
</style>
