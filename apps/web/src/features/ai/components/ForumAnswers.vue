<script setup lang="ts">
import { CommentOutlined, RightOutlined } from "@ant-design/icons-vue";
import { computed, nextTick, ref } from "vue";

import type { ApiSchema } from "@/shared/api/generated";
import { uiText } from "@/shared/i18n/locale";
import UiButton from "@/shared/ui/Button.vue";
import UiCard from "@/shared/ui/Card.vue";
import { useForumQuestion } from "../useForumQuestion";
import ForumGameEntry from "./ForumGameEntry.vue";

const props=defineProps<{owner:string; initial:ApiSchema<"ForumQuestion">}>();
const {
  question,games,phase,plan,count,claims,ready,confirmed,open,send,reconcile,jump,leave,path,
}=useForumQuestion(props.owner,props.initial);
const expanded=ref(false);
const input=ref<HTMLTextAreaElement>();
const captions={accepted:"已采纳的回答",opinion:"讨论中的经验",disputed:"仍有分歧"};
const valid=computed(()=>!!question.value.trim() && question.value.length<=120);
const editable=computed(()=>phase.value==="closed" || phase.value==="unavailable");

async function edit() {
  leave();
  expanded.value=true;
  await nextTick();
  input.value?.focus();
}
function close() {
  leave();
  expanded.value=false;
}
/** 由读者选择查游戏，普通提问和搜索不额外读目录。 */
function start(lookup:boolean) {
  games.value=lookup;
  void edit();
}
function find() {
  if (valid.value && editable.value) void open();
}
</script>

