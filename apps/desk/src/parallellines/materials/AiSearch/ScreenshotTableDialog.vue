<template>
  <dialog ref="dialog" class="screenshot-table" aria-label="截图转表格" @close="emit('close')">
    <header>
      <h2>截图转表格</h2>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>

    <p v-if="result.fallbackText !== undefined">
      无法确认行列结构。无边框、合并单元格、断线或过大的表格可对照原图手工填写，也可以裁剪后重试。
    </p>
    <p v-else>请对照原图核对文字和数字，再复制或导出。图片只在本机识别。</p>
    <p v-if="result.uncertain.length" class="uncertain">
      {{ result.uncertain.join('、') }} 识别不确定，已留空。
    </p>

    <details open>
      <summary>原始截图</summary>
      <img :src="imageUrl" alt="用于核对单元格的原始截图">
    </details>
    <details v-if="result.fallbackText">
      <summary>参考识别文字</summary>
      <textarea :value="result.fallbackText" aria-label="参考识别文字" readonly rows="3"></textarea>
    </details>

    <div class="table-scroll" role="region" aria-label="可编辑表格" tabindex="0">
      <table>
        <thead>
          <tr>
            <td></td>
            <th v-for="(_, column) in rows[0]" :key="column" scope="col">{{ columnName(column) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in rows" :key="r">
            <th scope="row">{{ r + 1 }}</th>
            <td v-for="(_, c) in row" :key="c">
              <input v-model="row[c]" type="text" maxlength="32767"
                :aria-label="columnName(c) + (r + 1)"
                :class="{ uncertain: result.uncertain.includes(columnName(c) + (r + 1)) && !row[c] }"
                @keydown.stop @paste.stop>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="table-actions">
      <button type="button" :disabled="rows.length >= MAX_TABLE_ROWS" @click="rows.push(rows[0].map(() => ''))">加一行</button>
      <button type="button" :disabled="rows[0].length >= MAX_TABLE_COLUMNS" @click="rows.forEach(row => row.push(''))">加一列</button>
      <button type="button" :disabled="rows.length < 2 || rows[rows.length - 1].some(Boolean)" @click="rows.pop()">删末尾空行</button>
      <button type="button" :disabled="rows[0].length < 2 || rows.some(row => row[row.length - 1])" @click="rows.forEach(row => row.pop())">删末尾空列</button>
    </div>
    <footer class="table-actions">
      <button type="button" :disabled="!hasData" @click="copyTable">复制 TSV</button>
      <button type="button" :disabled="!hasData || exporting" @click="downloadTable">导出 .xlsx</button>
      <span role="status">{{ status }}</span>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { MAX_TABLE_COLUMNS, MAX_TABLE_ROWS } from './screenshotGrid'
import { tableToTsv, type ScreenshotTable } from './screenshotTable'

const props = defineProps<{ file: File; result: ScreenshotTable; open: boolean }>()
const emit = defineEmits<{ (event: 'close'): void }>()
const dialog = ref<HTMLDialogElement>()
const imageUrl = URL.createObjectURL(props.file)
const rows = ref(props.result.rows.map(row => row.slice()))
const hasData = computed(() => rows.value.some(row => row.some(value => value.trim())))
const status = ref('')
const exporting = ref(false)
const columnName = (column: number) => String.fromCharCode(65 + column)

const showDialog = () => {
  if (props.open && !dialog.value?.open) {
    status.value = ''
    dialog.value?.showModal()
  }
}
onMounted(showDialog)
watch(() => props.open, showDialog)
onUnmounted(() => URL.revokeObjectURL(imageUrl))

async function copyTable() {
  try {
    await navigator.clipboard.writeText(tableToTsv(rows.value))
    status.value = '已复制，可直接粘贴到 Excel'
  } catch {
    status.value = '无法写入剪贴板，请导出 .xlsx'
  }
}

async function downloadTable() {
  if (exporting.value) return
  const snapshot = rows.value.map(row => row.slice())
  exporting.value = true
  status.value = ''
  try {
    const { exportScreenshotTable } = await import('./exportScreenshotTable')
    exportScreenshotTable(snapshot)
    status.value = '已生成 .xlsx'
  } catch {
    status.value = '导出失败，请重试'
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped>
.screenshot-table {
  box-sizing: border-box;
  width: min(760px, calc(100% - 24px));
  max-height: 88vh;
  max-height: 88dvh;
  padding: 16px;
  border: 1px solid #455773;
  border-radius: 14px;
  background: #182538;
  color: #f8fafc;
  font: 14px/1.5 system-ui, sans-serif;
  overflow: auto;
}
.screenshot-table::backdrop { background: rgb(9 15 27 / 65%); }
header, .table-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
header { justify-content: space-between; }
h2 { margin: 0; font-size: 18px; }
p { margin: 8px 0; }
details { margin: 8px 0; }
summary { cursor: pointer; }
img { display: block; max-width: 100%; max-height: 180px; object-fit: contain; margin-top: 6px; }
textarea { box-sizing: border-box; width: 100%; margin-top: 6px; }
.table-scroll { overflow: auto; max-height: 40vh; margin: 12px 0; }
table { border-collapse: collapse; min-width: 100%; }
th, td { padding: 2px; border: 1px solid #526178; }
th { padding: 2px 8px; text-align: center; }
td:has(input) { padding: 0; }
input {
  box-sizing: border-box;
  min-width: 110px;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid transparent;
  background: #f8fafc;
  color: #182538;
  font: inherit;
}
input.uncertain { background: #fff2be; }
p.uncertain { color: #ffe29a; }
button {
  min-height: 34px;
  padding: 4px 9px;
  border: 1px solid #526178;
  border-radius: 7px;
  background: #243650;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
button:disabled { opacity: 0.55; cursor: default; }
footer { margin-top: 12px; }
</style>
