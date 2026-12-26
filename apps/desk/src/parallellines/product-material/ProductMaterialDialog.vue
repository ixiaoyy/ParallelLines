<template>
  <dialog ref="dialog" class="product-material" aria-label="商品资料整理" @close="emit('close')" @click.stop>
    <header>
      <div><h2>商品资料整理</h2><p>把商品描述和标签图整理成 Excel。只在本机取字，疑点核对后才导出。</p></div>
      <button type="button" @click="dialog?.close()">关闭</button>
    </header>
    <ol class="material-steps" aria-label="商品资料整理进度">
      <li v-for="(label,index) in ['添加资料','核对字段','预览与导出']" :key="label"
        :aria-current="step===index+1?'step':undefined">{{ index+1 }}. {{ label }}</li>
    </ol>

    <p v-if="!owner" class="notice" role="status">当前账号尚未确认，切换前的商品资料已撤下。</p>
    <div v-else ref="body" class="material-body">
      <div v-if="step!==3" class="product-tabs" role="group" aria-label="选择商品">
        <button v-for="(item,index) in inputs" :key="item.id" type="button" :aria-pressed="active===item.id"
          @click="select(item.id)">商品 {{ index+1 }}{{ step===2 && issues[item.id] ? ' · 待核对' : '' }}</button>
        <button v-if="step===1" type="button" :disabled="inputs.length>=productLimits.items" @click="addProduct">添加一件商品</button>
      </div>

      <section v-if="step===1 && current" class="stage" aria-label="商品原始资料">
        <div class="line-actions">
          <h3>商品 {{ activeNumber }} 的资料</h3>
          <button type="button" @click="removeProduct(current.id)">移除这件商品</button>
        </div>
        <label>商品描述
          <textarea :value="current.description" :maxlength="productLimits.description" rows="5"
            placeholder="例如：品名：随行水杯；货号：0007；规格：500 mL；颜色：蓝色"
            @input="describe(($event.target as HTMLTextAreaElement).value)"></textarea>
        </label>
        <p class="minor">可粘贴带字段标签的描述，也可添加包装或标签图。每件最多 3 张，整批最多 12 件、24 张、64 MiB。</p>
        <div class="line-actions">
          <button type="button" :disabled="current.images.length>=productLimits.perItem" @click="picker?.click()">添加商品图片</button>
          <input ref="picker" type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/bmp" @change="pickImages">
          <button v-if="reading" type="button" @click="cancelRead">取消本次取字</button>
        </div>
        <div v-for="image in current.images" :key="image.id" class="attachment">
          <img :src="image.url" :alt="image.file.name">
          <div>
            <strong>{{ image.file.name }}</strong>
            <p class="minor">{{ reading===image.id?'本机取字中…':image.state==='ready'?'已读取标签文字':image.state==='skipped'?'不参与字段提取':image.state==='error'?'未读到可用文字':'尚未取字' }}</p>
            <div class="line-actions">
              <button v-if="image.state!=='skipped'" type="button" :disabled="!!reading" :aria-label="'本机取字 '+image.file.name"
                @click="readImage(image)">{{ image.state==='ready'?'重新取字':'本机取字' }}</button>
              <button type="button" @click="skipImage(image)">{{ image.state==='skipped'?'恢复提取':'不提取此图' }}</button>
              <button type="button" :aria-label="'移除图片 '+image.file.name" @click="removeImage(image.id)">移除</button>
            </div>
            <details v-if="image.parts.length">
              <summary>查看识别原文</summary>
              <p v-for="(part,index) in image.parts" :key="index" class="quote">第 {{ index+1 }} 段{{ part.needsReview?' · 识别有疑点':'' }}：{{ part.text }}</p>
            </details>
          </div>
        </div>
      </section>

      <section v-else-if="step===2 && currentReview" class="stage" aria-label="核对商品字段">
        <h3>商品 {{ activeNumber }} · 核对字段</h3>
        <p class="minor">同字段读到不同值或只来自图片时，不自动确认。选用有依据的值、手工核对，或明确留空。</p>
        <p v-if="issues[currentReview.id]" class="notice">{{ issues[currentReview.id] }}</p>
        <aside v-if="proof" ref="proofPanel" tabindex="-1" class="proof" aria-label="查看图片出处">
          <div class="line-actions"><strong>{{ originLocation(proof.origin) }}</strong><button type="button" @click="proof=undefined">收起原图</button></div>
          <div class="image-proof">
            <img :src="proof.image.url" :alt="proof.image.file.name">
            <span v-if="proof.origin.region" class="mark" :style="regionStyle(proof.origin.region)" aria-hidden="true"></span>
          </div>
          <p class="quote">{{ proof.origin.quote }}</p>
        </aside>
        <ol class="fields">
          <li v-for="{key,label} in productFields" :key="key" :class="{ pending:fieldPending(currentReview.fields[key]) }">
            <div class="field-head">
              <strong>{{ label }}</strong>
              <span>{{ fieldPending(currentReview.fields[key]) ? '待核对' : fieldValue(currentReview.fields[key]) || '留空' }}</span>
            </div>
            <details v-if="currentReview.fields[key].choices.length" :open="fieldPending(currentReview.fields[key]) || undefined">
              <summary>原文候选（{{ currentReview.fields[key].choices.length }}）</summary>
              <div class="candidate-list">
                <div v-for="(candidate,index) in currentReview.fields[key].choices" :key="index" class="candidate">
                  <button type="button" :aria-label="'采用'+label+' '+candidate.value"
                    :aria-pressed="currentReview.fields[key].choice?.kind==='candidate' && currentReview.fields[key].choice?.index===index"
                    @click="choose(key,{kind:'candidate',index})">采用 {{ candidate.value }}</button>
                  <div v-for="(origin,i) in candidate.origins" :key="i" class="source">
                    <span class="minor">{{ originLocation(origin) }}{{ origin.needsReview ? ' · OCR 有疑点' : '' }}</span>
                    <button v-if="origin.imageId" type="button" @click="reveal(origin)">对照原图</button>
                    <p class="quote">{{ origin.quote }}</p>
                  </div>
                </div>
              </div>
            </details>
            <div class="line-actions">
              <button type="button" :aria-label="'人工输入'+label" @click="startManual(key)">{{ label }}手填</button>
              <button v-if="currentReview.fields[key].choice?.kind!=='blank'" type="button" :aria-label="'确认'+label+'留空'"
                @click="choose(key,{kind:'blank'}); editing=undefined">确认留空</button>
            </div>
            <form v-if="editing===key" class="manual" @submit.prevent="applyManual(key)">
              <label>{{ label }}手工值<input v-model="manual" :maxlength="productLimits.field"></label>
              <button class="primary" type="submit">确认手填</button>
            </form>
          </li>
        </ol>
      </section>

      <section v-else-if="step===3" class="stage" aria-label="商品表格预览">
        <h3>预览 · {{ rows.length }} 件商品</h3>
        <p>只导出核对后的字段，缺失保留空白。货号、条码和价格原文保持文本；依据表包含采用的短原文和位置，不含图片或完整描述。</p>
        <div class="table-scroll" role="region" aria-label="商品资料表预览" tabindex="0">
          <table>
            <thead><tr><th scope="col">商品序号</th><th v-for="{key,label} in productFields" :key="key" scope="col">{{ label }}</th></tr></thead>
            <tbody><tr v-for="(row,index) in rows" :key="row.id"><th scope="row">{{ index+1 }}</th>
              <td v-for="{key} in productFields" :key="key">{{ fieldValue(row.fields[key]) }}</td></tr></tbody>
          </table>
        </div>
      </section>
    </div>

    <p v-if="status" class="notice" role="status">{{ status }}</p>
    <footer v-if="owner" class="line-actions">
      <button v-if="step===1" class="primary" type="button" :disabled="!!reading" @click="prepare">开始核对字段</button>
      <template v-else-if="step===2">
        <span>已核对 {{ rows.length-Object.keys(issues).length }}/{{ rows.length }} 件</span>
        <button type="button" @click="go(1)">返回资料</button>
        <button class="primary" type="button" :disabled="!!Object.keys(issues).length" @click="go(3)">预览商品表格</button>
      </template>
      <template v-else>
        <button type="button" :disabled="exporting" @click="go(2)">继续核对</button>
        <button class="primary" type="button" :disabled="exporting" @click="download">下载商品 Excel</button>
      </template>
    </footer>
  </dialog>