<template>
  <UiCard class="forum-answers">
    <div class="answers-heading">
      <CommentOutlined class="answers-icon" aria-hidden="true"/>
      <div>
        <h2>{{ uiText("问问圈子") }}</h2>
        <p v-if="!expanded">{{ uiText("从多篇公开讨论找答案，每条观点都能回到原帖。") }}</p>
      </div>
      <div v-if="!expanded" class="entry-actions">
        <UiButton tone="subtle" @click="start(false)">{{ uiText("跨帖提问") }}</UiButton>
        <UiButton tone="subtle" @click="start(true)">{{ uiText("找游戏") }}</UiButton>
      </div>
      <UiButton v-else tone="ghost" @click="close">{{ uiText("收起问答") }}</UiButton>
    </div>
    <section v-if="expanded" class="answers-body" :aria-label="uiText('跨帖问答')">
      <form v-if="editable" @submit.prevent="find">
        <label>
          <span>{{ games ? uiText("想玩什么游戏？") : uiText("想了解什么？") }}</span>
          <textarea ref="input" v-model="question" maxlength="120" rows="2"
            :placeholder="games ? uiText('例如：有哪些适合和朋友一起玩的网页游戏？') :
              uiText('例如：和朋友联机时，大家怎么解决延迟问题？')"></textarea>
        </label>
        <div class="answers-actions">
          <UiButton type="submit" :disabled="!valid">{{ games ? uiText("免费查找游戏和讨论") : uiText("免费查找依据") }}</UiButton>
          <small>{{ question.length }}/120</small>
        </div>
        <p class="answers-note">{{ uiText("沿用当前版块、标签和作者筛选。先看原文，不会自动调用模型。") }}</p>
        <p v-if="phase==='unavailable'" role="status">{{ uiText("暂时无法核对讨论内容或登录状态。") }}</p>
      </form>
      <template v-else-if="phase==='loading'">
        <p role="status">{{ uiText("正在核对可读楼层…") }}</p>
      </template>
      <template v-else-if="phase==='held'">
        <h3>{{ uiText("请先核对本人钱包") }}</h3>
        <p role="alert">{{ uiText("上次跨帖回答尚未确认结果，不会自动重发。") }}</p>
        <label class="answers-check">
          <input v-model="confirmed" type="checkbox"/>{{ uiText("我已核对本次账单") }}
        </label>
        <UiButton tone="subtle" :disabled="!confirmed" @click="reconcile">{{ uiText("结束核对，不重发") }}</UiButton>
      </template>
      <template v-else-if="phase==='busy'">
        <p role="status">{{ uiText("另一窗口正在处理，请等它结束。") }}</p>
        <UiButton tone="subtle" @click="edit">{{ uiText("返回提问") }}</UiButton>
      </template>
      <template v-else-if="phase==='sending'">
        <p role="status">{{ uiText("正在对照原文生成回答。停止等待不会撤销已发送的请求。") }}</p>
        <UiButton tone="ghost" @click="leave">{{ uiText("停止等待") }}</UiButton>
      </template>
      <template v-else-if="plan">
        <h3 class="answers-question">{{ question.trim() }}</h3>
        <template v-if="phase==='preview'">
          <template v-if="games">
            <h4>{{ uiText("游戏目录 · 玩法以条目说明为准") }}</h4>
            <ForumGameEntry v-for="game in plan.games" :key="game.id" :game="game" @visit="jump(game)"/>
            <p v-if="!plan.games?.length">{{ uiText("没有匹配的游戏。可试试游戏名、联机或同屏。") }}</p>
            <h4 v-if="count">{{ uiText("玩家讨论 · 个人体验") }}</h4>
          </template>
          <p v-if="count" class="answers-note">
            {{ uiText("选取 {topics} 篇公开主题的 {posts} 段原文",{topics:count,posts:plan.sources.length}) }}
          </p>
          <ul v-if="count" class="evidence-list">
            <li v-for="item in plan.sources" :key="item.post_id">
              <a :href="path(item)" @click.prevent="jump(item)">
                {{ item.title }} · #{{ item.floor }} <RightOutlined aria-hidden="true"/>
              </a>
              <span v-if="item.accepted" class="evidence-solved">{{ uiText("已采纳的回答") }}</span>
              <p>{{ item.excerpt }}</p>
            </li>
          </ul>
          <p v-if="count<2 && (!games || plan.games?.length)" role="status">{{ uiText("没有找到两篇相关公开主题。可以换个关键词，或调整筛选。未调用模型。") }}</p>
          <p v-if="count>=2 && !ready" role="status">{{ uiText("当前只能查看原文，暂时无法生成回答。") }}</p>
          <template v-if="ready">
            <p class="answers-note">
              {{ games ? uiText("只发送问题、游戏名、简介、评分汇总和上面的讨论标题及节选。依据不足也可能计费。") :
                uiText("只发送问题、上面的标题、楼层、采纳标记和节选。依据不足时可能没有结论，仍可能产生费用。") }}
            </p>
            <label class="answers-check">
              <input v-model="confirmed" type="checkbox"/>
              <span>{{ uiText("确认使用本人模型额度一次，按实际用量计费") }} · {{ plan.model }}</span>
            </label>
          </template>
          <div class="answers-actions">
            <UiButton v-if="ready" :disabled="!confirmed" @click="send">{{ uiText("生成一次回答") }}</UiButton>
            <UiButton tone="ghost" @click="edit">{{ uiText("修改问题") }}</UiButton>
          </div>
        </template>
        <template v-else-if="phase==='result'">
          <p v-if="!claims.length" role="status">{{ uiText("这些原文不足以得出跨帖结论。") }}</p>
          <p v-else class="answers-note">{{ games ? uiText("AI 推荐 · 玩法来自目录，下方引文是玩家个人体验。") :
            uiText("AI 归纳 · 采纳只代表原帖选择，不代表所有人认同。") }}</p>
          <section v-for="(claim,i) in claims" :key="i" class="answers-point" :class="'point-'+claim.kind">
            <ForumGameEntry v-if="claim.game" :game="claim.game" @visit="jump(claim.game)"/>
            <template v-else>
              <h4>{{ uiText(captions[claim.kind]) }}</h4>
              <p>{{ claim.text }}</p>
            </template>
            <a v-for="cite in claim.citations" :key="cite.source.post_id" :href="path(cite.source)"
              @click.prevent="jump(cite.source)">
              <b>{{ cite.source.title }} · #{{ cite.source.floor }} <RightOutlined aria-hidden="true"/></b>
              <span>{{ cite.quote }}</span>
            </a>
          </section>
          <small>{{ uiText("仅当前页可见，切到后台或五分钟后收起。") }}</small>
          <UiButton tone="subtle" @click="edit">{{ uiText("换个问题") }}</UiButton>
        </template>
      </template>
    </section>
  </UiCard>
</template>

<style scoped lang="scss" src="./ForumAnswers.scss"></style>
