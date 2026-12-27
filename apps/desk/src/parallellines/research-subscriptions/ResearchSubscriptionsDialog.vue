<template>
  <dialog ref="dialog" class="subscriptions" aria-label="私人信息订阅" @close="emit('close')">
    <header class="between">
      <div><h2>私人信息订阅</h2><p class="muted">只跟踪选定仓库的正式发布。首读建立基线，不发更新提醒；不调用模型。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>

    <main class="content">
      <p v-if="mode === 'checking'" role="status">正在读取该账号的订阅…</p>
      <p v-else-if="mode === 'guest'" class="notice" role="status">请先登录并确认主站账号。上一账号的订阅不会在这里显示。</p>
      <p v-else-if="mode === 'unavailable'" class="notice" role="status">订阅服务暂未开放。本次没有保存计划或安排核对。</p>
      <template v-if="mode === 'available' || mode === 'error' || mode === 'unavailable'">
        <div class="between">
          <span v-if="mode === 'available'" class="muted">额度按 UTC 自然月计算；未取得来源与没有更新分别记录。</span>
          <button type="button" :disabled="busy" @click="refresh">重新读取订阅</button>
        </div>
      </template>
      <p v-if="message" role="status" class="notice">{{ message }}</p>
      <p v-if="needsRead" class="muted">先重新读取，再修改计划。页面不会自行重发操作。</p>

      <template v-if="mode === 'available'">
        <form v-if="draft" class="panel" aria-label="订阅计划" @submit.prevent="submit">
          <div class="between">
            <div><h3>{{ editing ? '编辑计划' : '设置订阅' }}</h3><p class="repository">{{ draft.repository }}</p></div>
            <button type="button" :disabled="busy" @click="dismissEditor">放弃编辑</button>
          </div>
          <p class="muted">{{ editing?.status === 'active'
            ? '保存会更新后续计划。正在处理的读取结果不会覆盖新设定。'
            : '保存不会立即读取仓库或发信。启用后按计划读取最近正式发布。' }}</p>
          <fieldset :disabled="busy || needsRead">
            <div class="controls">
              <label><span>频率</span><select v-model="draft.schedule.frequency" @change="cadence">
                <option value="weekly">每周</option><option value="daily">每日</option>
              </select></label>
              <label v-if="draft.schedule.frequency === 'weekly'"><span>每周哪天</span><select v-model.number="draft.schedule.weekday">
                <option v-for="(day,index) in weekdays" :key="day" :value="index + 1">{{ day }}</option>
              </select></label>
              <label><span>当地开始时间</span><input v-model="draft.schedule.local_time" type="time" required></label>
              <label><span>时区</span><input v-model.trim="draft.schedule.timezone" maxlength="64" list="desk-research-timezones" required></label>
              <datalist id="desk-research-timezones"><option v-for="zone in timezones" :key="zone" :value="zone" /></datalist>
              <label><span>每月最多读取次数</span><input v-model.number="draft.checks_per_month" type="number" min="0" max="31" step="1" required></label>
              <label><span>接收方式</span><select v-model="draft.delivery">
                <option value="inbox">仅工作台</option>
                <option value="inbox_email" :disabled="!snapshot.email_available">工作台 + 本人已验证邮箱</option>
              </select></label>
            </div>
          </fieldset>
          <p class="muted">填 0 则不读取。读取失败也计一次；不启用模型，不消费模型额度。</p>
          <p v-if="!snapshot.email_available" class="muted">当前账号暂不能使用邮箱渠道，仍可选择工作台内接收。</p>
          <div class="actions">
            <button class="primary" type="submit" :disabled="busy || needsRead || !canSave">{{ editing ? '保存计划' : '保存为暂停' }}</button>
          </div>
        </form>

        <section class="panel" aria-label="该账号的订阅">
          <div class="between"><h3>我的订阅</h3><span class="muted">{{ snapshot.items.length }} 条</span></div>
          <template v-if="!snapshot.items.length">
            <p>还没有订阅。先在「一次性研究」读一份 GitHub 公开发布，再从来源登记里选择订阅该仓库。</p>
            <button v-if="!initialRepository" type="button" @click="emit('research')">去一次性研究</button>
          </template>
          <ul v-else class="entries">
            <li v-for="item in snapshot.items" :key="item.id" class="entry">
              <section :aria-label="item.plan.repository">
                <div class="between">
                  <h4 class="repository">{{ item.plan.repository }}</h4>
                  <span class="badge" :class="item.status">{{ statuses[item.status] }}</span>
                </div>
                <p class="muted">{{ scheduleLabel(item.plan) }} · {{ item.plan.delivery === 'inbox_email' ? '工作台 + 邮箱' : '仅工作台' }}</p>
                <p>本月 {{ item.checks_used }} / {{ item.plan.checks_per_month }} 次
                  · {{ item.next_at ? '下一次 ' + displayTime(item.next_at, item.plan.schedule.timezone) + '（当地）' : '没有已安排的下一次读取' }}</p>
                <p class="baseline">
                  <span v-if="!item.latest" class="muted">尚未建立版本基线</span>
                  <a v-else :href="item.latest.url" target="_blank" rel="noopener noreferrer">最近发布：{{ item.latest.tag }} ↗</a>
                </p>
                <div class="actions">
                  <button v-if="item.status !== 'cancelled'" type="button" :disabled="busy || needsRead" @click="edit(item)">编辑计划</button>
                  <button v-if="item.status === 'paused'" type="button" :disabled="busy || needsRead" @click="ask(item,'enable')">启用</button>
                  <button v-if="item.status === 'active'" type="button" :disabled="busy || needsRead" @click="ask(item,'pause')">暂停</button>
                  <button v-if="item.status !== 'cancelled'" type="button" :disabled="busy || needsRead" @click="ask(item,'cancel')">取消订阅</button>
                  <button type="button" :disabled="busy" @click="toggleHistory(item)">{{ history?.owner.id === item.id ? '收起记录' : '核对与投递记录' }}</button>
                </div>
                <div v-if="confirmation?.item.id === item.id" class="notice confirmation" role="status">
                  <p v-if="confirmation.command === 'enable'">确认启用该计划？首读成功只建立基线，不发更新提醒。</p>
                  <p v-else-if="confirmation.command === 'pause'">确认暂停？不会再安排新核对；已经交给邮件服务的通知无法收回。</p>
                  <p v-else>确认取消订阅？今后不再按此计划核对，既有记录保留。</p>
                  <div class="actions">
                    <button type="button" class="primary" :disabled="busy || needsRead" @click="confirmAction">确认{{ commandLabel[confirmation.command] }}</button>
                    <button type="button" :disabled="busy" @click="confirmation = undefined">返回</button>
                  </div>
                </div>
              </section>
            </li>
          </ul>
        </section>
        <div v-if="history" ref="historyPanel">
          <SubscriptionHistory :history="history" :busy="busy" @more="loadMore" />
        </div>
      </template>
    </main>
  </dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import SubscriptionHistory from './SubscriptionHistory.vue'
