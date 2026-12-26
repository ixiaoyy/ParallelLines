<script setup lang="ts">
import { onMounted } from "vue";

import { apiPost } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { uiText } from "@/shared/i18n/locale";
import { topicDetailPath } from "@/shared/router/topicRoutes";
import UiButton from "@/shared/ui/Button.vue";
import { checkSimilarTopics } from "../api";
import type { SimilarTopic } from "../model";
import { useForumAnswer } from "../useForumAnswer";

const props=defineProps<{owner:string;title:string;item:SimilarTopic}>();
const emit=defineEmits<{close:[];revoked:[]}>();
const labels={same:"可能是同一问题",related:"相关但有区别",different:"不同问题",uncertain:"暂时无法判断"};
const selection={topic_id:props.item.id,source_revision:props.item.revision,title:props.title};
type Plan=ApiSchema<"SimilarPlan">;
type Result=ApiSchema<"SimilarResult">;
const {
  open,phase,plan,ready,confirmed,send,answer,reconcile,jump,
}=useForumAnswer<Plan,Result,SimilarTopic>(props.owner,{
  key:"forum:similar:v1:"+props.owner,
  preview:init=>apiPost<Plan,ApiSchema<"SimilarSelection">>("/ai/similar-topics/preview",selection,init),
  ready:()=>props.title===selection.title && props.item.revision===selection.source_revision,
  // 展开的推荐清单已统一核验所有首楼；生成结果另由共用流程定时核验。
  containsText:()=>false,
  async check(_,init) {
    const versions=await checkSimilarTopics([selection.topic_id],init);
    const valid=versions[selection.topic_id]===selection.source_revision;
    if (!valid) emit("revoked");
    return valid;
  },
  submit:(_,confirmation,init)=>apiPost<Result,ApiSchema<"SimilarComparison">>(
    "/ai/similar-topics/compare",{selection,...confirmation},init),
  accepts:(_,result)=>!!result.quote?.trim() && !!result.reason?.trim() && Object.hasOwn(labels,result.relation) &&
    (props.item.title.includes(result.quote) || props.item.excerpt.includes(result.quote)),
  navigate(item) {
    window.open(topicDetailPath({id:item.id,slug:item.slug,hash:"post-1"}),"_blank","noopener,noreferrer");
  },
});
onMounted(()=>void open());
</script>

<template>
  <section class="similar-compare" :aria-label="uiText('AI 对照')">
    <p v-if="phase==='loading'" role="status">{{ uiText("正在核对可读楼层…") }}</p>
    <template v-else-if="phase==='preview' && ready">
      <strong>{{ uiText("对照新标题与上面的原题和节选") }}</strong>
      <p>{{ title }}</p>
      <small>{{ uiText("不发新帖正文或标签，不会改稿或发布。") }}</small>
      <label><input v-model="confirmed" type="checkbox"/>
        <span>{{ uiText("确认使用本人模型额度一次，按实际用量计费") }} · {{ plan?.model }}</span>
      </label>
      <UiButton tone="primary" :disabled="!confirmed" @click="send">{{ uiText("确认对照一次") }}</UiButton>
    </template>
    <p v-else-if="phase==='sending'" role="status">{{ uiText("正在对照原文生成回答。停止等待不会撤销已发送的请求。") }}</p>
    <template v-else-if="phase==='result' && answer">
      <strong>{{ uiText(labels[answer.relation]) }}</strong>
      <p>{{ answer.reason }}</p>
      <a :href="topicDetailPath({id:item.id,slug:item.slug,hash:'post-1'})" target="_blank" rel="noopener noreferrer"
        @click.prevent="jump(item)">{{ uiText("原帖依据") }}：{{ answer.quote }} ↗</a>
    </template>
    <template v-else-if="phase==='held'">
      <strong>{{ uiText("请先核对本人钱包") }}</strong>
      <label><input v-model="confirmed" type="checkbox"/>{{ uiText("我已核对本次账单") }}</label>
      <UiButton :disabled="!confirmed" @click="reconcile">{{ uiText("结束核对，不重发") }}</UiButton>
    </template>
    <p v-else-if="phase==='busy'">{{ uiText("另一窗口正在处理，请等它结束。") }}</p>
    <p v-else-if="phase!=='closed'">{{ uiText("暂时无法核对讨论内容或登录状态。") }}</p>
    <UiButton tone="ghost" @click="emit('close')">{{ phase==='sending'?uiText("停止等待"):uiText("关闭对照") }}</UiButton>
  </section>
</template>

<style scoped>
.similar-compare {
  display:grid; gap:.6rem; justify-items:start; border:1px solid var(--border);
  padding:1rem; background:var(--bg-surface); border-radius:.6rem;
}
.similar-compare p {margin:0;}
.similar-compare label {display:flex;align-items:center;gap:.5rem;}
.similar-compare input {margin:0;width:1.1rem;height:1.1rem;flex:none;}
.similar-compare a {color:var(--theme-soft-fg,var(--primary));}
</style>
