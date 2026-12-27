<template>
  <div class="action-todos" role="region" aria-label="确认待办草稿" @keydown.stop>
    <p v-if="expired" role="status">当前账号已变化，未继续本次操作。</p>
    <template v-else>
      <div class="task-head">
        <label class="check">
          <input type="checkbox" :checked="count === rows.length && count > 0" :indeterminate="count > 0 && count < rows.length"
            :disabled="locked" @change="selectAll(($event.target as HTMLInputElement).checked)">
          全选
        </label>
        <span>已选 {{ count }} / {{ rows.length }}</span>
      </div>

      <ol>
        <li v-for="(row, i) in rows" :key="row.sourceIndex">
          <input type="checkbox" v-model="row.selected" :aria-label="'保存第 ' + (i + 1) + ' 条'" :disabled="locked">
          <div class="task-main">
            <input class="title" v-model="row.content" type="text" :aria-label="'第 ' + (i + 1) + ' 条事项'"
              maxlength="2000" :disabled="locked">
            <a v-if="row.link" :href="row.link" :title="row.link" target="_blank" rel="noopener noreferrer">{{ row.link }}</a>
          </div>
          <div class="when">
            <input type="date" v-model="row.date" :aria-label="'第 ' + (i + 1) + ' 条日期'" :disabled="locked">
            <input type="time" v-model="row.time" :aria-label="'第 ' + (i + 1) + ' 条时间'" :disabled="locked">
            <label v-if="row.link && row.time" class="check">
              <input type="checkbox" v-model="row.remind" :aria-label="'第 ' + (i + 1) + ' 条准时提醒'" :disabled="locked">
              准时提醒
            </label>
          </div>
          <p v-if="!locked && issues[i]" class="warning" role="status">{{ issues[i] }}</p>
          <p v-else-if="differentZone && row.time && row.selected" class="conversion">
            云清单：{{ draft[i].date }} {{ draft[i].time }} · {{ zone }}
          </p>
        </li>
      </ol>

      <p v-if="hasLinks">链接随事项存入备注。{{ cloud ? '提醒沿用云清单的推送和邮件设置。' : '本机提醒需保持工作台打开。' }}</p>
      <p v-if="differentZone">按本机时区填写时间，云清单按 {{ zone }} 显示。</p>
      <label class="destination">保存到
        <select :value="choice?.id ?? ''" :disabled="locked || !targets.length"
          @change="choose(($event.target as HTMLSelectElement).value)">
          <option value="" disabled>{{ targets.length ? '选择目标待办卡片' : '没有可用的待办卡片' }}</option>
          <option v-for="card in targets" :key="card.id" :value="card.id">
            {{ card.label }} · {{ card.kind === 'cloud' ? '云清单' : '本机' }}
          </option>
        </select>
      </label>
      <p v-if="!locked && target && !target.writable" class="warning" role="status">所选云清单正在同步或有未确认的修改，请到卡片先核对。</p>
      <label v-if="cloud && !locked" class="check">
        <input type="checkbox" v-model="cloudApproved" :disabled="!target?.writable || !count || issues.some(Boolean)">
        确认将勾选的待办同步到当前账号的云清单
      </label>
      <div class="save">
        <p role="status">{{ message }}</p>
        <button type="button" :disabled="!canSave" @click="save">
          {{ state === 'writing' ? '正在保存…' : state === 'unknown' ? '保存待核对' : state === 'saved' ? '已保存' : '确认保存（' + count + '）' }}
        </button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { draftIssues } from '@/materials/TodoList/todoDraft'
import { dayFormat, entries, validAlarm, validDate, type DraftRow } from '@/materials/TodoList/schedule'
import { cloudSyncState } from '../cloudSync'
import { aiOwner, deskAccess, SESSION_KEYS } from '../deskAccess'
import { currentToolOwner } from '../my-tools/workflowStorage'
import { shortcutUrl } from '../shortcutCatalog'
import { todoHandoffKey, type MeetingSave } from '../todoHandoff'

