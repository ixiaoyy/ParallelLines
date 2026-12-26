<template>
  <div class="stack">
    <div class="totals">
      <div><small>词条</small><strong>{{ data.deck.length }}</strong></div>
      <div><small>累计答对 / 已答</small><strong>{{ data.correct }} / {{ data.practiced }}</strong></div>
      <div><small>待复习</small><strong>{{ data.missed.length }}</strong></div>
    </div>
    <section v-if="!playing">
      <div class="between"><h3>我的单词表</h3>
        <button type="button" v-if="data.deck.length" @click="editing = !editing">{{ editing ? '收起词表' : '编辑词表' }}</button>
      </div>
      <div v-show="editing || !data.deck.length" class="stack">
        <label>每行一组，用制表符或冒号分开
          <textarea aria-label="单词表" rows="6" maxlength="92000" v-model="raw" placeholder="harbor：港口&#10;island：岛屿"></textarea>
        </label>
        <p class="muted">最多 500 组，单词最多 60 字符，释义最多 120 字符。替换词表会重置练习记录。</p>
        <div class="row">
          <button type="button" :disabled="!changed" @click="replace">采用词表</button>
          <button type="button" v-if="changed" @click="raw = savedText">放弃修改</button>
        </div>
      </div>
      <div v-if="data.deck.length" class="row">
        <button type="button" class="primary" :disabled="changed" @click="start(false)">开始练习</button>
        <button type="button" v-if="data.missed.length" :disabled="changed" @click="start(true)">只练错词</button>
      </div>
    </section>
    <section v-else class="question">
      <div class="between">
        <span>第 {{ cursor + 1 }} / {{ order.length }} 题</span>
        <span v-if="template.seconds" role="timer">还剩 {{ left }} 秒</span>
        <button type="button" @click="finish(false)">结束本轮</button>
      </div>
      <progress :max="order.length" :value="cursor"></progress>
      <strong class="cue">{{ template.reverse ? current.meaning : current.term }}</strong>
      <form @submit.prevent="grade" class="stack">
        <label>{{ template.reverse ? '拼出单词' : '写出释义' }}
          <input ref="field" v-model="answer" maxlength="120" autocomplete="off" spellcheck="false">
        </label>
        <p class="muted">按词表原文核对，忽略首尾空格和英文大小写。跳过的词会留到复习。</p>
        <div class="row">
          <button type="submit" class="primary" :disabled="!answer.trim()">提交答案</button>
          <button type="button" @click="grade(true)">跳过</button>
        </div>
      </form>
    </section>
    <p role="status" v-if="notice" class="note">{{ notice }}</p>
    <section v-if="!playing && data.missed.length">
      <h3>待复习</h3>
      <ul class="review">
        <li v-for="i in data.missed" :key="i" class="between">
          <strong>{{ data.deck[i].term }}</strong><span>{{ data.deck[i].meaning }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { clean, limits, type Vocabulary, type WordsTemplate, type Word } from './model'
const props = defineProps<{ template: WordsTemplate; data: Vocabulary }>()
const emit = defineEmits<{ change: [value: Vocabulary]; draft: [value: boolean]; playing: [value: boolean] }>()
const savedText = computed(() => props.data.deck.map(item => item.term + '：' + item.meaning).join('\n'))
const raw = ref(savedText.value)
const changed = computed(() => raw.value !== savedText.value)
const order = ref<number[]>([]), cursor = ref(0), left = ref(0)
const answer = ref(''), notice = ref(''), editing = ref(false)
const playing = computed(() => cursor.value < order.value.length)
const current = computed(() => props.data.deck[order.value[cursor.value]])
const field = ref<HTMLInputElement>()
let deadline = 0, timer: number | undefined, hits = 0, sequential = false
watch(changed, value => emit('draft',value))
watch(playing, value => emit('playing',value), { flush:'sync' })
onUnmounted(() => window.clearInterval(timer))

/** 每行必须具备两个字段，整份采用或退回原文，不在替换时静默丢行。 */
function replace() {
  const deck: Word[] = []
  const seen = new Set<string>()
  for (const [index, line] of raw.value.split(/\r?\n/).entries()) {
    if (!line.trim()) continue
    const match = /^([^:\t：]+)[:\t：](.+)$/.exec(line)
    const term = match?.[1].trim(), meaning = match?.[2].trim()
    if (!clean(term,60) || !clean(meaning,120) || seen.has(term.toLowerCase())) {
      notice.value = '第 ' + (index + 1) + ' 行需要唯一的单词和有效释义。'
      return
    }
    seen.add(term.toLowerCase())
    deck.push({ term,meaning })
  }
  if (!deck.length || deck.length > limits.words) { notice.value = '请填入 1–500 组词条。'; return }
  if (props.data.deck.length && !window.confirm('采用新词表并重置本应用的练习记录？')) return
  raw.value = deck.map(item => item.term + '：' + item.meaning).join('\n')
  emit('change', { deck, missed: [], practiced: 0, correct: 0, next: 0 })
  editing.value = false
  notice.value = ''
}

function start(retry: boolean) {
  const pool = retry ? [...props.data.missed] : props.data.deck.map((_,i) => (i + props.data.next) % props.data.deck.length)
  if (props.template.shuffle) {
    for (let i = pool.length - 1; i > 0; i--) {
      const random = Math.floor(Math.random() * (i + 1))
      ;[pool[i],pool[random]] = [pool[random],pool[i]]
    }
  }
  cursor.value = hits = 0
  notice.value = answer.value = ''
  order.value = pool.slice(0, props.template.roundSize)
  sequential = !retry && !props.template.shuffle
  if (props.template.seconds) {
    left.value = props.template.seconds
    deadline = Date.now() + left.value * 1000
    timer = window.setInterval(tick, 250)
  }
  void nextTick(() => field.value?.focus())
}

/** 按截止时间计算倒计时，后台标签休眠后也不能在过期时提交。 */
function tick() {
  left.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
  if (!left.value) finish(true)
}

function grade(skip: boolean | Event) {
  if (!playing.value) return
  if (props.template.seconds && Date.now() >= deadline) { finish(true); return }
  if (skip !== true && !answer.value.trim()) return
  const expected = props.template.reverse ? current.value.term : current.value.meaning
  const right = skip !== true && expected.toLowerCase() === answer.value.trim().toLowerCase()
  const missed = new Set(props.data.missed)
  const id = order.value[cursor.value]
  if (right) { hits++; missed.delete(id) } else missed.add(id)
  // 未作答的题不推进进度；错词重练也不改变下一轮顺序学习的位置。
  const next = sequential ? (id + 1) % props.data.deck.length : props.data.next
  emit('change',{ ...props.data, next, practiced: props.data.practiced + 1, correct: props.data.correct + Number(right), missed: [...missed] })
  notice.value = right ? '答对了。' : '参考答案：' + expected + '。'
  cursor.value++
  answer.value = ''
  if (!playing.value) finish(false)
  else void nextTick(() => field.value?.focus())
}

function finish(expired: boolean) {
  window.clearInterval(timer)
  const done = cursor.value
  notice.value = (expired ? '时间到。' : notice.value) + '本轮已答 ' + done + ' 题，答对 ' + hits + ' 题。'
  order.value = []
  cursor.value = 0
}
</script>