</template>

<script setup lang="ts">
import { computed,nextTick,onMounted,ref,watch } from 'vue'
import type { DocumentRegion } from '../materials/AiSearch/screenshotDocument'
import { fieldPending,fieldValue,originLocation,productFields,productLimits,validFieldValue,type Origin,type ProductField } from './productReview'
import { useProductMaterial } from './useProductMaterial'

const emit=defineEmits<{close:[]}>()
const dialog=ref<HTMLDialogElement>()
const picker=ref<HTMLInputElement>()
const body=ref<HTMLDivElement>()
const proofPanel=ref<HTMLElement>()
const editing=ref<ProductField>()
const manual=ref('')
const {owner,inputs,active,current,step,rows,currentReview,issues,status,reading,exporting,proof,
  addProduct,removeProduct,describe,addImages,removeImage,skipImage,readImage,cancelRead,prepare,choose,
  confirmManual,showProof,go,download}=useProductMaterial()
const activeNumber=computed(()=>inputs.value.findIndex(item=>item.id===active.value)+1)

onMounted(()=>dialog.value?.showModal())
watch([step,active],()=>{editing.value=undefined;void nextTick(()=>body.value?.scrollTo({top:0}))})
function select(id:string){active.value=id;proof.value=undefined}
function pickImages(event:Event){
  const input=event.target as HTMLInputElement
  const files=Array.from(input.files??[])
  input.value=''
  addImages(files)
}
function startManual(key:ProductField){
  editing.value=key
  manual.value=currentReview.value?fieldValue(currentReview.value.fields[key]):''
}
function applyManual(key:ProductField){
  confirmManual(key,manual.value)
  if(validFieldValue(manual.value))editing.value=undefined
}
function reveal(origin:Origin){
  showProof(origin)
  void nextTick(()=>{
    proofPanel.value?.focus({preventScroll:true})
    proofPanel.value?.scrollIntoView({block:'nearest'})
  })
}
function regionStyle(region:DocumentRegion){
  return {left:region.x*100+'%',top:region.y*100+'%',width:region.width*100+'%',height:region.height*100+'%'}
}
</script>

