<template>
  <dialog ref="dialog" class="meeting-dialog" aria-label="会议整理" @close="emit('close')" @click.stop>
    <header>
      <div><h2>会议整理</h2><p>核对原文，整理摘要、决议和待办，最后只保存勾选的事项。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>
    <ol class="meeting-steps" aria-label="会议整理进度">
      <li v-for="(label,index) in ['准备原文','核对纪要','确认待办','保存结果']" :key="label"
        :aria-current="step===index+1 ? 'step' : undefined">{{ index+1 }}. {{ label }}</li>
    </ol>
    <p v-if="!scope" class="notice" role="status">当前账号尚未确认，暂不读取或写入工作台资料。</p>

    <div v-else class="meeting-body">
      <section v-if="step===1" class="stage" aria-label="准备会议原文" @paste.stop="pasteScreenshot">
        <label>会议文字
          <textarea v-model="notes" rows="7" aria-label="会议文字"
            placeholder="例如：决议：本周先验证灰度。&#10;待办：王莉负责补齐发布说明；截止：2026-12-28 10:00"></textarea>
        </label>
        <p class="minor">可直接粘贴会议文字或截图。最多 12000 字符、160 行；截图只在本机识别。</p>
        <input ref="picker" type="file" hidden accept="image/png,image/jpeg,image/webp,image/bmp" @change="pickScreenshot">
        <button v-if="!preview" type="button" @click="picker?.click()">选择会议截图</button>
        <section v-else aria-label="对照会议截图">
          <div class="meeting-image" tabindex="0"><img :src="preview" alt="会议截图原件" :class="{ zoom:actualSize }"></div>
          <div class="actions">
            <button v-if="recognized===null" type="button" :disabled="reading" @click="readScreenshot">{{ reading?'本机取字中…':'本机取字' }}</button>
            <button type="button" :aria-pressed="actualSize" @click="actualSize=!actualSize">{{ actualSize?'适应宽度':'放大原图' }}</button>
            <button type="button" @click="clearScreenshot">{{ reading?'取消取字并移除':'移除截图' }}</button>
          </div>
          <label v-if="recognized!==null">截图文字 · 对照原图校正
            <textarea rows="5" v-model="recognized" aria-label="截图文字"></textarea>
          </label>
        </section>
        <p v-if="imageError" class="notice" role="alert">{{ imageError }}</p>
      </section>

      <section v-else-if="step===2 && review" class="stage" aria-label="核对会议纪要">
        <div class="two-columns">
          <section aria-label="会议摘要">
            <h3>摘要摘录</h3>
            <p class="minor">引用原文，不推断会议结论。</p>
            <blockquote v-for="(item,index) in review.summary" :key="index">
              <small>第 {{ item.line }} 行</small><p>{{ item.quote }}</p>
            </blockquote>
          </section>
          <section aria-label="会议决议">
            <h3>决议</h3>
            <p v-if="!review.decisions.length" class="minor">没有找到明确决议，可从下方原文补选。</p>
            <label v-for="(item,index) in review.decisions" :key="index" class="choice">
              <input v-model="decisions" type="checkbox" :value="index" :disabled="running">
              <span><small>第 {{ item.line }} 行</small> {{ item.quote }}</span>
            </label>
          </section>
        </div>
        <button type="button" @click="copyMinutes">复制摘要与所选决议</button>
        <section class="task-candidates" aria-label="候选待办">
          <h3>候选待办 · 已选 {{ actions.length }}/10</h3>
          <p v-if="!review.actions.length" class="minor">未识别到明确行动项，可从下方原文指定，或在确认额度后使用模型整理。</p>
          <p v-if="review.actions.length>10" class="notice">找到 {{ review.actions.length }} 条候选。请勾选不超过 10 条进入草稿，不会自动截取。</p>
          <label v-for="(item,index) in review.actions" :key="index" class="choice candidate">
            <input type="checkbox" :aria-label="'采用候选待办 ' + (index+1)" :checked="actions.includes(index)"
              :disabled="running || !actions.includes(index) && actions.length>=10"
              @change="toggleAction(index,($event.target as HTMLInputElement).checked)">
            <span>
              <strong>{{ item.title }}</strong>
              <small>第 {{ item.line }} 行 · {{ item.responsible || '负责人待确认' }} · {{ item.date ? [item.date,item.time].filter(Boolean).join(' ') : '期限待确认' }}</small>
              <span class="quote">{{ item.quote }}</span>
            </span>
          </label>
        </section>
        <details>
          <summary>查看原文、补充决议或行动项</summary>
          <ol class="source-lines">
            <li v-for="row in lines?.filter(row=>row.text)" :key="row.line">
              <span><small>第 {{ row.line }} 行</small> {{ row.text }}</span>
              <div class="actions">
                <button type="button" :disabled="running || review.decisions.some(item=>item.line===row.line)" @click="markLine(row,'decision')">记为决议</button>
                <button type="button" :disabled="running || review.actions.some(item=>item.line===row.line)" @click="markLine(row,'action')">记为待办</button>
              </div>
            </li>
          </ol>
        </details>
        <section class="ai-choice" aria-label="可选模型整理">
          <p v-if="!mayUseModel" class="minor">当前模型整理不可用，仍可本机整理和保存到可用的本机待办。</p>
          <button v-else-if="!aiOpen && !modelUsed" type="button" :disabled="heldCharge" @click="aiOpen=true">选择原文并预览模型整理</button>
          <template v-if="aiOpen && !modelUsed">
            <h3>模型整理 · 仅发送勾选行</h3>
            <p class="minor">最多选 24 行且合计长度受限。一次生成会整理所选原文，并替换本次纪要草稿。不会发送截图、文件名或已有清单，不会自动添加待办。</p>
            <div class="model-lines" role="group" aria-label="选择发送的原文">
              <label v-for="row in lines?.filter(row=>row.text)" :key="row.line" class="choice">
                <input type="checkbox" :checked="chosenLines.includes(row.line)"
                  :disabled="running || !chosenLines.includes(row.line) && chosenLines.length>=24"
                  @change="toggleModelLine(row.line,($event.target as HTMLInputElement).checked)">
                <span><small>第 {{ row.line }} 行</small> {{ row.text }}</span>
              </label>
            </div>
            <p v-if="chosenLines.length && !prompt" class="notice">所选文字超过本次发送上限，请少选一些。</p>
            <label class="choice"><input v-model="confirmed" type="checkbox" :disabled="running || heldCharge || !prompt">
              <span>我确认只发送勾选的原文，并同意使用当前账号额度。</span>
            </label>
            <button type="button" class="primary" :disabled="!confirmed || !prompt || running || heldCharge" @click="generate">确认发送一次</button>
            <button v-if="running" type="button" @click="stopModel">停止等待</button>
          </template>
          <p v-if="credit || heldCharge" role="status">{{ credit || '上一笔整理请求的结算待核对。' }}</p>
          <button v-if="heldCharge && !running" type="button" @click="reconcile">已核对钱包，允许新请求</button>
        </section>
      </section>

      <section v-else-if="step===3" class="stage" aria-label="确认待办草稿">
        <label>保存到
          <select :value="selectedCard" :disabled="saveState!=='idle'" @change="chooseTarget(($event.target as HTMLSelectElement).value)">
            <option value="" disabled>选择目标待办卡片</option>
            <option v-for="item in targets" :key="item.id" :value="item.id">{{ item.label }} · {{ item.kind==='cloud'?'云清单':'本机' }}</option>
          </select>
        </label>
        <p v-if="!targets.length" class="notice">没有可写入的当前工作台卡片。你可以返回核对或复制纪要；不自动创建卡片。</p>
        <p v-else-if="target && !target.writable" class="notice">所选云清单正在同步或有未确认的修改，请到卡片先核对。</p>
        <p class="minor">逐条勾选并确认日期。只保存事项、负责人和日期时间，不写入整段会议原文、截图或提醒；选云清单时会同步到当前账号。</p>
        <ol class="drafts">
          <li v-for="(row,index) in rows" :key="row.sourceIndex">
            <label class="choice"><input v-model="row.selected" type="checkbox" :aria-label="'保存第 '+(index+1)+' 条'" :disabled="saveState!=='idle'">
              第 {{ index+1 }} 条 · 原文第 {{ row.line }} 行
            </label>
            <p class="quote">{{ row.quote }}</p>
            <label>事项 <input v-model="row.content" :aria-label="'第 '+(index+1)+' 条事项'" maxlength="150" :disabled="saveState!=='idle'"></label>
            <label>负责人（可空） <input v-model="row.responsible" :aria-label="'第 '+(index+1)+' 条负责人'" maxlength="24" :disabled="saveState!=='idle'"></label>
            <div class="two-columns date-fields">
              <label>期限日期 <input v-model="row.date" type="date" :aria-label="'第 '+(index+1)+' 条日期'" :disabled="saveState!=='idle'"></label>
              <label>期限时刻（可空） <input v-model="row.time" type="time" :aria-label="'第 '+(index+1)+' 条时间'" :disabled="saveState!=='idle'"></label>
            </div>
            <p v-if="issues[index]" class="notice" role="status">{{ issues[index] }}</p>
          </li>
        </ol>
      </section>

      <section v-else-if="step===4" class="stage" aria-label="保存结果">
        <h3>已添加 {{ receipt.length }} 条待办</h3>
        <ul><li v-for="(item,index) in receipt" :key="index">{{ item.date }} {{ item.time }} · {{ item.content }}</li></ul>
      </section>
    </div>
    <p v-if="message" class="notice" role="status">{{ message }}</p>
    <footer v-if="scope" class="actions">
      <button v-if="step===1" type="button" class="primary" :disabled="!notes.trim() && !recognized?.trim() || reading || !!preview && !recognized?.trim()" @click="enterReview">核对会议纪要</button>
      <template v-if="step===2">
        <button type="button" :disabled="running" @click="step=1">返回原文</button>
        <button type="button" class="primary" :disabled="!actions.length || running" @click="enterDraft">预览待办草稿（{{ actions.length }}）</button>
      </template>
      <template v-if="step===3">
        <button type="button" :disabled="saveState!=='idle'" @click="step=2">返回核对</button>
        <button type="button" class="primary" :disabled="!target?.writable || !selected.length || issues.some(Boolean) || saveState!=='idle'" @click="confirmSave">
          {{ saveState==='writing'?'正在保存…':saveState==='unknown'?'保存待核对':'确认保存（'+selected.length+'）' }}
        </button>
      </template>
      <button v-if="step===4" type="button" @click="dialog?.close()">完成</button>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useMeetingTemplate } from './useMeetingTemplate'

