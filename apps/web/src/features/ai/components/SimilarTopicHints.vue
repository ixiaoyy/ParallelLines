<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";

import { apiSessionRevision } from "@/shared/api/client";
import { uiText } from "@/shared/i18n/locale";
import { topicDetailPath } from "@/shared/router/topicRoutes";
import { checkSimilarTopics, fetchSimilarTopics } from "../api";
import type { SimilarTopic } from "../model";
import SimilarComparison from "./SimilarComparison.vue";

const props=defineProps<{
  title:string; body:string; tags:string[]; owner:string; current:()=>boolean;
}>();
const title=computed(()=>props.title.trim());
const items=shallowRef<SimilarTopic[]>([]);
const state=ref<"idle"|"loading"|"ready"|"error">("idle");
const included=ref(false),expanded=ref(false),comparison=ref("");
let task:AbortController|undefined;
let timer:number|undefined;
let expiry=0;

function reset() {
  window.clearTimeout(timer);
  task?.abort();
  task=undefined;
  state.value="idle";
  included.value=expanded.value=false;
  items.value=[];
  comparison.value="";
}

function schedule() {
  reset();
  if (title.value.length>=2 && props.current() && !document.hidden) {
    timer=window.setTimeout(()=>void find(false),750);
  }
}

/** 标题或标签停笔后只查这两个字段。明确点选才将当前正文用于本次站内匹配。 */
async function find(body:boolean) {
  reset();
  if (!props.current() || title.value.length<2 || (body && props.body.length>20000)) return;
  const id=task=new AbortController();
  state.value="loading";
  included.value=body;
  try {
    const matches=await fetchSimilarTopics({
      title:title.value,tags:[...props.tags],limit:5,...(body?{raw_md:props.body}:{}),
    },AbortSignal.any([id.signal,AbortSignal.timeout(10000)]));
    if (task!==id || !props.current()) return;
    items.value=matches;
    state.value="ready";
    expanded.value=body;
    expiry=Date.now()+300_000;
    if (matches.length) timer=window.setTimeout(()=>void verify(),20_000);
  } catch {
    if (task===id && props.current()) state.value="error";
  }
}

/** 到期或撤权后丢弃原文。打开帖子和采纳楼前均只重查当前这组编号。 */
async function verify(open?:{item:SimilarTopic;floor:number}) {
  const id=task;
  if (!id || !props.current() || !items.value.length || Date.now()>=expiry) return reset();
  window.clearTimeout(timer);
  try {
    const versions=await checkSimilarTopics(items.value.map(item=>item.id),{
      signal:AbortSignal.any([id.signal,AbortSignal.timeout(6000)]),cache:"no-store",redirect:"error",
    });
    if (id!==task || !props.current()) return;
    items.value=items.value.filter(item=>!!item.revision && versions[item.id]===item.revision);
    if (!items.value.length) return reset();
    if (!items.value.some(item=>item.id===comparison.value)) comparison.value="";
    window.clearTimeout(timer);
    timer=window.setTimeout(()=>void verify(),Math.min(20000,Math.max(0,expiry-Date.now())));
    if (open && items.value.includes(open.item)) {
      window.open(link(open.item,open.floor),"_blank","noopener,noreferrer");
    }
  } catch {
    if (id===task) reset();
  }
}

function link(item:SimilarTopic,floor:number) {
  return topicDetailPath({id:item.id,slug:item.slug,hash:"post-"+floor});
}

function toggle() {
  comparison.value="";
  expanded.value=!expanded.value;
}

function visibility() {
  if (document.hidden) reset();
  else schedule();
}
function storage(event:StorageEvent) {
  if (!event.key || event.key==="parallellines.access_token" || event.key==="access_token") reset();
}

watch([title,()=>JSON.stringify(props.tags)],schedule,{immediate:true,flush:"sync"});
// 只有手工加入过正文的结果才受正文编辑影响。撤回后不会再次自动上传正文。
watch(()=>props.body,()=>{if (included.value) schedule();},{flush:"sync"});
watch(apiSessionRevision,reset,{flush:"sync"});
onMounted(()=>{
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pagehide",reset);
  window.addEventListener("storage",storage);
});
onBeforeUnmount(()=>{
  reset();
  document.removeEventListener("visibilitychange",visibility);
  window.removeEventListener("pagehide",reset);
  window.removeEventListener("storage",storage);
});
</script>

<template>
  <section v-if="title.length>=2" class="similar-topic-hints" :aria-label="uiText('相似主题推荐')">
    <div class="similar-head">
      <div role="status">
        <button v-if="items.length" type="button" :aria-expanded="expanded" class="similar-toggle" @click="toggle">
          {{ uiText("发现 {count} 个相似问题",{count:items.length}) }} · {{ expanded?uiText("收起"):uiText("查看") }}
          <span aria-hidden="true">{{ expanded?"⌃":"⌄" }}</span>
        </button>
        <span v-else-if="state==='loading'">{{ uiText("查找中…") }}</span>
        <span v-else-if="state==='error'">{{ uiText("搜索暂时不可用") }}</span>
        <span v-else-if="state==='ready'">{{ uiText("未发现明显重复主题。") }}</span>
        <span v-else>{{ uiText("相似主题推荐") }}</span>
        <small>{{ included?uiText("本次已加入正文 · 仅站内匹配"):uiText("按标题和标签自动查找 · 免费") }}</small>
      </div>
      <button v-if="state==='error' || state==='idle'" type="button" @click="find(false)">{{ uiText("查找相似主题") }}</button>
      <button v-else-if="body.trim() && body.length<=20000 && !included && !comparison"
        type="button" @click="find(true)">{{ uiText("加入正文查找") }}</button>
    </div>
    <ol v-if="items.length && expanded" class="similar-list">
      <li v-for="item in items" :key="item.id">
        <div class="similar-row">
          <a :href="link(item,1)" target="_blank" rel="noopener noreferrer"
            @click.prevent="verify({item,floor:1})">{{ item.title }} ↗</a>
          <a v-if="item.accepted_floor" class="similar-answer" :href="link(item,item.accepted_floor)"
            target="_blank" rel="noopener noreferrer" @click.prevent="verify({item,floor:item.accepted_floor})">
            {{ uiText("查看已采纳的回答") }} #{{ item.accepted_floor }} ↗
          </a>
        </div>
        <p v-if="item.excerpt">{{ item.excerpt }}</p>
        <div class="similar-row">
          <small>{{ item.board_name }} · {{ uiText("匹配词：{terms}",{terms:item.matched_terms.join(" / ")}) }}</small>
          <button v-if="!comparison" type="button" @click="comparison=item.id">{{ uiText("AI 对照") }}</button>
        </div>
        <SimilarComparison v-if="comparison===item.id" :owner="owner" :title="title" :item="item"
          @close="comparison=''" @revoked="reset"/>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="scss" src="./SimilarTopicHints.scss"></style>
