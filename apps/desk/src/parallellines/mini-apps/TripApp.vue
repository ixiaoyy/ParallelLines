<template>
  <div class="trip">
    <div class="totals">
      <div><small>{{ day ? '当日支出' : '全部支出' }}</small><strong>¥{{ yuan(result.total) }}</strong></div>
      <div><small>同行成员</small><strong>{{ data.names.length }} 人</strong></div>
      <div v-if="template.budget">
        <small>全程预算</small>
        <div class="row">
          <input aria-label="全程预算（元）" placeholder="输入元" inputmode="decimal" v-model="budget" maxlength="13" class="small-input">
          <button type="button" :disabled="!!budget && !parseYuan(budget)" @click="setBudget">{{ budget ? '设定' : '清除' }}</button>
        </div>
        <span v-if="data.budgetCents !== null">{{ remaining >= 0 ? '剩余' : '超出' }} ¥{{ yuan(Math.abs(remaining)) }}</span>
      </div>
    </div>
    <div class="workspace">
      <section>
        <div class="between">
          <h3>同行成员</h3>
          <button type="button" @click="append" :disabled="data.names.length >= limits.people || !!editing">＋ 加入成员</button>
        </div>
        <div class="members">
          <label v-for="(name, i) in data.names" :key="i">
            <input :value="name" :aria-label="'成员 ' + (i + 1)" maxlength="24" @change="rename($event,i)">
            <button v-if="data.names.length > 2 && !memberLocked(data.expenses, i) && !editing" type="button"
              :aria-label="'移除成员 ' + name" @click="removeMember(i)">移除</button>
          </label>
        </div>
        <p class="muted">最多 30 人。新成员不参与旧支出，已关联账单的成员不可移除。</p>
        <form @submit.prevent="record" class="stack">
          <h3>{{ editing ? '编辑支出' : '记一笔' }}</h3>
          <div class="fields">
            <label>日期<input type="date" v-model="date" required></label>
            <label>付款人<select aria-label="付款人" v-model.number="payer">
              <option v-for="(name,i) in data.names" :value="i" :key="i">{{ name }}</option>
            </select></label>
            <label>支出名称<input v-model="title" maxlength="64" placeholder="例如：午饭" required></label>
            <label>金额（元）<input v-model="amount" inputmode="decimal" maxlength="13" placeholder="0.00" required></label>
          </div>
          <p v-if="amount && !cents" class="hint">输入大于 0 的金额，整数最多 9 位，小数最多 2 位。</p>
          <fieldset>
            <legend>参与分摊 · {{ included.length }} 人</legend>
            <div class="row">
              <label class="check" v-for="(name,i) in data.names" :key="i">
                <input type="checkbox" :value="i" v-model="included">{{ name }}
              </label>
            </div>
          </fieldset>
          <div class="row">
            <button type="submit" class="primary" :disabled="!canRecord">{{ editing ? '更新支出' : '记入账本' }}</button>
            <button type="button" v-if="editing" @click="clear">取消编辑</button>
          </div>
          <p v-if="data.expenses.length >= limits.rows" class="hint">每本最多 1000 笔，可编辑或移除已有支出。</p>
        </form>
      </section>
      <section>
        <div class="between">
          <h3>结算明细</h3>
          <select v-if="template.byDay" aria-label="按天筛选" v-model="day">
            <option value="">所有日期</option>
            <option v-for="d in dates" :key="d">{{ d }}</option>
          </select>
        </div>
        <table aria-label="成员分摊">
          <thead><tr><th>成员</th><th>已付</th><th>应摊</th><th>净额</th></tr></thead>
          <tbody><tr v-for="a in result.accounts" :key="a.id">
            <td>{{ a.name }}</td><td>{{ yuan(a.paid) }}</td><td>{{ yuan(a.share) }}</td>
            <td>{{ a.balance > 0 ? '+' : '' }}{{ yuan(a.balance) }}</td>
          </tr></tbody>
        </table>
        <p class="muted">人民币元 · 正数应收，负数应付。除不尽的分按名单顺序依次分配。</p>
        <h4>建议结算</h4>
        <ul v-if="result.transfers.length" aria-label="建议结算">
          <li class="between" v-for="(row,i) in result.transfers" :key="i">
            <span>{{ row.from }} → {{ row.to }}</span><strong>¥{{ yuan(row.cents) }}</strong>
          </li>
        </ul>
        <p v-else class="muted">{{ result.rows.length ? '收支已平衡。' : '记入第一笔后，这里会列出谁该给谁多少钱。' }}</p>
        <div v-if="template.chart && result.total" class="bars" role="img" aria-label="成员应摊占比">
          <h4>应摊占比</h4>
          <div v-for="a in result.accounts" :key="a.id">
            <span>{{ a.name }}</span><progress :value="a.share" :max="result.total"></progress>
            <span>{{ (a.share / result.total * 100).toFixed(1) }}%</span>
          </div>
        </div>
      </section>
    </div>
    <section>
      <div class="between"><h3>支出记录 · {{ result.rows.length }} 笔</h3>
        <div class="row" v-if="result.rows.length > 10">
          <button type="button" :disabled="page === 0" @click="page--">上一页</button>
          {{ page + 1 }} / {{ Math.ceil(result.rows.length / 10) }}
          <button type="button" :disabled="(page + 1) * 10 >= result.rows.length" @click="page++">下一页</button>
        </div>
      </div>
      <ul aria-label="支出记录">
        <li class="between" v-for="e in visible" :key="e.id">
          <div><strong>{{ e.title }} · ¥{{ yuan(e.cents) }}</strong>
            <p class="muted">{{ e.day }} · {{ data.names[e.payer] }} 付 · {{ e.members.map(i => data.names[i]).join('、') }} 分摊</p>
          </div>
          <div class="row">
            <button :aria-label="'编辑 ' + e.title" @click="edit(e)" :disabled="!!editing || !!title || !!amount">编辑</button>
            <button :aria-label="'删除 ' + e.title" @click="remove(e)" :disabled="!!editing">删除</button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { clean, dayValid, limits, parseYuan, yuan, type Expense, type SplitTemplate, type Trip } from './model'