<style scoped>
.product-material {
  width:min(900px,calc(100% - 24px)); max-height:89dvh; box-sizing:border-box; padding:clamp(12px,2.2vw,20px);
  overflow:hidden; border:1px solid #455773; border-radius:14px; background:var(--desk-theme-surface,#182538);
  color:var(--desk-theme-text,#f1f5fd); font:14px/1.55 system-ui,sans-serif;
}
.product-material[open] { display:flex; flex-direction:column; }
.product-material::backdrop { background:rgb(9 15 27 / 64%); }
header,.line-actions,.field-head,.product-tabs { display:flex; flex-wrap:wrap; align-items:center; gap:7px; }
header,.field-head { justify-content:space-between; }
h2,h3,p { margin:4px 0; }
h2 { font-size:20px; }
h3 { font-size:17px; }
.material-steps { display:flex; gap:5px; flex-wrap:wrap; list-style:none; padding:0; margin:7px 0; }
.material-steps li { padding:3px 8px; border:1px solid #526c8c; border-radius:6px; font-size:12px; }
.material-steps [aria-current],button[aria-pressed="true"],.primary { background:#255b90; color:#fff; }
.material-body { min-height:0; overflow:auto; padding:3px; }
.product-tabs { margin-bottom:8px; }
.stage { display:grid; gap:7px; min-width:0; overflow-wrap:anywhere; }
label { display:grid; gap:5px; min-width:0; }
input,textarea { box-sizing:border-box; width:100%; min-width:0; padding:6px 8px; color:#182538; background:#f8fafc; border:1px solid #617893; border-radius:6px; font:inherit; }
textarea { resize:vertical; }
button { min-height:35px; padding:4px 9px; color:#f1f5fd; background:#243650; border:1px solid #526c8c; border-radius:7px; font:inherit; }
button:not(:disabled),summary { cursor:pointer; }
button:disabled { opacity:.55; }
button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible { outline:2px solid #79baff; outline-offset:1px; }
.notice { color:#ffd89b; background:#322b29; border-radius:6px; padding:5px 7px; }
.minor { font-size:12px; color:var(--desk-theme-muted,#c6d4e9); }
.attachment,.proof,.fields li { min-width:0; border:1px solid #455773; border-radius:8px; padding:8px; }
.attachment { display:grid; grid-template-columns:90px minmax(0,1fr); gap:8px; }
.attachment img { width:100%; height:90px; object-fit:contain; }
.fields { list-style:none; margin:0; padding:0; display:grid; gap:6px; }
.fields li.pending { border-color:#ad8652; }
.fields li > .line-actions,.manual,.candidate-list { margin-top:5px; }
.candidate-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr)); gap:7px; }
.candidate { min-width:0; padding:6px; border:1px solid #415770; border-radius:6px; }
.source { padding:5px 0 0 6px; border-left:2px solid #526c8c; margin:4px 0; }
.quote { white-space:pre-wrap; overflow-wrap:anywhere; }
.image-proof { position:relative; max-width:560px; }
.image-proof img { display:block; width:100%; height:auto; }
.mark { box-sizing:border-box; position:absolute; border:2px solid #e48f30; background:rgb(255 196 64 / 18%); }
.manual { display:grid; gap:5px; grid-template-columns:minmax(0,1fr) auto; align-items:end; }
.table-scroll { max-width:100%; overflow:auto; }
table { width:max-content; min-width:100%; border-collapse:collapse; }
th,td { max-width:210px; min-width:75px; padding:5px; text-align:left; border:1px solid #455773; overflow-wrap:anywhere; }
footer { justify-content:flex-end; border-top:1px solid #455773; margin-top:8px; padding-top:6px; }
@media(max-width:585px) { .attachment { grid-template-columns:62px minmax(0,1fr); } .attachment img { height:70px; } }
</style>
