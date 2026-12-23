<template>
  <section v-if="cardId && cardId !== 'preview-only'" class="todo-cloud">
    <h4>云同步与关页提醒</h4>
    <p v-if="!cloud.owner">登录主站后可开启。当前待办仅保存在本机。</p>
    <template v-else-if="cloud.card && !linked">
      <p>这台设备已有其他卡片连接云清单。断开后可在此重新连接。</p>
      <button :disabled="cloud.busy || cloud.dirty" @click="disconnect">断开原卡片与本机推送</button>
    </template>
    <template v-else-if="!linked">
      <p>此卡片将显示账号的云清单。新建和编辑会同步到服务器，原本机清单保留在本机。</p>
      <label v-if="count" class="check">
        <input v-model="include" type="checkbox"> 同时上传本卡已有的 {{ count }} 条待办（含备注和已完成）
      </label>
      <button :disabled="cloud.busy" class="primary" @click="connect(cardId, include ? local : undefined)">
        {{ include ? '合并并开启云同步' : '开启云同步，不上传本机待办' }}
      </button>
    </template>
    <template v-else>
      <div class="line">
        <span>{{ cloud.dirty ? '当前修改仅在本页，离开可能丢失' : '云清单 · ' + cloud.prefs.timezone }}</span>
        <button :disabled="cloud.busy" @click="reloadCloud">加载最新</button>
      </div>
      <button v-if="cloud.dirty" class="primary" :disabled="cloud.busy" @click="saveCloud">重试保存</button>
      <fieldset :disabled="cloud.busy || cloud.dirty || cloud.revision === '0'">
        <label class="line">新事项默认提醒
          <select v-model="cloud.prefs.advance" @change="saveCloud">
            <option :value="null">不提醒</option>
            <option v-for="n in presets" :key="n" :value="n">{{ reminderLabel(n) }}</option>
          </select>
        </label>
        <label class="line">全天事项提醒基准
          <input type="time" required :value="cloud.prefs.all_day" @change="changeTime">
        </label>
        <label class="check">
          <input v-model="cloud.prefs.email" type="checkbox" :disabled="!cloud.mail && !cloud.prefs.email" @change="saveCloud">
          邮件提醒
        </label>
        <p>{{ cloud.mail ? '发送到已验证的主站邮箱，含事项名称和时间。' : '需要已验证邮箱，且站点与账号均允许发送邮件。' }}</p>
        <h4>关页推送</h4>
        <p v-if="!cloud.pushKey">站点尚未配置推送。</p>
        <p v-else>每台设备需单独授权。通知不含事项正文，退出登录或会话过期后停止。</p>
        <button v-if="cloud.pushKey && !pushActive" class="primary" :disabled="asking" @click="subscribe">
          {{ asking ? '正在申请权限…' : '开启本设备关页推送' }}
        </button>
        <div v-for="device in cloud.devices" :key="device.device" class="line">
          <span>{{ device.label }}{{ device.device === cloud.device && device.current ? ' · 本机' : '' }}{{ device.enabled ? '' : ' · 已失效' }}</span>
          <button @click="deviceAction('disable', device.device)">{{ device.enabled ? '停用' : '移除' }}</button>
        </div>
        <button v-if="pushActive" @click="deviceAction('test', cloud.device)">发送测试通知</button>
      </fieldset>
      <p>断开后恢复原本机清单。云端数据、邮件和其他设备的设置保留。</p>
      <button :disabled="cloud.busy || cloud.dirty" @click="disconnect">断开本机同步与推送</button>
    </template>
    <p role="status" :class="{ warning: cloud.error }">{{ cloud.busy ? '正在同步…' : cloud.error || cloud.message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cloud, connect, deviceAction, disconnect, enablePush, pushActive, reloadCloud, saveCloud } from './cloudTodos'
import { clockPattern, entries, presets, reminderLabel, type TodoMap } from './schedule'

const props = defineProps<{ cardId?: string; local: TodoMap }>()
const include = ref(false)
const asking = ref(false)
const linked = computed(() => cloud.card === props.cardId)
const count = computed(() => entries(props.local).length)
watch(() => [cloud.owner, linked.value], () => { include.value = false })

/** 防止权限对话框未结束时再次发起注册。 */
async function subscribe() {
  asking.value = true
  try {
    await enablePush()
  } finally {
    asking.value = false
  }
}

/** 全天基准不能为空，不因清空时间而删除已有提醒。 */
function changeTime(event: Event) {
  const input = event.target as HTMLInputElement
  if (!clockPattern.test(input.value)) {
    input.value = cloud.prefs.all_day
    return
  }
  cloud.prefs.all_day = input.value
  void saveCloud()
}
</script>

<style scoped lang="scss">
.todo-cloud {
  border-top: 1px solid #3d4d66; padding-top: 10px;
  h4 { font-size: 15px; margin: 10px 0 4px; }
  p { margin: 6px 0 10px; font-size: 13px; line-height: 1.5; color: #c5d3e8; }
  .warning { color: #ffcb8f; }
  fieldset { min-width: 0; padding: 0; margin: 0; border: 0; }
  .line, .check { display: flex; gap: 8px; align-items: center; min-height: 44px; }
  .line { justify-content: space-between; flex-wrap: wrap; }
  span { min-width: 0; overflow-wrap: anywhere; }
  button, select, input[type=time] {
    font: inherit; min-height: 44px; border-radius: 9px; background: #273b56; border: 0;
    color: #c5e0ff; padding: 0 10px; cursor: pointer;
  }
  input[type=checkbox] { width: 18px; height: 18px; flex: none; }
  .primary { width: 100%; color: white; background: #2563eb; margin: 6px 0; }
  :disabled { opacity: .6; cursor: default; }
  :focus-visible { outline: 2px solid #9ccdff; }
}
</style>
