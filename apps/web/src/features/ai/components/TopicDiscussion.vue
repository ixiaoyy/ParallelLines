<script setup lang="ts">
import { ReadOutlined } from "@ant-design/icons-vue";

import { uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import { useDiscussion } from "../useDiscussion";

const props=defineProps<{topicId:string; owner:string}>();
const {phase,plan,visible,part,ready,confirmed,answer,open,send,reconcile,jump,leave} =
  useDiscussion(props.topicId,props.owner);
</script>

<template>
  <button v-if="visible" class="discussion-open" type="button"
    :aria-expanded="phase!=='closed'" @click="phase==='closed' ? open() : leave()">
    <ReadOutlined aria-hidden="true"/>
    {{ phase==="closed" ? uiText("AI 总结讨论") : uiText("收起总结") }}
  </button>
  <section v-if="visible && phase!=='closed'" class="discussion" :aria-label="uiText('讨论总结')">
    <p v-if="phase==='loading'" role="status">{{ uiText("正在核对可读楼层…") }}</p>
    <template v-else-if="phase==='preview' && plan">
      <h2>{{ uiText("总结本帖，看看大家有哪些不同意见") }}</h2>
      <template v-if="ready">
        <p>{{ uiText("共 {count} 层可读文字 · {model}", { count:plan.post_count, model:plan.model! }) }}</p>
        <label v-if="plan.parts.length>1" class="discussion-range">
          {{ uiText("讨论较长，每次只总结所选部分。") }}
          <select v-model.number="part" :aria-label="uiText('选择总结范围')">
            <option v-for="(segment,n) in plan.parts" :key="n" :value="n">
              {{ n+1 }}/{{ plan.parts.length }} · #{{ segment.start }}{{ segment.end!==segment.start ? ' – #'+segment.end : '' }}
              {{ segment.fragment ? uiText("（部分正文）") : uiText("（{count} 层）",{count:segment.count}) }}
            </option>
          </select>
        </label>
        <p class="discussion-hint">{{ uiText("发送公开标题、所选楼层号和正文文字，不附带图片或账号资料。结果只在本页显示。") }}</p>
        <label class="discussion-consent">
          <input v-model="confirmed" type="checkbox"/>
          {{ uiText("确认使用本人模型额度一次，按实际用量计费") }}
        </label>
        <div class="discussion-actions">
          <UiButton :disabled="!confirmed" @click="send">{{ uiText("确认总结一次") }}</UiButton>
          <UiButton tone="ghost" @click="leave">{{ uiText("取消") }}</UiButton>
        </div>
      </template>
      <p v-else>{{ uiText("没有可供总结的正文。") }}</p>
    </template>
    <template v-else-if="phase==='sending'">
      <p role="status">{{ uiText("正在归纳观点并核对引用。停止等待不会撤销已发送的请求。") }}</p>
      <UiButton tone="ghost" @click="leave">{{ uiText("停止等待") }}</UiButton>
    </template>
    <template v-else-if="phase==='result' && answer && plan">
      <div class="discussion-meta">
        <span>{{ uiText("AI 总结 · 请对照原帖") }}</span>
        <span v-if="plan.parts.length>1">{{ uiText("仅第 {part} / {total} 段",{part:part+1,total:plan.parts.length}) }}</span>
        <span v-else>{{ uiText("{count} 层可读文字",{count:plan.post_count}) }}</span>
      </div>
      <template v-for="(point,n) in [answer.summary,...answer.views]" :key="n">
        <h2 v-if="n===0">{{ uiText("讨论摘要") }}</h2>
        <h2 v-if="n===1">{{ uiText("讨论中的观点") }}</h2>
        <div class="discussion-point">
          <p>{{ point.text }}</p>
          <a :href="'#post-'+point.floor" :aria-label="uiText('查看原文 #{floor}',{floor:point.floor})"
            @click.prevent="jump(point)">
            <b>#{{ point.floor }}</b><span>{{ point.quote }}</span>
          </a>
        </div>
      </template>
      <small class="discussion-hint">{{ uiText("仅当前页可见，切到后台或五分钟后收起。") }}</small>
      <UiButton v-if="plan.parts.length>1" tone="subtle" @click="open">{{ uiText("选择其他部分") }}</UiButton>
    </template>
    <template v-else-if="phase==='held'">
      <h2>{{ uiText("请先核对本人钱包") }}</h2>
      <p role="alert">{{ uiText("上次总结尚未确认结果，不会自动重发。") }}</p>
      <label class="discussion-consent"><input v-model="confirmed" type="checkbox"/>{{ uiText("我已核对本次账单") }}</label>
      <UiButton :disabled="!confirmed" tone="subtle" @click="reconcile">{{ uiText("结束核对，不重发") }}</UiButton>
    </template>
    <template v-else>
      <p role="status">{{ phase==="busy" ? uiText("另一窗口正在总结，请等它结束。") : uiText("暂时无法核对讨论内容或登录状态。") }}</p>
      <UiButton tone="subtle" @click="open">{{ uiText("重新核对范围") }}</UiButton>
    </template>
  </section>
</template>

<style scoped lang="scss" src="./TopicDiscussion.scss"></style>
