<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { apiPost } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import { useForumAnswer } from "../useForumAnswer";
import { inspectWriting } from "../writingReview";

const props=defineProps<{
  owner:string; current:()=>boolean; board:string; title:string; body:string;
}>();
const emit=defineEmits<{spacing:[positions:number[]]}>();
const expanded=ref(false);
const selected=ref(0);
const review=computed(()=>inspectWriting(props.body));
const paragraph=computed(()=>review.value.paragraphs.find(p=>p.line===selected.value)?.text);
const vague=computed(()=>props.title.trim().length<4 || /^(求助|求解|帮忙|大家好|问个问题|请教一下)[？?！!。]*$/.test(props.title.trim()));
const canFormat=computed(()=>props.body.length+review.value.spacing.length<=20000);
type Plan=ApiSchema<"SimilarPlan">;
type Advice=ApiSchema<"WritingResult">;

/** 这里只提交本人选择的一个段落，标题、其余正文、附件和标签不参与。 */
function excerpt():ApiSchema<"WritingExcerpt"> {
  if (!props.current() || !paragraph.value) throw new Error("stale");
  return {board:props.board,paragraph:paragraph.value};
}
const {phase,open,plan,answer,confirmed,ready,send,leave,reconcile}=useForumAnswer<Plan,Advice,never>(props.owner,{
  key:"forum:writing:v1:"+props.owner,
  preview:init=>apiPost("/ai/writing/preview",excerpt(),init),
  containsText:()=>false,
  ready:()=>props.current() && !!paragraph.value,
  async check() { return props.current() && !!paragraph.value; },
  submit:(_,confirmation,init)=>apiPost<Advice,ApiSchema<"WritingRequest">>(
    "/ai/writing/advice",{...confirmation,selection:excerpt()},init),
  accepts:(_,result)=>props.current() && !!result.advice.trim() && !!result.quote.trim() &&
    !!paragraph.value?.includes(result.quote),
  navigate:()=>{},
  clearPrivateInput:close,
});

// 改稿立即取消旧确认和迟到结果，发出过的请求号仍由共用流程保留待核。
watch([()=>props.body,()=>props.title],()=>{selected.value=0;leave();},{flush:"sync"});
watch(selected,leave,{flush:"sync"});
function close() {
  expanded.value=false;
  selected.value=0;
  leave();
}
function apply() {
  if (!props.current() || !canFormat.value || phase.value==="sending") return;
  emit("spacing",review.value.spacing.map(item=>item.at));
}
</script>

