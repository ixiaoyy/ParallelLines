<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";

import { ApiError, apiPost, apiSessionRevision, getAccessToken } from "@/shared/api/client";
import type { ApiSchema } from "@/shared/api/generated";
import { stamp } from "./useAfeiWorld";

const props = defineProps<{ userId?: string }>();
type ChatRequest = ApiSchema<"AfeiChatRequest">;
type ChatReply = ApiSchema<"AfeiChatReply">;
type PreviewRequest = ChatRequest & { request_id: string };
type PreviewReply = Omit<ChatReply, "mode"> & { mode: "model_preview" | "luna" | "fallback" | "simulation" };

const modelPreview = import.meta.env.DEV && import.meta.env.VITE_AFEI_MODEL_PREVIEW_ENABLED === "true";
// 发布版只由服务端决定是否使用真实额度，浏览器不接触模型密钥。
const roomChat = import.meta.env.PROD;
const previewFailure = "这句没拿到回复，原句重发不会重复调用模型。";
const promptLimit = 300;
const starters = ["今天又干了啥？", "小橘呢？", "你还记得我吗？"];
const labels = { world: "房间状态", event: "公共日记", participation: "你的参与" };
const turns = ref<{ id: number; question: string; answer: ChatReply | PreviewReply }[]>([]);
const draft = ref("");
const failure = ref("");
const waiting = ref(false);
const sessionChanged = ref(false);
const transcript = ref<HTMLDivElement>();
const questionLength = computed(() => Array.from(draft.value.trim()).length);
let request: AbortController | undefined;
let pendingPreview: PreviewRequest | undefined;
let serial = 0;
let boundAccess = getAccessToken();

/** 旧登录模式的其他标签可能换掉存储凭据，即使本页还没更新账号。 */
function checkSession() {
  if (getAccessToken() !== boundAccess) {
    clear();
    sessionChanged.value = true;
  }
  return sessionChanged.value;
}
/** 不用旧账号继续聊天；刷新后交由原有登录逻辑核实身份。 */
function reloadRoom() {
  window.location.reload();
}

/** 同页试聊只保留最近四轮。只传上一话题，不将客户端文字当作阿废的记忆。 */
async function send(text = draft.value) {
  const question = text.trim();
  if (checkSession() || !props.userId || waiting.value || !question || Array.from(question).length > promptLimit) return;
  const controller = new AbortController();
  request = controller;
  waiting.value = true;
  failure.value = "";
  draft.value = question;
  const body: ChatRequest = { message: question, previous_topic: turns.value.at(-1)?.answer.topic };
  try {
    const options = {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(modelPreview || roomChat ? 35_000 : 8000)]),
    };
    let answer: ChatReply | PreviewReply;
    if (modelPreview || roomChat) {
      // 上次未拿到回执时，同一原句沿用请求号和取材参数，不重复申请模型调用。
      if (pendingPreview?.message !== question) {
        pendingPreview = { ...body, request_id: crypto.randomUUID() };
      }
      const path = modelPreview ? "/afei/chat/model-preview" : "/afei/chat/room";
      answer = await apiPost<PreviewReply, PreviewRequest>(path, pendingPreview, options);
    } else {
      answer = await apiPost<ChatReply, ChatRequest>("/afei/chat", body, options);
    }
    if (request !== controller || checkSession()) return;
    pendingPreview = undefined;
    turns.value = [...turns.value.slice(-3), { id: ++serial, question, answer }];
    draft.value = "";
    await nextTick();
    if (transcript.value) transcript.value.scrollTop = transcript.value.scrollHeight;
  } catch (error) {
    if (request !== controller || checkSession()) return;
    if (error instanceof ApiError && error.status === 401) {
      failure.value = "登录失效，请重新登录。";
    } else if (error instanceof ApiError && error.status === 429) {
      failure.value = "聊得太快了，过会儿再来。";
    } else if (modelPreview) {
      // 专用配置与单次名额用服务端的固定提示，网络错误不暴露网关原文。
      failure.value = error instanceof ApiError
        && (error.code === "afei_preview_live_config" || error.code === "afei_preview_live_used")
        ? error.message : previewFailure;
    } else {
      failure.value = "这句没聊成，原话还在，可以再发一次。";
    }
  } finally {
    if (request === controller) {
      request = undefined;
      waiting.value = false;
    }
  }
}

/** 切换账号或离开房间立即丢弃私聊，已发出但迟到的响应也不能回填。 */
function clear() {
  request?.abort();
  request = undefined;
  pendingPreview = undefined;
  waiting.value = false;
  turns.value = [];
  draft.value = "";
  failure.value = "";
}
watch([() => props.userId, apiSessionRevision], () => {
  clear();
  boundAccess = getAccessToken();
  sessionChanged.value = false;
});
onMounted(() => window.addEventListener("storage", checkSession));
onUnmounted(() => {
  window.removeEventListener("storage", checkSession);
  clear();
});
</script>