import { defaultPlan, displayTime, statuses, timezones, validPlan, weekdays, type Item, type Plan } from './subscriptionContract'
import { useResearchSubscriptions, type Action } from './useResearchSubscriptions'

const props = defineProps<{ initialRepository?: string }>()
const emit = defineEmits<{ close: []; research: [] }>()
const dialog = ref<HTMLDialogElement>()
const historyPanel = ref<HTMLDivElement>()
const { mode, snapshot, history, busy, message, needsRead, sessionVersion, reload, save, action, openHistory } = useResearchSubscriptions()
const draft = ref<Plan>()
const editing = shallowRef<Item>()
const confirmation = shallowRef<{ item: Item; command: Action }>()
const commandLabel = { enable: '启用', pause: '暂停', cancel: '取消订阅' }
let usedSeed = false
const canSave = computed(() => !!draft.value && validPlan(draft.value) &&
  (draft.value.delivery === 'inbox' || snapshot.value.email_available))

watch([snapshot, mode], () => {
  if (mode.value !== 'available' || !props.initialRepository || usedSeed) return
  usedSeed = true
  const prior = snapshot.value.items.find(item => item.plan.repository === props.initialRepository)
  if (!prior || prior.status === 'cancelled') {
    const plan = prior ? clonePlan(prior.plan) : defaultPlan(props.initialRepository)
    if (plan.delivery === 'inbox_email' && !snapshot.value.email_available) plan.delivery = 'inbox'
    if (validPlan(plan)) draft.value = plan
  }
  else message.value = '该仓库已有订阅，可以在下方管理。'
}, { flush: 'post' })
watch(sessionVersion, () => {
  dismissEditor()
  confirmation.value = undefined
  // 不把上一账号从研究页带入的仓库交给切换后的账号。
  if (sessionVersion.value > 1) usedSeed = true
}, { flush: 'sync' })

function clonePlan(plan: Plan): Plan { return { ...plan, schedule: { ...plan.schedule } } }
function dismissEditor() { draft.value = undefined; editing.value = undefined }
function edit(item: Item) { draft.value = clonePlan(item.plan); editing.value = item; confirmation.value = undefined }
function cadence() {
  if (draft.value) draft.value.schedule.weekday = draft.value.schedule.frequency === 'daily' ? null : 1
}
function scheduleLabel(plan: Plan) {
  const timing = plan.schedule
  return (timing.frequency === 'daily' ? '每日' : '每' + weekdays[timing.weekday! - 1]) +
    ' ' + timing.local_time + ' · ' + timing.timezone
}
async function refresh() {
  if (await reload()) { dismissEditor(); confirmation.value = undefined }
}
async function submit() {
  if (draft.value && await save(clonePlan(draft.value), editing.value)) dismissEditor()
}
function ask(item: Item, command: Action) { confirmation.value = { item, command } }
async function confirmAction() {
  const choice = confirmation.value
  if (choice && await action(choice.item, choice.command)) confirmation.value = undefined
}
async function toggleHistory(item: Item) {
  if (history.value?.owner.id === item.id) history.value = undefined
  else if (await openHistory(item)) {
    await nextTick()
    historyPanel.value?.scrollIntoView({ block: 'start' })
  }
}
function loadMore() { if (history.value) void openHistory(history.value.owner, true) }
onMounted(() => dialog.value?.showModal())
</script>

<style scoped src="./research-subscriptions.scss"></style>