<template>
  <div class="writing-review">
    <UiButton tone="subtle" :aria-expanded="expanded" @click="expanded?close():expanded=true">
      {{ expanded?uiText("收起检查"):uiText("检查表达与排版") }}
    </UiButton>
    <section v-if="expanded" :aria-label="uiText('发帖检查')">
      <strong>{{ uiText("本机检查 · 不调用模型") }}</strong>
      <p v-if="vague">{{ uiText("标题可以写明对象和问题，例如：双人同屏时怎么切换按键？") }}</p>
      <p v-if="review.long.length">{{ uiText("第 {lines} 行较长，建议把背景和问题分段。",{lines:review.long.join("、")}) }}</p>
      <p v-if="review.repeated.length">{{ uiText("第 {lines} 行与上一段相同，请核对。",{lines:review.repeated.join("、")}) }}</p>
      <template v-if="review.spacing.length">
        <small>{{ uiText("仅补标题和列表标记后的空格，可在编辑器撤销。") }}</small>
        <ul>
          <li v-for="item in review.spacing" :key="item.line">
            <span>{{ item.line }}</span><code>{{ item.text }}</code> → <code>{{ item.after }}</code>
          </li>
        </ul>
        <UiButton :disabled="!canFormat || phase==='sending'" @click="apply">
          {{ canFormat ? uiText("采用排版") : uiText("正文不能超过 20000 字。") }}
        </UiButton>
      </template>
      <p v-if="!vague && !review.spacing.length && !review.long.length && !review.repeated.length">
        {{ uiText("未发现明显的标题、长段、重复或排版问题。") }}
      </p>
      <strong>{{ uiText("AI 检查一段") }}</strong>
      <template v-if="review.paragraphs.length">
        <select v-model="selected" :aria-label="uiText('选择段落')" :disabled="phase==='sending'">
          <option :value="0">{{ uiText("选择段落") }}</option>
          <option v-for="item in review.paragraphs" :key="item.line" :value="item.line">
            {{ item.line }} · {{ item.text.slice(0,45) }}
          </option>
        </select>
        <template v-if="paragraph">
          <blockquote>{{ paragraph }}</blockquote>
          <template v-if="phase==='closed' || phase==='unavailable'">
            <small>{{ uiText("仅将上段和版块编号交给主站核对。确认计费后只把上段发给模型，请先移除隐私信息。") }}</small>
            <p v-if="phase==='unavailable'" role="status">{{ uiText("暂时无法核对讨论内容或登录状态。") }}</p>
            <UiButton tone="subtle" @click="open">{{ uiText("核对所选段落和模型") }}</UiButton>
          </template>
          <template v-else-if="phase==='preview' && ready">
            <label><input v-model="confirmed" type="checkbox"/>
              {{ uiText("确认使用本人模型额度一次，按实际用量计费") }} · {{ plan?.model }}
            </label>
            <UiButton :disabled="!confirmed" @click="send">{{ uiText("检查一次，不改原文") }}</UiButton>
          </template>
          <template v-else-if="phase==='result' && answer">
            <strong>{{ uiText("原句") }} · {{ answer.quote }}</strong>
            <p>{{ answer.advice }}</p>
          </template>
          <template v-else-if="phase==='held'">
            <strong>{{ uiText("请先核对本人钱包") }}</strong>
            <label><input v-model="confirmed" type="checkbox"/>{{ uiText("我已核对本次账单") }}</label>
            <UiButton :disabled="!confirmed" @click="reconcile">{{ uiText("结束核对，不重发") }}</UiButton>
          </template>
          <p v-else-if="phase==='sending'" role="status">{{ uiText("正在对照原文生成回答。停止等待不会撤销已发送的请求。") }}</p>
          <p v-else-if="phase==='busy'" role="status">{{ uiText("另一窗口正在处理，请等它结束。") }}</p>
          <p v-else-if="phase==='loading'" role="status">{{ uiText("正在核对模型…") }}</p>
          <p v-else role="status">{{ uiText("当前只能查看原文，暂时无法生成回答。") }}</p>
        </template>
      </template>
      <small v-else>{{ uiText("可选择 4 至 1200 字的单行纯文本。代码块、卡片、附件和链接不参与。") }}</small>
    </section>
  </div>
</template>

<style scoped lang="scss">
.writing-review {
  min-width:0;
  section {
    display:grid; grid-template-columns:minmax(0,1fr); justify-items:start; gap:.7rem;
    margin-top:.6rem; border:1px solid var(--border); border-radius:.65rem; padding:1rem;
    font-size:.925rem; line-height:1.6; overflow-wrap:anywhere;
  }
  p,ul,blockquote { margin:0; }
  ul { list-style:none; padding:0; width:100%; max-height:11rem; overflow:auto; }
  li span,small { color:var(--text-secondary,var(--text)); }
  li span { margin-right:.8rem; }
  code { background:var(--bg-subtle); white-space:pre-wrap; padding:.1rem .25rem; }
  strong { color:var(--title); }
  select { padding:.45rem; max-width:100%; color:var(--text); background:var(--bg-surface); border:1px solid var(--border); border-radius:.35rem; }
  blockquote { border-left:3px solid var(--primary); padding-left:.8rem; white-space:pre-wrap; }
  input { accent-color:var(--primary); vertical-align:middle; }
}
</style>