const props = defineProps<{
  items: { title: string; url: string }[]
  start: string
  time: string
  interval: number
}>()
const emit = defineEmits<{
  (e: 'saving' | 'blocked' | 'unknown'): void
  (e: 'saved', result: 'saved-local' | 'saved-cloud'): void
}>()
type Row = Pick<DraftRow, 'content' | 'date' | 'time' | 'selected' | 'sourceIndex'> & {
  link: string | null
  remind: boolean
}
const handoff = inject(todoHandoffKey)
const session = aiOwner()
const owner = ref(currentToolOwner())
const expired = ref(false)
const rows = ref<Row[]>([])
const choice = ref<{ id: string; kind: 'local' | 'cloud'; zone?: string }>()
const state = ref<'idle' | 'writing' | 'unknown' | 'saved'>('idle')
const message = ref('')
const cloudApproved = ref(false)
const now = ref(Date.now())
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone

const locked = computed(() => state.value !== 'idle')
const count = computed(() => rows.value.filter(row => row.selected).length)
const hasLinks = computed(() => rows.value.some(row => row.link))
const targets = computed(() => owner.value ? handoff?.meetingTargets.value ?? [] : [])
const target = computed(() => {
  if (!choice.value || !owner.value) return
  const card = handoff?.meetingDestination(choice.value.id)
  if (card?.kind === choice.value.kind && card.timing?.timezone === choice.value.zone) return card
})
const cloud = computed(() => target.value?.kind === 'cloud')
const zone = computed(() => target.value?.timing?.timezone)
const differentZone = computed(() => !!zone.value && zone.value !== browserZone)

// 每一行是独立待办，不把间隔误写成无限重复。无链接的文字摘录不附加备注或提醒。
function prepare() {
  if (expired.value || locked.value) return
  rows.value = props.items.map(({ title, url }, sourceIndex) => ({
    sourceIndex, content: title, link: url ? shortcutUrl(url) : '', selected: false,
    date: validDate(props.start) ? dayjs(props.start).add(sourceIndex * props.interval, 'day').format(dayFormat) : '',
    time: props.time, remind: !!url && !!props.time
  }))
}
watch(props, prepare, { immediate: true, deep: true })

/** 以浏览器时区编辑；有具体时刻的云待办按同一瞬间换算，全天事项保持所选日期。 */
function toDraft(row: Row): DraftRow {
  let { date, time } = row
  if (differentZone.value && time && validAlarm(date + 'T' + time)) {
    const wall = dayjs(date + 'T' + time).tz(zone.value)
    date = wall.format(dayFormat)
    time = wall.format('HH:mm')
  }
  return {
    selected: row.selected, sourceIndex: row.sourceIndex, content: row.content.trim(),
    date, time, repeat: 'none', timing: target.value?.timing,
    reminders: row.link && time && row.remind ? [0] : [], ...(row.link ? { note: row.link } : {})
  }
}

const draft = computed(() => rows.value.map(toDraft))
const issues = computed(() => {
  const errors = draftIssues(draft.value, target.value?.existing ?? {}, now.value)
  return errors.map((error, i) => {
    const row = rows.value[i]
    if (error || !row.selected) return error
    if (row.link === null) return '请输入不含登录凭据的 HTTP 或 HTTPS 网页地址。'
    if (cloud.value && (row.link.length > 4000 || row.content.trim().length > 2000)) return '文字太长，请精简后再试'
    if (cloud.value && (draft.value[i].date < '1970-01-01' || draft.value[i].date > '9998-12-31')) return '请确认日期和时间'
    return ''
  })
})
const canSave = computed(() => !locked.value && !!target.value?.writable && count.value > 0 && count.value <= 10 &&
  !issues.value.some(Boolean) && (!cloud.value || cloudApproved.value))

function selectAll(checked: boolean) {
  for (const row of rows.value) row.selected = checked
}

/** 记录用户看到的卡片类型与时区，禁止确认后默默切换保存位置。 */
function choose(id: string) {
  const card = handoff?.meetingDestination(id)
  choice.value = card ? { id, kind: card.kind, zone: card.timing?.timezone } : undefined
  now.value = Date.now()
}
watch([rows, choice], () => {
  cloudApproved.value = false
  if (!locked.value) message.value = ''
}, { deep: true, flush: 'sync' })
watch(target, card => {
  if (!card && choice.value && !locked.value) {
    choice.value = undefined
    message.value = '清单或保存位置已变化，请重新选择。'
  }
  if (!card?.writable) cloudApproved.value = false
})