import { memberLocked, settle } from './settlement'

const props = defineProps<{ template: SplitTemplate; data: Trip }>()
const emit = defineEmits<{ change: [value: Trip]; draft: [value: boolean] }>()
const today = new Date()
const date = ref(new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0,10))
const day = ref('')
const title = ref(''), amount = ref(''), editing = ref('')
const payer = ref(0), included = ref(props.data.names.map((_,i) => i))
const page = ref(0)
const budget = ref(props.data.budgetCents ? yuan(props.data.budgetCents) : '')
const cents = computed(() => parseYuan(amount.value))
const dates = computed(() => [...new Set(props.data.expenses.map(e => e.day))].sort())
const result = computed(() => settle(props.data, day.value))
const remaining = computed(() => (props.data.budgetCents ?? 0) - props.data.expenses.reduce((sum, row) => sum + row.cents, 0))
const visible = computed(() => [...result.value.rows].reverse().slice(page.value * 10, page.value * 10 + 10))
const canRecord = computed(() => (editing.value || props.data.expenses.length < limits.rows) &&
  dayValid(date.value) && clean(title.value.trim(),64) && cents.value && included.value.length)
watch(day, () => { page.value = 0 })
watch(() => props.template.byDay, enabled => { if (!enabled) day.value = '' })
watch(() => [title.value, amount.value, editing.value, budget.value, props.data.budgetCents], () =>
  emit('draft', !!(editing.value || title.value || amount.value ||
    budget.value !== (props.data.budgetCents ? yuan(props.data.budgetCents) : ''))), { flush:'post' })

function setBudget() {
  const budgetCents = parseYuan(budget.value)
  if (budget.value && !budgetCents) return
  budget.value = budgetCents ? yuan(budgetCents) : ''
  emit('change', { ...props.data, budgetCents })
}

function append() {
  const count = props.data.names.length
  if (count >= limits.people || editing.value) return
  let number = count + 1
  while (props.data.names.includes('成员' + number)) number++
  emit('change', { ...props.data, names: [...props.data.names, '成员' + number] })
  included.value.push(count)
}

function rename(event: Event, index: number) {
  const input = event.target as HTMLInputElement
  const name = input.value.trim()
  if (!clean(name,24) || props.data.names.some((other, i) => i !== index && other === name)) {
    input.value = props.data.names[index]
    input.setCustomValidity('成员名不能为空或重复。')
    input.reportValidity()
    input.setCustomValidity('')
    return
  }
  const names = [...props.data.names]
  names[index] = name
  input.value = name
  emit('change', { ...props.data, names })
}

/** 只移除没有历史引用的成员，同步调整其后成员在原始记录里的位置。 */
function removeMember(index: number) {
  if (editing.value || props.data.names.length <= 2 || memberLocked(props.data.expenses,index)) return
  const shift = (id: number) => id > index ? id - 1 : id
  payer.value = payer.value === index ? 0 : shift(payer.value)
  included.value = included.value.filter(i => i !== index).map(shift)
  emit('change', {
    ...props.data, names: props.data.names.filter((_,i) => i !== index),
    expenses: props.data.expenses.map(e => ({ ...e, payer: shift(e.payer), members: e.members.map(shift) })),
  })
}

function clear() {
  title.value = amount.value = editing.value = ''
  included.value = props.data.names.map((_,i) => i)
  payer.value = 0
}

/** 记录本笔的参与人快照，不回写其他日期或旧账。 */
function record() {
  if (!canRecord.value || !cents.value) return
  const entry: Expense = { id: editing.value || crypto.randomUUID(), title: title.value.trim(), day: date.value,
    cents: cents.value, payer: payer.value, members: [...included.value].sort((a,b) => a-b) }
  const expenses = editing.value ? props.data.expenses.map(e => e.id === entry.id ? entry : e) : [...props.data.expenses,entry]
  emit('change', { ...props.data, expenses })
  if (day.value && day.value !== entry.day) day.value = entry.day
  page.value = 0
  clear()
}

function edit(entry: Expense) {
  title.value = entry.title
  date.value = entry.day
  amount.value = yuan(entry.cents)
  included.value = [...entry.members]
  payer.value = entry.payer
  editing.value = entry.id
}

function remove(entry: Expense) {
  if (!window.confirm('从账本移除「' + entry.title + '」并重新计算？')) return
  const expenses = props.data.expenses.filter(e => e.id !== entry.id)
  emit('change', { ...props.data, expenses })
  if (!expenses.some(e => e.day === day.value)) day.value = ''
  page.value = 0
}
</script>
