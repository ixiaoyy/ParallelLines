<template>
  <section v-if="cardId && cardId !== 'preview-only'" class="todo-cloud">
    <h4 class="td-label">账号与同步</h4>
    <div class="td-group">
      <TodoSettingRow icon="cloud" label="云同步" :hint="status" :checked="linked" :disabled="locked || !cloud.owner"
        @change="openConsent" />
      <div v-if="cloud.card && !linked">
        <button class="td-link" :disabled="locked" @click="openConsent">断开原卡片与本机推送</button>
      </div>
      <template v-if="linked">
        <TodoSettingRow icon="bell" label="新事项默认提醒">
          <button class="td-link" :disabled="!ready" @click="choose('advance',$event)">
            {{ cloud.prefs.advance === null ? '不提醒' : reminderLabel(cloud.prefs.advance) }}
            <TodoIcon name="right" :size="15" />
          </button>
        </TodoSettingRow>
        <TodoSettingRow icon="clock" label="全天事项提醒基准">
          <button class="td-link" :disabled="!ready" @click="choose('time',$event)">
            {{ cloud.prefs.all_day }}<TodoIcon name="right" :size="15" />
          </button>
        </TodoSettingRow>
      </template>
    </div>
    <div v-if="linked" class="cloud-actions">
      <button class="td-link" :disabled="cloud.busy" @click="reloadCloud">加载最新</button>
      <button v-if="cloud.dirty" class="td-link" :disabled="cloud.busy" @click="saveCloud">重试保存</button>
    </div>
    <p v-if="cloud.busy || cloud.error || cloud.message" role="status" :class="cloud.error ? 'td-warn' : 'td-sub'">
      {{ cloud.busy ? '正在同步…' : cloud.error || cloud.message }}
    </p>
    <h4 class="td-label">关闭工作台后</h4>
    <div class="td-group">
      <TodoSettingRow label="本设备推送" icon="device" :checked="linked && pushActive"
        :hint="pushHint" :disabled="!ready || (!pushActive && !cloud.pushKey)" :loading="asking"
        @change="subscribe" />
      <TodoSettingRow label="邮件提醒" icon="mail" :checked="linked && cloud.prefs.email"
        :disabled="!ready || (!cloud.mail && !cloud.prefs.email)" :hint="mailHint" @change="email" />
    </div>
    <template v-if="linked && cloud.devices.length">
      <h4 class="td-label">推送设备</h4>
      <div class="td-group">
        <div v-for="device in cloud.devices" :key="device.device" class="device">
          <span>{{ device.label }}{{ device.device === cloud.device && device.current ? ' · 本机' : '' }}{{ device.enabled ? '' : ' · 已失效' }}</span>
          <button v-if="device.device === cloud.device && pushActive && device.current" class="td-link"
            :disabled="!ready" @click="deviceAction('test',cloud.device)">发送测试通知</button>
          <button v-else class="td-link" :disabled="!ready" @click="deviceAction('disable', device.device)">
            {{ device.enabled ? '停用' : '移除' }}
          </button>
        </div>
      </div>
    </template>

    <TodoLayer v-if="consent" :title="cloud.card ? '断开本机同步？' : '开启云同步'" @close="consent = false">
      <p v-if="cloud.card" class="td-sub">断开后恢复原本机清单，并停止本设备关页推送。云端数据、邮件和其他设备的设置不受影响。</p>
      <template v-else>
        <p class="td-sub">此卡片将显示账号的云清单。新建和编辑会同步到服务器，原本机清单保留在本机。</p>
        <label v-if="count" class="check">
          <input v-model="include" type="checkbox" />
          同时上传本卡已有的 {{ count }} 条待办（含备注和已完成）
        </label>
      </template>
      <p v-if="cloud.error" role="alert" class="td-warn">{{ cloud.error }}</p>
      <template #footer>
        <button class="td-btn" :disabled="locked" @click="consent = false">取消</button>
        <button class="td-primary" :disabled="locked" @click="confirm">
          {{ cloud.card ? '确认断开' : include ? '合并并开启' : '仅开启云同步' }}
        </button>
      </template>
    </TodoLayer>
    <TodoLayer v-if="choice === 'time'" title="全天事项提醒基准" :anchor="anchor" @close="close">
      <TodoTime label="全天事项提醒" required :value="time" @change="time = $event"/>
      <template #footer>
        <button class="td-btn" @click="close">取消</button>
        <button class="td-primary" :disabled="!ready || !clockPattern.test(time)" @click="confirmTime">确定</button>
      </template>
    </TodoLayer>
    <TodoLayer v-if="choice === 'advance'" title="新事项默认提醒" class="lead" :anchor="anchor" @close="close">
      <button v-for="n in [null, ...presets]" :key="String(n)" :disabled="!ready"
        :aria-pressed="cloud.prefs.advance === n" @click="advance(n)">
        {{ n === null ? '不提醒' : reminderLabel(n) }}
        <TodoIcon v-if="cloud.prefs.advance === n" name="check" :size="16" />
      </button>
    </TodoLayer>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { cloud, connect, deviceAction, disconnect, enablePush, pushActive, reloadCloud, saveCloud } from './cloudTodos'