const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>()
const {
  scope,step,notes,message,review,actions,decisions,rows,receipt,saveState,selectedCard,targets,target,selected,issues,lines,
  screenshot,chosenLines,aiOpen,confirmed,running,modelUsed,heldCharge,credit,prompt,mayUseModel,
  enterReview,markLine,toggleAction,chooseTarget,enterDraft,copyMinutes,toggleModelLine,generate,stopModel,reconcile,confirmSave,
}=useMeetingTemplate()
const {picker,preview,actualSize,recognized,reading,imageError,pasteScreenshot,pickScreenshot,readScreenshot,clearScreenshot}=screenshot
onMounted(()=>dialog.value?.showModal())
</script>

<style scoped>
.meeting-dialog {
  width:min(870px,calc(100% - 24px)); max-height:90dvh; box-sizing:border-box; overflow:hidden;
  padding:clamp(12px,2.2vw,20px); border:1px solid #455773; border-radius:14px;
  background:var(--desk-theme-surface,#182538); color:var(--desk-theme-text,#f1f5fd); font:14px/1.55 system-ui,sans-serif;
}
.meeting-dialog[open] { display:flex; flex-direction:column; }
.meeting-dialog::backdrop { background:rgb(9 15 27 / 64%); }
header,.actions { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
header { justify-content:space-between; }
h2,h3,p,blockquote { margin:4px 0; }
h2 { font-size:20px; }
h3 { font-size:16px; }
.meeting-steps { list-style:none; padding:0; margin:8px 0; display:flex; gap:5px; flex-wrap:wrap; }
.meeting-steps li { border:1px solid #455773; border-radius:6px; padding:3px 7px; font-size:12px; }
.meeting-steps [aria-current] { background:#255b90; color:#fff; font-weight:650; }
.meeting-body { min-height:0; overflow:auto; padding:2px; }
.stage { display:grid; gap:9px; justify-items:start; min-width:0; }
.stage > * { max-width:100%; box-sizing:border-box; }
.stage > label,.stage > section,.stage > details,.two-columns,.drafts { width:100%; }
.two-columns { display:grid; gap:8px; grid-template-columns: repeat(2,minmax(0,1fr)); }
.date-fields { margin-top:5px; }
label:not(.choice) { display:grid; gap:3px; min-width:0; }
textarea,input:not([type='checkbox']),select { box-sizing:border-box; min-width:0; width:100%; font:inherit; padding:5px 7px; background:#f8fafc; color:#182538; border:1px solid #627e9f; border-radius:6px; }
textarea { resize:vertical; }
button { min-height:34px; padding:4px 9px; border:1px solid #526c8c; border-radius:7px; font:inherit; background:#243650; color:#f1f5fd; }
button:not(:disabled),summary { cursor:pointer; }
button:disabled { opacity:.56; }
button:focus-visible,summary:focus-visible,textarea:focus-visible,input:focus-visible,select:focus-visible { outline:2px solid #79baff; outline-offset:2px; }
.primary { background:#255b90; color:#fff; }
.minor,small { color:var(--desk-theme-muted,#c6d4e9); font-size:12px; }
.notice { color:#ffd89b; background:#322b29; padding:5px 7px; border-radius:5px; overflow-wrap:anywhere; }
.quote { white-space:pre-wrap; overflow-wrap:anywhere; }
.choice { display:flex; gap:6px; align-items:baseline; overflow-wrap:anywhere; margin-block:5px; }
.candidate small,.candidate .quote { display:block; }
blockquote,.task-candidates,.ai-choice,.drafts li { border:1px solid #455773; border-radius:6px; padding:7px; }
.drafts,.source-lines { margin:0; padding-inline-start:20px; }
.drafts li,.source-lines li { margin-bottom:8px; }
.model-lines,.source-lines { max-height:205px; overflow:auto; }
.meeting-image { max-height:38dvh; overflow:auto; background:#0c1420; }
.meeting-image img { display:block; max-width:100%; height:auto; }
.meeting-image img.zoom { max-width:none; }
footer { border-top:1px solid #455773; margin-top:8px; padding-top:6px; justify-content:flex-end; }
@media(max-width:640px) { .two-columns:not(.date-fields) { grid-template-columns:1fr; } }
</style>
