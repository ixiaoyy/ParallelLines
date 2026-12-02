<template>
  <section class="first-run-band" aria-labelledby="desk-first-run-heading">
    <div class="first-run-panel">
      <div class="first-run-copy">
        <h1 id="desk-first-run-heading">上班打开浏览器的第一页</h1>
        <p>看清今天，顺手办点小事，累了放松一下。</p>
      </div>
      <div v-if="!editing" class="first-run-actions">
        <button type="button" class="primary" @click="begin">设置下班时间和发薪日</button>
        <button type="button" class="quiet" @click="$emit('finish')">以后再说</button>
      </div>
      <form v-else class="first-run-form" aria-label="设置下班时间和发薪日" @submit.prevent="save">
        <label>下班时间
          <input ref="workField" v-model="draftEnd" required type="time" step="60">
        </label>
        <label>每月发薪日
          <input v-model="draftPay" required type="number" min="1" max="31" step="1" inputmode="numeric">
        </label>
        <div class="first-run-actions">
          <button class="primary" type="submit">保存并开始</button>
          <button class="quiet" type="button" @click="$emit('finish')">跳过</button>
        </div>
      </form>
    </div>
  </section>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'

const props = defineProps<{ workEnd: string, paydayDay: number }>()
const emit = defineEmits<{
  (event: 'finish'): void
  (event: 'save', value: { workEnd: string, paydayDay: number }): void
}>()
const editing = ref(false)
const draftEnd = ref('')
const draftPay = ref<number | string>('')
const workField = ref<HTMLInputElement>()
async function begin() {
  draftEnd.value = props.workEnd
  draftPay.value = props.paydayDay
  editing.value = true
  await nextTick()
  workField.value?.focus()
}
function save() {
  const paydayDay = Number(draftPay.value)
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draftEnd.value)) return
  if (!Number.isInteger(paydayDay) || paydayDay < 1 || paydayDay > 31) return
  emit('save', { workEnd: draftEnd.value, paydayDay })
}
</script>

<style scoped>
.first-run-band { position: relative; z-index: 3; padding: 64px 16px 0; }
.first-run-panel {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
  gap: 14px; max-width: 1120px; margin: auto; padding: 15px 18px;
  border-radius: 16px; border: 1px solid rgb(255 255 255 / .22);
  color: var(--desk-theme-text, #f1f5f9); background: var(--desk-theme-surface, #202b40);
  box-sizing: border-box;
}
.first-run-copy h1 { font-size: 17px; line-height: 1.4; margin: 0; font-weight: 700; }
.first-run-copy p { font-size: 13px; line-height: 1.5; margin: 4px 0 0; }
.first-run-form, .first-run-actions { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.first-run-form label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
.first-run-form input {
  height: 44px; padding: 0 8px; border: 1px solid #b9c7dd; border-radius: 8px;
  color: #172437; background: #fff; font: inherit; min-width: 0; box-sizing: border-box;
}
.first-run-form input[type='number'] { width: 92px; }
.first-run-actions button {
  min-height: 44px; border-radius: 9px; border: 1px solid transparent;
  padding: 0 12px; color: inherit; font: inherit; font-size: 13px; cursor: pointer;
}
.first-run-actions .primary { color: #fff; background: #245bb4; }
.first-run-actions .quiet { background: transparent; border-color: currentColor; }
.first-run-band :is(button,input):focus-visible { outline: 2px solid #87bcff; outline-offset: 3px; }
@media (max-width: 959px) { .first-run-band { max-width: 720px; margin: auto; box-sizing: border-box; } }
@media (max-width: 410px) { .first-run-panel { padding: 12px; } }
</style>