<template>
  <section class="afei-chat" aria-label="阿废试聊">
    <div class="chat-mode">
      <span class="badge">{{ modelPreview ? "本地模型预览" : roomChat ? "阿废试聊" : "模拟回复" }}</span>
      <span>只读游戏记录 · 不扣干预点</span>
    </div>

    <template v-if="sessionChanged">
      <p role="status">登录状态已变更，已清空上一账号的试聊。</p>
      <button class="login" type="button" @click="reloadRoom">刷新房间</button>
    </template>
    <template v-else-if="userId">
      <p v-if="roomChat" class="session-note">AI 回复会将本次提问和一条相关游戏记录发给模型，请勿输入隐私信息。</p>
      <div v-if="!turns.length" class="hello">
        <b>阿废</b>
        <p>要是找我干活，我不在。聊天倒是可以。</p>
      </div>
      <div v-else ref="transcript" class="transcript" role="log" aria-label="本页试聊记录">
        <div v-for="turn in turns" :key="turn.id" class="exchange">
          <div class="question"><b>你</b><p>{{ turn.question }}</p></div>
          <div class="answer">
            <b>阿废</b>
            <span v-if="roomChat" class="badge">{{ turn.answer.mode === "luna" ? "AI 回复" : "模拟回复" }}</span>
            <p v-if="turn.answer.mode === 'fallback'" class="session-note">本次改用模拟回复。</p>
            <p>{{ turn.answer.text }}</p>
            <div v-if="turn.answer.source" class="source">
              <strong>{{ labels[turn.answer.source.kind] }}</strong>
              <span>{{ stamp(turn.answer.source.occurred_at) }}<template v-if="turn.answer.source.record_id"> · #{{ turn.answer.source.record_id }}</template></span>
              <p>{{ turn.answer.source.description }}</p>
            </div>
          </div>
        </div>
      </div>
      <div class="starters" aria-label="可以问阿废">
        <button v-for="prompt in starters" :key="prompt" type="button" :disabled="waiting"
          @click="send(prompt)">{{ prompt }}</button>
      </div>
      <form class="composer" @submit.prevent="send()">
        <label for="afei-chat-text">和阿废说</label>
        <textarea id="afei-chat-text" v-model="draft" :maxlength="promptLimit * 2" rows="2"
          autocomplete="off" aria-describedby="afei-chat-count"
          :aria-invalid="questionLength > promptLimit" :disabled="waiting"
          placeholder="随便聊两句…" @input="failure = ''" />
        <p v-if="failure" class="chat-error" role="alert">{{ failure }}</p>
        <div class="send-row">
          <span id="afei-chat-count" :class="{ 'chat-error': questionLength > promptLimit }">
            {{ questionLength }} / {{ promptLimit }} 字
          </span>
          <button class="send" type="submit"
            :disabled="waiting || questionLength === 0 || questionLength > promptLimit">
            {{ waiting ? "正在翻日记…" : "发送" }}
          </button>
        </div>
      </form>
      <p class="session-note">本页仅保留最近四轮，刷新或换账号即清空。</p>
    </template>
    <template v-else>
      <p>登录后才能试聊，这样阿废才知道哪些记录是你的。</p>
      <RouterLink class="login" :to="{ name: 'auth', query: { redirect: '/play/afei' } }">登录试聊</RouterLink>
    </template>
  </section>
</template>

<style scoped>
.afei-chat {
  display: grid;
  gap: 12px;
  color: var(--paper);
  font-size: 14px;
  min-width: 0;
}
.afei-chat p { margin: 0; overflow-wrap: anywhere; }
.chat-mode { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; font-size: 12px; color: #d6cbe9; }
.badge { padding: 3px 8px; border-radius: 4px; background: #44385d; color: var(--mint); }
.hello, .answer, .question { padding: 9px 11px; border-radius: 7px; }
.hello, .answer { background: #342943; border: 1px solid #685977; }
.hello b, .answer b { color: var(--mint); }
.hello p, .answer p, .question p { margin-top: 4px; }
.transcript {
  display: grid;
  gap: 12px;
  max-height: min(30dvh, 260px);
  overflow: auto;
  scrollbar-color: #8978ad #231d39;
  padding-right: 4px;
}
.exchange { display: grid; gap: 7px; }
.question { justify-self: end; background: #463959; max-width: 92%; min-width: 0; }
.answer { justify-self: start; max-width: 100%; min-width: 0; }
.source { margin-top: 8px; border-top: 1px solid #6f607f; padding-top: 6px; font-size: 12px; color: #dbd0ed; }
.source strong { color: #ffd881; margin-inline-end: 7px; }
.starters { display: flex; flex-wrap: wrap; gap: 6px; }
.afei-chat button, .login {
  font: inherit;
  color: inherit;
  padding: 6px 9px;
  min-height: 34px;
  border: 1px solid #8a79ae;
  border-radius: 5px;
  background: #3c3250;
  cursor: pointer;
  text-align: start;
}
.starters button { font-size: 12px; }
.afei-chat button:enabled:hover { border-color: var(--mint); }
.afei-chat :is(button, a, textarea):focus-visible { outline: 2px solid #ffda75; outline-offset: 2px; }
.afei-chat button:disabled { opacity: .55; cursor: default; }
.composer { display: grid; gap: 6px; }
.composer textarea {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  max-height: 120px;
  padding: 8px 10px;
  font: inherit;
  color: var(--paper);
  border: 1px solid #8a79ae;
  border-radius: 5px;
  background: #1c162b;
}
.composer textarea::placeholder { color: #bdb0d0; }
.send-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; }
.afei-chat .send, .afei-chat .login {
  text-align: center;
  text-decoration: none;
  padding-inline: 14px;
  background: var(--btn-primary-bg, #409eff);
  color: var(--btn-primary-fg, #fff);
  border: 0;
}
.afei-chat .chat-error { color: #ffb3a8; }
.afei-chat .session-note { color: #c1b4d6; font-size: 12px; }
</style>