import { clockPattern, entries, presets, reminderLabel, type TodoMap } from './schedule'
import TodoLayer from './TodoLayer.vue'
import TodoSettingRow from './TodoSettingRow.vue'
import TodoTime from './TodoTime.vue'
import TodoIcon from './TodoIcon.vue'

const props = defineProps<{ cardId: string; local: TodoMap }>()
const include = ref(false)
const consent = ref(false)
const asking = ref(false)
const linked = computed(() => cloud.card === props.cardId)
const locked = computed(() => cloud.busy || cloud.dirty || asking.value)
const ready = computed(() => linked.value && !locked.value && cloud.revision !== '0')
const count = computed(() => entries(props.local).length)
const choice = ref<'advance' | 'time'>()
const anchor = ref<HTMLElement>()
const time = ref('')
watch(() => [cloud.owner, linked.value], () => {
  consent.value = include.value = false
  close()
})
const status = computed(() => {
  if (!cloud.owner) return '登录主站后可开启，当前仅保存在本机。'
  if (!cloud.card) return '在不同设备上查看和编辑同一份待办。'
  if (!linked.value) return '另一张待办卡片已连接云清单。'
  if (cloud.dirty) return '有未同步的更改，离开本页可能丢失。'
  return '账号云清单 · ' + cloud.prefs.timezone
})
const pushHint = computed(() => {
  if (!linked.value) return '需要先开启云同步，再为本设备授权。'
  if (!cloud.pushKey) return '站点尚未配置推送。'
  return '通知不含事项正文，退出登录或会话过期后停止。'
})
const mailHint = computed(() => {
  if (!linked.value) return '需要云同步和已验证的主站邮箱。'
  return cloud.mail ? '邮件包含事项名称和时间。' : '请确认邮箱已验证，且站点和账号均允许发信。'
})

/** 切换云清单须二次确认，不能用开关的视觉状态代替真实绑定结果。 */
function openConsent() {
  include.value = false
  consent.value = true
}

/** 确认后才执行绑定或断开，失败保留当前选择供用户处理。 */
async function confirm() {
  if (cloud.card) await disconnect()
  else await connect(props.cardId, include.value ? props.local : undefined)
  if (!cloud.error) consent.value = false
}

/** 只控制本机订阅；其他设备仍需显式点选。 */
async function subscribe(value: boolean) {
  if (!ready.value) return
  asking.value = true
  try {
    if (value) await enablePush()
    else await deviceAction('disable', cloud.device)
  } finally {
    asking.value = false
  }
}

/** 邮件偏好随账号同步，不影响本页提示音。 */
function email(value: boolean) {
  cloud.prefs.email = value
  void saveCloud()
}

/** 时间用临时副本，确认前不写云清单。 */
function choose(type: 'time' | 'advance', event: MouseEvent) {
  time.value = cloud.prefs.all_day
  anchor.value = event.currentTarget as HTMLElement
  choice.value = type
}
function close() { choice.value = undefined }

/** 将已校验的全天基准保存到账号，具体时刻的任务不变。 */
function confirmTime() {
  cloud.prefs.all_day = time.value
  close()
  void saveCloud()
}

/** 仅改变以后新建事项的默认提前量，null 表示不自动提醒。 */
function advance(n: number | null) {
  cloud.prefs.advance = n
  close()
  void saveCloud()
}
</script>

<style scoped lang="scss">
.todo-cloud { margin-top: 18px; }
.cloud-actions, .device, .check { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cloud-actions { justify-content: flex-end; }
.device {
  padding: 5px 0;
  span { flex: 1; overflow-wrap: anywhere; }
  & + & { border-top: 1px solid var(--td-line); }
}
.check {
  margin-top: 14px; min-height: 44px; cursor: pointer; flex-wrap: nowrap;
  input { width: 18px; height: 18px; flex: none; accent-color: #409eff; }
}
dialog.lead {
  --panel: 242px;
  button { width: 100%; padding: 0 10px; justify-content: space-between; }
  [aria-pressed=true] { background: var(--td-active); color: var(--td-accent); }
}
</style>
