<template>
  <section class="micro-tool" :aria-label="heading">
    <header><strong>{{ heading }}</strong><small>仅在本机处理</small></header>
    <template v-if="kind === 'json'">
      <textarea v-model="input" aria-label="输入 JSON" placeholder="粘贴 JSON" maxlength="100000" spellcheck="false" />
      <div class="actions">
        <button type="button" @click="run(false)">格式化</button>
        <button type="button" @click="run(true)">压缩</button>
      </div>
    </template>
    <form v-else @submit.prevent="run()">
      <select v-model="mode" aria-label="输入格式">
        <option value="s">Unix 秒</option><option value="ms">Unix 毫秒</option><option value="iso">ISO 日期时间</option>
      </select>
      <input v-model="input" aria-label="输入日期或时间戳" :placeholder="hint" maxlength="40" autocomplete="off" spellcheck="false">
      <div class="actions"><button type="submit">换算</button><button type="button" @click="now">当前时间</button></div>
    </form>
    <p v-if="problem" role="status">{{ problem }}</p>
    <textarea v-if="output" :value="output" aria-label="转换结果" readonly />
    <button v-if="output" type="button" @click="copy($event)">复制结果</button>
    <small v-if="notice" role="status">{{ notice }}</small>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { convertTimestamp, formatJson } from './model'
const { kind } = defineProps<{ kind: 'json' | 'time' }>()
const heading = kind === 'json' ? 'JSON 格式化' : '时间戳换算'
const mode = ref<'s' | 'ms' | 'iso'>('s')
const hint = computed(() => mode.value === 'iso' ? '1970-01-01T08:00:00+08:00' : mode.value === 'ms' ? '1760000000000' : '1760000000')
const input = ref('')
const output = ref('')
const problem = ref('')
const notice = ref('')
watch([input, mode], () => { output.value = ''; problem.value = ''; notice.value = '' }, { flush: 'sync' })
function run(compact = false) {
  problem.value = ''
  notice.value = ''
  try {
    if (kind === 'json') output.value = formatJson(input.value, compact)
    else {
      const result = convertTimestamp(input.value, mode.value)
      output.value = ['UTC: ' + result.iso, 'Unix 秒: ' + result.seconds, 'Unix 毫秒: ' + result.ms].join('\n')
    }
  } catch (err) {
    output.value = ''
    problem.value = kind === 'json' ? (err instanceof Error && err.message === 'limit' ? 'JSON 过大或嵌套过深' : '请输入有效的 JSON') : '输入无效；日期需含时区，秒最多保留 3 位小数。'
  }
}
function now() { mode.value = 'ms'; input.value = String(Date.now()); run() }
async function copy(event: MouseEvent) {
  const owner = (event.currentTarget as HTMLButtonElement)?.ownerDocument.defaultView
  try { if (!owner?.navigator.clipboard) throw new Error('clipboard'); await owner.navigator.clipboard.writeText(output.value); notice.value = '已复制' }
  catch { notice.value = '无法自动复制，请选中结果手动复制' }
}
</script>
<style scoped>
.micro-tool { box-sizing: border-box; display: flex; flex-direction: column; gap: 8px; align-items: stretch; height: 100%; overflow: auto; padding: 16px; color: #f8fafc; background: rgba(15, 23, 42, 0.65); border-radius: inherit; font-size: 14px; }
header, .actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; align-items: center; }
.actions { justify-content: flex-start; }
small { color: #dbeafe; }
form { display: grid; gap: 8px; }
textarea, input, select, button { box-sizing: border-box; border: 1px solid #8296b0; border-radius: 6px; padding: 4px 7px; color: inherit; background: #263951; max-width: 100%; min-width: 0; }
textarea { min-height: 60px; width: 100%; resize: vertical; font-family: monospace; }
textarea::placeholder, input::placeholder { color: #bdcce0; }
button { cursor: pointer; align-self: flex-start; }
:where(button, input, select, textarea):focus-visible { outline: 2px solid #e0f2fe; outline-offset: 2px; }
p { margin: 0; }
</style>