// 只接受发起时的账号和会话。换号后不能用父级残留的来源重新生成草稿。
function invalidate() {
  expired.value = true
  rows.value = []
  owner.value = null
  choice.value = undefined
}
function refreshOwner() {
  if (expired.value) return
  const current = currentToolOwner()
  if (session !== aiOwner() || (owner.value && owner.value !== current)) invalidate()
  else owner.value = current
}
function onStorage(event: StorageEvent) {
  if (!event.key || SESSION_KEYS.includes(event.key)) refreshOwner()
}
watch([deskAccess, () => cloudSyncState.userId, () => cloudSyncState.status], refreshOwner, { flush: 'sync' })
onMounted(() => {
  refreshOwner()
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', refreshOwner)
  window.addEventListener('pagehide', invalidate)
})
onUnmounted(() => {
  invalidate()
  window.removeEventListener('storage', onStorage)
  window.removeEventListener('focus', refreshOwner)
  window.removeEventListener('pagehide', invalidate)
})

/** 同一份草稿只写一次；只有卡片明确拒绝写入时可恢复编辑。云端回执丢失须先到目标卡片核对。 */
async function save() {
  refreshOwner()
  now.value = Date.now()
  if (!choice.value || !owner.value || !canSave.value) return
  const card = handoff?.meetingDestination(choice.value.id)
  if (!card?.writable || card.kind !== choice.value.kind || card.timing?.timezone !== choice.value.zone) {
    choice.value = undefined
    message.value = '清单或保存位置已变化，请重新选择。'
    return
  }
  const batch = draft.value.filter(row => row.selected)
  if (card.kind === 'cloud' && entries(card.existing).length + batch.length > 500) {
    message.value = '未写入。请检查当前卡片、日期、重复项或云清单状态。'
    return
  }
  message.value = ''
  state.value = 'writing'
  emit('saving')
  let result: MeetingSave
  try {
    result = await card.save(batch)
  } catch {
    result = 'unknown'
  }
  refreshOwner()
  if (expired.value) return
  if (result === 'blocked') {
    state.value = 'idle'
    cloudApproved.value = false
    message.value = '未写入。请检查当前卡片、日期、重复项或云清单状态。'
    emit('blocked')
  } else if (result === 'unknown') {
    state.value = 'unknown'
    message.value = '保存结果暂无法确认，请检查目标卡片，不会自动重试。'
    emit('unknown')
  } else {
    state.value = 'saved'
    message.value = result === 'saved-local' ? '已添加到所选本机待办。' : '已收到云清单保存回执。'
    emit('saved', result)
  }
}
</script>

<style scoped>
.action-todos { display: grid; gap: 12px; min-width: 0; font: 14px/1.5 system-ui, sans-serif; color: #25364c; }
.task-head, .check, .save, .destination { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.task-head span, p, a { color: #55677d; font-size: 13px; }
p, ol { margin: 0; }
ol { padding: 0; list-style: none; }
li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px; padding: 10px 0; border-top: 1px solid #e0e6ee; }
li:last-child { border-bottom: 1px solid #e0e6ee; }
.task-main { min-width: 0; }
a { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; margin-top: 2px; color: #245b97; }
.when { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.conversion, .warning { grid-column: 1 / -1; overflow-wrap: anywhere; }
.warning { color: #9e410f; }
input, select, button { box-sizing: border-box; min-width: 0; max-width: 100%; font: inherit; }
input:not([type="checkbox"]), select { height: 36px; padding: 4px 7px; color: #152940; background: white; border: 1px solid #bdcada; border-radius: 6px; }
input[type="checkbox"] { width: 16px; height: 16px; accent-color: #216cbd; margin: 0; }
.title { width: 100%; }
select { flex: 1 1 150px; }
.check { cursor: pointer; font-size: 13px; gap: 5px; }
.save { justify-content: flex-end; }
.save p { flex: 1 1 148px; }
button { min-height: 38px; padding: 7px 15px; background: var(--btn-primary-bg, #409eff); color: #fff; border: 0; border-radius: 7px; font-weight: 600; cursor: pointer; }
button:hover:enabled { background: var(--btn-primary-bg-hover, #66b1ff); }
button:active:enabled { background: var(--btn-primary-bg-active, #3a8ee6); }
button:disabled, input:disabled, select:disabled { cursor: default; opacity: .65; }
:focus-visible { outline: 2px solid #216cbd; outline-offset: 2px; }
@media (max-width: 660px) {
  li { grid-template-columns: auto minmax(0, 1fr); }
  .when { grid-column: 1 / -1; }
  .when input { flex: 1 1 auto; }
}
</style>
